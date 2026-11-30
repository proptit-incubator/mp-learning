import { describe, expect, it } from 'vitest';
import {
  CARO_SIZE,
  leaveOfficeGame,
  moveInOfficeGame,
  newCaroBoard,
  newOfficeGame,
  playCaro,
  rematchOfficeGame,
  sitAtOfficeGame,
  type CaroBoard,
  type CaroMark,
  type OfficeGameState
} from '../src/functions/office-live';
import { ZOfficeLiveClientMessage } from '../src/validation/office/live';

function cell(column: number, row: number): number {
  return row * CARO_SIZE + column;
}

function playAll(moves: [CaroMark, number][]): CaroBoard {
  return moves.reduce<CaroBoard>((board, [mark, target]) => playCaro(board, mark, target)!, newCaroBoard());
}

function alternating(first: number[], second: number[]): [CaroMark, number][] {
  return first.flatMap((target, index): [CaroMark, number][] =>
    second[index] === undefined
      ? [[0, target]]
      : [
          [0, target],
          [1, second[index]]
        ]
  );
}

describe('caro board', () => {
  it('lets the first player open and then alternates turns', () => {
    const board = playCaro(newCaroBoard(), 0, cell(5, 5))!;

    expect(board.cells[cell(5, 5)]).toBe(0);
    expect(board.turn).toBe(1);
    expect(playCaro(board, 0, cell(6, 5))).toBeNull();
    expect(playCaro(board, 1, cell(6, 5))!.turn).toBe(0);
  });

  it('refuses a taken cell, a cell off the board and a fractional cell', () => {
    const board = playCaro(newCaroBoard(), 0, cell(0, 0))!;

    expect(playCaro(board, 1, cell(0, 0))).toBeNull();
    expect(playCaro(board, 1, -1)).toBeNull();
    expect(playCaro(board, 1, CARO_SIZE * CARO_SIZE)).toBeNull();
    expect(playCaro(board, 1, 1.5)).toBeNull();
  });

  it.each([
    ['a row', [0, 1, 2, 3, 4].map((x) => cell(x, 0)), [0, 1, 2, 3].map((x) => cell(x, 5))],
    ['a column', [0, 1, 2, 3, 4].map((y) => cell(3, y)), [0, 1, 2, 3].map((y) => cell(8, y))],
    ['a falling diagonal', [0, 1, 2, 3, 4].map((step) => cell(step, step)), [0, 1, 2, 3].map((x) => cell(x + 6, 0))],
    ['a rising diagonal', [0, 1, 2, 3, 4].map((step) => cell(step, 4 - step)), [0, 1, 2, 3].map((x) => cell(x, 9))]
  ])('wins with five along %s and reports the winning cells', (_name, winning, losing) => {
    const board = playAll(alternating(winning, losing));

    expect(board.winner).toBe(0);
    expect(board.line).toEqual([...winning].sort((a, b) => a - b));
  });

  it('wins when the last stone joins two shorter runs', () => {
    const board = playAll(
      alternating(
        [cell(0, 0), cell(1, 0), cell(3, 0), cell(4, 0), cell(2, 0)],
        [cell(0, 6), cell(1, 6), cell(2, 6), cell(3, 6)]
      )
    );

    expect(board.winner).toBe(0);
  });

  it('does not win with four in a row or with a run that wraps to the next row', () => {
    const four = playAll(
      alternating(
        [0, 1, 2, 3].map((x) => cell(x, 0)),
        [0, 1, 2].map((x) => cell(x, 5))
      )
    );
    const wrapped = playAll(
      alternating(
        [cell(10, 0), cell(11, 0), cell(0, 1), cell(1, 1), cell(2, 1)],
        [cell(0, 7), cell(1, 7), cell(2, 7), cell(3, 7)]
      )
    );

    expect(four.winner).toBeNull();
    expect(wrapped.winner).toBeNull();
  });

  it('accepts no move after the game is won', () => {
    const board = playAll(
      alternating(
        [0, 1, 2, 3, 4].map((x) => cell(x, 0)),
        [0, 1, 2, 3].map((x) => cell(x, 5))
      )
    );

    expect(playCaro(board, 1, cell(9, 9))).toBeNull();
  });
});

describe('office game table', () => {
  function started(): OfficeGameState {
    return sitAtOfficeGame(sitAtOfficeGame(newOfficeGame('caro-1'), 'an')!, 'binh')!;
  }

  it('waits for a second person, then starts with the first to sit moving first', () => {
    const waiting = sitAtOfficeGame(newOfficeGame('caro-1'), 'an')!;

    expect(waiting).toMatchObject({ status: 'waiting', players: ['an', null] });
    expect(sitAtOfficeGame(waiting, 'an')).toBeNull();
    expect(started()).toMatchObject({ status: 'playing', players: ['an', 'binh'] });
    expect(sitAtOfficeGame(started(), 'chi')).toBeNull();
  });

  it('accepts moves only from the seated person whose turn it is', () => {
    const game = started();

    expect(moveInOfficeGame(game, 'binh', 0)).toBeNull();
    expect(moveInOfficeGame(game, 'chi', 0)).toBeNull();
    expect(moveInOfficeGame(game, 'an', 0)!.board.turn).toBe(1);
  });

  it('finishes the game on a win', () => {
    const moves = alternating([0, 1, 2, 3, 4], [24, 25, 26, 27]);
    const game = moves.reduce(
      (state, [mark, target]) => moveInOfficeGame(state, mark === 0 ? 'an' : 'binh', target)!,
      started()
    );

    expect(game).toMatchObject({ status: 'finished', forfeitedBy: null });
    expect(game.board.winner).toBe(0);
  });

  it('forfeits to the other player when someone leaves mid-game, and frees a table nobody is playing at', () => {
    const forfeited = leaveOfficeGame(started(), 'an')!;
    const waiting = sitAtOfficeGame(newOfficeGame('caro-2'), 'an')!;

    expect(forfeited).toMatchObject({ status: 'finished', forfeitedBy: 'an' });
    expect(forfeited.board.winner).toBe(1);
    expect(leaveOfficeGame(waiting, 'an')).toMatchObject({ status: 'waiting', players: [null, null] });
    expect(leaveOfficeGame(started(), 'chi')).toBeNull();
  });

  it('rematches the same two people with the opening move swapped', () => {
    const finished = leaveOfficeGame(started(), 'an')!;

    expect(rematchOfficeGame(started(), 'an')).toBeNull();
    expect(rematchOfficeGame(finished, 'chi')).toBeNull();
    expect(rematchOfficeGame(finished, 'binh')).toMatchObject({ status: 'playing', players: ['binh', 'an'] });
  });

  it('lets someone new take a table whose game has ended', () => {
    const finished = leaveOfficeGame(started(), 'an')!;

    expect(sitAtOfficeGame(finished, 'chi')).toMatchObject({ status: 'waiting', players: ['chi', null] });
  });
});

describe('live client messages', () => {
  it('accepts a well-formed move, chat and game move', () => {
    const messages = [
      { type: 'move', floor: 0, x: 1.5, z: 2, heading: 0.4, isSeated: false },
      { type: 'chat', text: '  xin chào  ' },
      { type: 'game.move', table: 'caro-1', cell: 143 }
    ];

    expect(messages.map((message) => ZOfficeLiveClientMessage.safeParse(message).success)).toEqual([true, true, true]);
    expect(ZOfficeLiveClientMessage.parse(messages[1])).toEqual({ type: 'chat', text: 'xin chào' });
  });

  it('rejects positions outside the building, empty or oversized chat and unknown tables', () => {
    const messages = [
      { type: 'move', floor: 0, x: 9999, z: 2, heading: 0, isSeated: false },
      { type: 'move', floor: 0, x: Number.NaN, z: 2, heading: 0, isSeated: false },
      { type: 'chat', text: '   ' },
      { type: 'chat', text: 'a'.repeat(201) },
      { type: 'game.sit', table: 'poker-1' },
      { type: 'game.move', table: 'caro-1', cell: 144 },
      { type: 'teleport', x: 1 }
    ];

    expect(messages.every((message) => !ZOfficeLiveClientMessage.safeParse(message).success)).toBe(true);
  });
});
