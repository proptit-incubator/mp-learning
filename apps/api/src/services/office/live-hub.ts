import {
  OFFICE_GAME_TABLES,
  OFFICE_LIVE_CHAT_MIN_INTERVAL_MS,
  OFFICE_LIVE_CHAT_PER_MINUTE,
  OFFICE_LIVE_MAX_MESSAGE_BYTES,
  OFFICE_LIVE_TICK_MS,
  leaveOfficeGame,
  moveInOfficeGame,
  newOfficeGame,
  rematchOfficeGame,
  sitAtOfficeGame,
  type OfficeGameState,
  type OfficeGameTable,
  type OfficeLivePlayer
} from '@cio/utils/functions/office-live';
import {
  ZOfficeLiveClientMessage,
  type TOfficeLiveClientMessage,
  type TOfficeLiveServerMessage
} from '@cio/utils/validation/office';

export const OFFICE_LIVE_REPLACED_CODE = 4001;
export const OFFICE_LIVE_CLOSED_CODE = 4002;
const CHAT_WINDOW_MS = 60_000;
const GAME_MIN_INTERVAL_MS = 0;
const GAME_ACTIONS_PER_MINUTE = 60;

export interface OfficeLiveSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type OfficeLiveIdentity = Pick<OfficeLivePlayer, 'id' | 'name' | 'level' | 'rankKey'>;

interface Connection {
  player: OfficeLivePlayer;
  socket: OfficeLiveSocket;
  chatTimes: number[];
  gameTimes: number[];
}

/**
 * Everyone of one organization who has the office open on this server process, with the game tables they share.
 * State lives in memory only: it is presence, not a record, and is gone when the last person leaves.
 */
class OfficeRoom {
  readonly connections = new Map<string, Connection>();
  readonly games = new Map<OfficeGameTable, OfficeGameState>(
    OFFICE_GAME_TABLES.map((table) => [table, newOfficeGame(table)])
  );
  readonly moved = new Set<string>();

  broadcast(message: TOfficeLiveServerMessage, exceptId?: string): void {
    const data = JSON.stringify(message);
    for (const [id, connection] of this.connections) {
      if (id !== exceptId) safeSend(connection.socket, data);
    }
  }

  setGame(game: OfficeGameState): void {
    this.games.set(game.table, game);
    this.broadcast({ type: 'game', game });
  }

  flushMoves(): void {
    if (!this.moved.size) return;

    const moves = [...this.moved].flatMap((id) => {
      const player = this.connections.get(id)?.player;

      return player
        ? [
            {
              id,
              floor: player.floor,
              x: player.x,
              z: player.z,
              heading: player.heading,
              isSeated: player.isSeated
            }
          ]
        : [];
    });
    this.moved.clear();
    if (moves.length) this.broadcast({ type: 'moves', moves });
  }
}

const rooms = new Map<string, OfficeRoom>();
let ticker: ReturnType<typeof setInterval> | null = null;

function safeSend(socket: OfficeLiveSocket, data: string): void {
  try {
    socket.send(data);
  } catch {
    return;
  }
}

/**
 * The action times of the last minute with now added, or null when one more action now would come too soon after
 * the previous one or go over the per-minute limit.
 */
function withinLimit(times: number[], minIntervalMs: number, perMinute: number): number[] | null {
  const now = Date.now();
  const recent = times.filter((time) => now - time < CHAT_WINDOW_MS);
  const isTooSoon = recent.length > 0 && now - recent[recent.length - 1] < minIntervalMs;
  if (isTooSoon || recent.length >= perMinute) return null;

  return [...recent, now];
}

function startTicker(): void {
  ticker ??= setInterval(() => rooms.forEach((room) => room.flushMoves()), OFFICE_LIVE_TICK_MS);
}

function stopTickerIfIdle(): void {
  if (rooms.size || !ticker) return;

  clearInterval(ticker);
  ticker = null;
}

/** One person's live connection to their organization's office. */
export class OfficeLiveSession {
  private isClosed = false;

  constructor(
    private readonly organizationId: string,
    private readonly room: OfficeRoom,
    private readonly connection: Connection
  ) {}

  private get id(): string {
    return this.connection.player.id;
  }

  private send(message: TOfficeLiveServerMessage): void {
    safeSend(this.connection.socket, JSON.stringify(message));
  }

  /** Handles one raw message from the client. Anything malformed or oversized is dropped. */
  handle(raw: string): void {
    if (this.isClosed || raw.length > OFFICE_LIVE_MAX_MESSAGE_BYTES) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }

    const message = ZOfficeLiveClientMessage.safeParse(parsed);
    if (message.success) this.apply(message.data);
  }

  private apply(message: TOfficeLiveClientMessage): void {
    if (message.type === 'move') {
      const { type: _type, ...position } = message;
      Object.assign(this.connection.player, position);
      this.room.moved.add(this.id);

      return;
    }

    if (message.type === 'chat') {
      if (!this.mayChat()) {
        this.send({ type: 'refused', reason: 'CHAT_TOO_FAST' });

        return;
      }

      this.room.broadcast({ type: 'chat', id: this.id, text: message.text, at: Date.now() });

      return;
    }

    if (message.type === 'emote') {
      if (this.mayChat()) this.room.broadcast({ type: 'emote', id: this.id, emote: message.emote, at: Date.now() });

      return;
    }

    if (!this.mayPlay()) {
      this.send({ type: 'refused', reason: 'GAME_NOT_ALLOWED' });

      return;
    }

    this.applyToGame(message);
  }

  private mayChat(): boolean {
    const recent = withinLimit(
      this.connection.chatTimes,
      OFFICE_LIVE_CHAT_MIN_INTERVAL_MS,
      OFFICE_LIVE_CHAT_PER_MINUTE
    );
    if (!recent) return false;

    this.connection.chatTimes = recent;

    return true;
  }

  private mayPlay(): boolean {
    const recent = withinLimit(this.connection.gameTimes, GAME_MIN_INTERVAL_MS, GAME_ACTIONS_PER_MINUTE);
    if (!recent) return false;

    this.connection.gameTimes = recent;

    return true;
  }

  private applyToGame(message: Extract<TOfficeLiveClientMessage, { table: OfficeGameTable }>): void {
    const game = this.room.games.get(message.table)!;
    const isAtAnotherTable = [...this.room.games.values()].some(
      (other) => other.table !== message.table && other.status !== 'finished' && other.players.includes(this.id)
    );
    const next =
      message.type === 'game.sit'
        ? isAtAnotherTable
          ? null
          : sitAtOfficeGame(game, this.id)
        : message.type === 'game.leave'
          ? leaveOfficeGame(game, this.id)
          : message.type === 'game.rematch'
            ? rematchOfficeGame(game, this.id)
            : moveInOfficeGame(game, this.id, message.cell);

    if (next) this.room.setGame(next);
    else this.send({ type: 'refused', reason: 'GAME_NOT_ALLOWED' });
  }

  /** Removes the person from the office: frees or forfeits their game table and tells everyone they left. */
  close(): void {
    if (this.isClosed) return;

    this.isClosed = true;
    if (this.room.connections.get(this.id) !== this.connection) return;

    this.room.connections.delete(this.id);
    this.room.moved.delete(this.id);
    for (const game of this.room.games.values()) {
      const next = leaveOfficeGame(game, this.id);
      if (next) this.room.setGame(next);
    }

    this.room.broadcast({ type: 'leave', id: this.id });
    if (!this.room.connections.size && rooms.get(this.organizationId) === this.room) rooms.delete(this.organizationId);
    stopTickerIfIdle();
  }
}

/**
 * Adds a person to their organization's live office and tells them who is already there. A second connection for
 * the same person replaces the first, so one person is never in the office twice.
 */
export function joinOfficeLive(
  organizationId: string,
  identity: OfficeLiveIdentity,
  socket: OfficeLiveSocket
): OfficeLiveSession {
  const room = rooms.get(organizationId) ?? new OfficeRoom();
  rooms.set(organizationId, room);

  const previous = room.connections.get(identity.id);
  const player: OfficeLivePlayer = previous
    ? { ...previous.player, ...identity }
    : { ...identity, floor: 0, x: 0, z: 0, heading: 0, isSeated: true };
  const connection: Connection = {
    player,
    socket,
    chatTimes: previous?.chatTimes ?? [],
    gameTimes: previous?.gameTimes ?? []
  };
  room.connections.set(identity.id, connection);
  if (previous) previous.socket.close(OFFICE_LIVE_REPLACED_CODE, 'replaced');
  else room.broadcast({ type: 'join', player }, identity.id);

  safeSend(
    socket,
    JSON.stringify({
      type: 'welcome',
      you: identity.id,
      players: [...room.connections.values()].map((other) => other.player),
      games: [...room.games.values()]
    } satisfies TOfficeLiveServerMessage)
  );
  startTicker();

  return new OfficeLiveSession(organizationId, room, connection);
}

/** Disconnects everyone from an organization's live office, for when the office is switched off. */
export function closeOfficeLiveRoom(organizationId: string): void {
  const room = rooms.get(organizationId);
  if (!room) return;

  rooms.delete(organizationId);
  const sockets = [...room.connections.values()].map((connection) => connection.socket);
  room.connections.clear();
  room.moved.clear();
  for (const socket of sockets) {
    try {
      socket.close(OFFICE_LIVE_CLOSED_CODE, 'office-disabled');
    } catch {
      continue;
    }
  }
  stopTickerIfIdle();
}

/** How many people are in an organization's live office on this process. For tests and diagnostics. */
export function officeLiveHeadcount(organizationId: string): number {
  return rooms.get(organizationId)?.connections.size ?? 0;
}
