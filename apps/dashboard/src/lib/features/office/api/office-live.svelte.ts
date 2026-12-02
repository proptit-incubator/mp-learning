import {
  OFFICE_LIVE_CHAT_MIN_INTERVAL_MS,
  OFFICE_LIVE_TICK_MS,
  type OfficeGameState,
  type OfficeGameTable,
  type OfficeLiveEmote,
  type OfficeLivePlayer,
  type OfficeLivePosition
} from '@cio/utils/functions/office-live';
import type { TOfficeLiveClientMessage, TOfficeLiveServerMessage } from '@cio/utils/validation/office';

import { getRequestBaseUrl } from '$lib/utils/services/api';

export type OfficeLiveStatus = 'idle' | 'connecting' | 'online' | 'offline';

export interface OfficeChatLine {
  key: number;
  playerId: string;
  name: string;
  text: string | null;
  emote: OfficeLiveEmote | null;
  at: number;
}

const CHAT_LOG_LIMIT = 60;
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];
const PERMANENT_CLOSE_CODES = [4000, 4001, 4002];
const POSITION_EPSILON = 0.01;

function buildLiveUrl(organizationId: string): string {
  const base = (getRequestBaseUrl() ?? '').replace(/\/$/, '');
  const url = new URL(`${base}/office/live`, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('organizationId', organizationId);

  return url.toString();
}

/**
 * The live side of the shared office: who is in it right now, where they stand, what they say and the games at the
 * tables. It reconnects by itself, and nothing here is saved: closing the office leaves no trace of the visit.
 */
export class OfficeLive {
  status = $state<OfficeLiveStatus>('idle');
  selfId = $state<string | null>(null);
  players = $state<Record<string, OfficeLivePlayer>>({});
  games = $state<Record<string, OfficeGameState>>({});
  chat = $state<OfficeChatLine[]>([]);
  /** Bumped whenever someone moved, so positions can be read from `positions` without tracking each of them. */
  positionsVersion = $state(0);
  lastRefusal = $state<{ reason: string; at: number } | null>(null);

  readonly positions = new Map<string, OfficeLivePosition>();

  private socket: WebSocket | null = null;
  private organizationId = '';
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSentAt = 0;
  private lastSent: OfficeLivePosition | null = null;
  private lastChatAt = 0;
  private chatKey = 0;

  onlineCount = $derived(Object.keys(this.players).length);

  connect(organizationId: string): void {
    if (!organizationId || (this.organizationId === organizationId && this.socket)) return;

    this.disconnect();
    this.organizationId = organizationId;
    this.open();
  }

  disconnect(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.organizationId = '';
    this.socket?.close(1000, 'left');
    this.socket = null;
    this.reset('idle');
  }

  /** Reports where this person stands. Calls are cheap: unchanged or too-frequent positions are not sent. */
  sendPosition(position: OfficeLivePosition): void {
    const now = performance.now();
    const last = this.lastSent;
    const isSame =
      last !== null &&
      last.floor === position.floor &&
      last.isSeated === position.isSeated &&
      Math.abs(last.x - position.x) < POSITION_EPSILON &&
      Math.abs(last.z - position.z) < POSITION_EPSILON &&
      Math.abs(last.heading - position.heading) < POSITION_EPSILON;
    if (isSame || now - this.lastSentAt < OFFICE_LIVE_TICK_MS) return;
    if (!this.send({ type: 'move', ...position })) return;

    this.lastSentAt = now;
    this.lastSent = { ...position };
  }

  /** Sends a chat line. Returns false when it was empty or sent too soon after the previous one. */
  sendChat(text: string): boolean {
    const trimmed = text.trim();
    const now = Date.now();
    if (!trimmed || now - this.lastChatAt < OFFICE_LIVE_CHAT_MIN_INTERVAL_MS) return false;
    if (!this.send({ type: 'chat', text: trimmed })) return false;

    this.lastChatAt = now;

    return true;
  }

  sendEmote(emote: OfficeLiveEmote): void {
    const now = Date.now();
    if (now - this.lastChatAt < OFFICE_LIVE_CHAT_MIN_INTERVAL_MS) return;
    if (this.send({ type: 'emote', emote })) this.lastChatAt = now;
  }

  sitAt(table: OfficeGameTable): void {
    this.send({ type: 'game.sit', table });
  }

  leaveTable(table: OfficeGameTable): void {
    this.send({ type: 'game.leave', table });
  }

  rematch(table: OfficeGameTable): void {
    this.send({ type: 'game.rematch', table });
  }

  play(table: OfficeGameTable, cell: number): void {
    this.send({ type: 'game.move', table, cell });
  }

  private send(message: TOfficeLiveClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;

    this.socket.send(JSON.stringify(message));

    return true;
  }

  private reset(status: OfficeLiveStatus): void {
    this.status = status;
    this.selfId = null;
    this.players = {};
    this.games = {};
    this.positions.clear();
    this.positionsVersion += 1;
    this.lastSent = null;
  }

  private open(): void {
    const socket = new WebSocket(buildLiveUrl(this.organizationId));
    this.socket = socket;
    this.status = 'connecting';
    socket.onmessage = (event) => {
      if (this.socket === socket && typeof event.data === 'string') this.receive(JSON.parse(event.data));
    };
    socket.onclose = (event) => {
      if (this.socket !== socket) return;

      this.socket = null;
      this.reset('offline');
      if (PERMANENT_CLOSE_CODES.includes(event.code) || !this.organizationId) return;

      const delay = RECONNECT_DELAYS_MS[Math.min(this.attempt, RECONNECT_DELAYS_MS.length - 1)];
      this.attempt += 1;
      this.retryTimer = setTimeout(() => this.open(), delay);
    };
  }

  private receive(message: TOfficeLiveServerMessage): void {
    if (message.type === 'welcome') {
      this.attempt = 0;
      this.selfId = message.you;
      this.players = Object.fromEntries(message.players.map((player) => [player.id, player]));
      this.games = Object.fromEntries(message.games.map((game) => [game.table, game]));
      this.positions.clear();
      message.players.forEach((player) => this.positions.set(player.id, player));
      this.positionsVersion += 1;
      this.status = 'online';

      return;
    }

    if (message.type === 'join') {
      this.players[message.player.id] = message.player;
      this.positions.set(message.player.id, message.player);
      this.positionsVersion += 1;

      return;
    }

    if (message.type === 'leave') {
      delete this.players[message.id];
      this.positions.delete(message.id);
      this.positionsVersion += 1;

      return;
    }

    if (message.type === 'moves') {
      message.moves.forEach(({ id, ...position }) => this.positions.set(id, position));
      this.positionsVersion += 1;

      return;
    }

    if (message.type === 'game') {
      this.games[message.game.table] = message.game;

      return;
    }

    if (message.type === 'refused') {
      this.lastRefusal = { reason: message.reason, at: Date.now() };

      return;
    }

    this.chatKey += 1;
    const line: OfficeChatLine = {
      key: this.chatKey,
      playerId: message.id,
      name: this.players[message.id]?.name ?? '',
      text: message.type === 'chat' ? message.text : null,
      emote: message.type === 'emote' ? message.emote : null,
      at: message.at
    };
    this.chat = [...this.chat.slice(-(CHAT_LOG_LIMIT - 1)), line];
  }
}
