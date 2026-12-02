import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TOfficeLiveServerMessage } from '@cio/utils/validation/office';

import {
  OFFICE_LIVE_CLOSED_CODE,
  OFFICE_LIVE_REPLACED_CODE,
  closeOfficeLiveRoom,
  joinOfficeLive,
  officeLiveHeadcount,
  type OfficeLiveSession,
  type OfficeLiveSocket
} from './live-hub';

const ORGANIZATION = 'org-live-test';

class FakeSocket implements OfficeLiveSocket {
  readonly received: TOfficeLiveServerMessage[] = [];
  closedWith: number | undefined;

  send(data: string): void {
    this.received.push(JSON.parse(data));
  }

  close(code?: number): void {
    this.closedWith = code;
  }

  ofType<TType extends TOfficeLiveServerMessage['type']>(type: TType) {
    return this.received.filter(
      (message): message is Extract<TOfficeLiveServerMessage, { type: TType }> => message.type === type
    );
  }
}

const sessions: OfficeLiveSession[] = [];

function join(id: string, organization = ORGANIZATION) {
  const socket = new FakeSocket();
  const session = joinOfficeLive(organization, { id, name: id, level: 1, rankKey: 'ROOKIE' }, socket);
  sessions.push(session);

  return { socket, session, say: (message: object) => session.handle(JSON.stringify(message)) };
}

afterEach(() => {
  sessions.splice(0).forEach((session) => session.close());
  vi.useRealTimers();
});

describe('office live hub', () => {
  it('welcomes a newcomer with everyone present and announces them to the others', () => {
    const an = join('an');
    const binh = join('binh');

    expect(binh.socket.ofType('welcome')[0]).toMatchObject({ you: 'binh' });
    expect(binh.socket.ofType('welcome')[0].players.map((player) => player.id)).toEqual(['an', 'binh']);
    expect(binh.socket.ofType('welcome')[0].games).toHaveLength(2);
    expect(an.socket.ofType('join').map((message) => message.player.id)).toEqual(['binh']);
    expect(officeLiveHeadcount(ORGANIZATION)).toBe(2);
  });

  it('keeps organizations apart', () => {
    const an = join('an');
    const outsider = join('outsider', 'another-org');
    outsider.say({ type: 'chat', text: 'hello' });

    expect(an.socket.ofType('join')).toEqual([]);
    expect(an.socket.ofType('chat')).toEqual([]);
  });

  it('sends positions in batches on the tick, only for people who moved', () => {
    vi.useFakeTimers();
    const an = join('an');
    const binh = join('binh');
    an.say({ type: 'move', floor: 0, x: 3, z: 4, heading: 1, isSeated: false });
    an.say({ type: 'move', floor: 0, x: 5, z: 6, heading: 2, isSeated: false });

    expect(binh.socket.ofType('moves')).toEqual([]);
    vi.advanceTimersByTime(120);
    expect(binh.socket.ofType('moves')).toEqual([
      { type: 'moves', moves: [{ id: 'an', floor: 0, x: 5, z: 6, heading: 2, isSeated: false }] }
    ]);
    vi.advanceTimersByTime(300);
    expect(binh.socket.ofType('moves')).toHaveLength(1);
  });

  it('drops malformed, oversized and out-of-range messages', () => {
    vi.useFakeTimers();
    const an = join('an');
    const binh = join('binh');
    an.session.handle('not json');
    an.session.handle(JSON.stringify({ type: 'chat', text: 'a'.repeat(5000) }));
    an.say({ type: 'move', floor: 0, x: 99999, z: 0, heading: 0, isSeated: false });
    an.say({ type: 'promote', level: 30 });
    vi.advanceTimersByTime(200);

    expect(binh.socket.received.filter((message) => message.type !== 'welcome')).toEqual([]);
  });

  it('relays chat to everyone and refuses messages sent too fast', () => {
    vi.useFakeTimers();
    const an = join('an');
    const binh = join('binh');
    an.say({ type: 'chat', text: ' chào cả nhà ' });
    an.say({ type: 'chat', text: 'spam' });

    expect(binh.socket.ofType('chat').map((message) => message.text)).toEqual(['chào cả nhà']);
    expect(an.socket.ofType('chat')).toHaveLength(1);
    expect(an.socket.ofType('refused')).toEqual([{ type: 'refused', reason: 'CHAT_TOO_FAST' }]);

    vi.advanceTimersByTime(1000);
    an.say({ type: 'chat', text: 'lại đây' });
    expect(binh.socket.ofType('chat')).toHaveLength(2);
  });

  it('caps how many messages one person can send in a minute', () => {
    vi.useFakeTimers();
    const an = join('an');
    const binh = join('binh');
    for (let index = 0; index < 30; index += 1) {
      an.say({ type: 'chat', text: `tin ${index}` });
      vi.advanceTimersByTime(800);
    }

    expect(binh.socket.ofType('chat')).toHaveLength(20);
  });

  it('runs a game between two seated people and shows it to bystanders', () => {
    const an = join('an');
    const binh = join('binh');
    const chi = join('chi');
    an.say({ type: 'game.sit', table: 'caro-1' });
    binh.say({ type: 'game.sit', table: 'caro-1' });
    chi.say({ type: 'game.sit', table: 'caro-1' });
    binh.say({ type: 'game.move', table: 'caro-1', cell: 0 });
    an.say({ type: 'game.move', table: 'caro-1', cell: 0 });

    const seen = chi.socket.ofType('game').at(-1)!.game;

    expect(seen).toMatchObject({ status: 'playing', players: ['an', 'binh'] });
    expect(seen.board.cells[0]).toBe(0);
    expect(seen.board.turn).toBe(1);
    expect(chi.socket.ofType('refused')).toEqual([{ type: 'refused', reason: 'GAME_NOT_ALLOWED' }]);
    expect(binh.socket.ofType('refused')).toEqual([{ type: 'refused', reason: 'GAME_NOT_ALLOWED' }]);
  });

  it('does not let one person sit at two tables at once', () => {
    const an = join('an');
    an.say({ type: 'game.sit', table: 'caro-1' });
    an.say({ type: 'game.sit', table: 'caro-2' });

    expect(an.socket.ofType('refused')).toEqual([{ type: 'refused', reason: 'GAME_NOT_ALLOWED' }]);
  });

  it('forfeits a game and announces the departure when a player disconnects', () => {
    const an = join('an');
    const binh = join('binh');
    an.say({ type: 'game.sit', table: 'caro-2' });
    binh.say({ type: 'game.sit', table: 'caro-2' });
    an.session.close();

    expect(binh.socket.ofType('game').at(-1)!.game).toMatchObject({ status: 'finished', forfeitedBy: 'an' });
    expect(binh.socket.ofType('leave')).toEqual([{ type: 'leave', id: 'an' }]);
    expect(officeLiveHeadcount(ORGANIZATION)).toBe(1);
  });

  it('replaces an earlier connection of the same person without announcing a departure', () => {
    const first = join('an');
    const binh = join('binh');
    first.say({ type: 'move', floor: 2, x: 7, z: 8, heading: 0, isSeated: false });
    const second = join('an');
    first.session.close();

    expect(first.socket.closedWith).toBe(OFFICE_LIVE_REPLACED_CODE);
    expect(binh.socket.ofType('leave')).toEqual([]);
    expect(officeLiveHeadcount(ORGANIZATION)).toBe(2);
    expect(second.socket.ofType('welcome')[0].players.find((player) => player.id === 'an')).toMatchObject({
      floor: 2,
      x: 7,
      z: 8
    });
  });

  it('caps how many game actions one person can send in a minute', () => {
    const anh = join('anh');
    for (let index = 0; index < 31; index += 1) {
      anh.say({ type: 'game.sit', table: 'caro-1' });
      anh.say({ type: 'game.leave', table: 'caro-1' });
    }

    expect(anh.socket.ofType('refused')).toHaveLength(2);
  });

  it('disconnects everyone when the office of their organization is switched off', () => {
    const anh = join('anh');
    const binh = join('binh');
    const other = join('chi', 'org-live-other');

    closeOfficeLiveRoom(ORGANIZATION);

    expect([anh.socket.closedWith, binh.socket.closedWith]).toEqual([OFFICE_LIVE_CLOSED_CODE, OFFICE_LIVE_CLOSED_CODE]);
    expect(officeLiveHeadcount(ORGANIZATION)).toBe(0);
    expect(other.socket.closedWith).toBeUndefined();
    expect(officeLiveHeadcount('org-live-other')).toBe(1);
  });

  it('forgets an empty office', () => {
    const an = join('an');
    an.session.close();

    expect(officeLiveHeadcount(ORGANIZATION)).toBe(0);
  });
});
