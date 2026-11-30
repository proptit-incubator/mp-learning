export const OFFICE_LIVE_TICK_MS = 100;
export const OFFICE_LIVE_CHAT_MAX_LENGTH = 200;
export const OFFICE_LIVE_CHAT_MIN_INTERVAL_MS = 700;
export const OFFICE_LIVE_CHAT_PER_MINUTE = 20;
export const OFFICE_LIVE_MAX_MESSAGE_BYTES = 2048;
export const OFFICE_LIVE_EMOTES = ['wave', 'clap', 'laugh', 'heart', 'thumbs'] as const;
export const OFFICE_GAME_TABLES = ['caro-1', 'caro-2'] as const;

export type OfficeLiveEmote = (typeof OFFICE_LIVE_EMOTES)[number];
export type OfficeGameTable = (typeof OFFICE_GAME_TABLES)[number];

/** Where a person stands in the shared office, in coordinates every client agrees on. */
export interface OfficeLivePosition {
  floor: number;
  x: number;
  z: number;
  heading: number;
  isSeated: boolean;
}

export interface OfficeLivePlayer extends OfficeLivePosition {
  id: string;
  name: string;
  level: number;
  rankKey: string;
}

export const CARO_SIZE = 12;
export const CARO_WIN_LENGTH = 5;

export type CaroMark = 0 | 1;

export interface CaroBoard {
  /** Row by row; null is an empty cell. */
  cells: (CaroMark | null)[];
  turn: CaroMark;
  winner: CaroMark | 'draw' | null;
  /** The cells of the winning run, when someone has won. */
  line: number[] | null;
}

export type OfficeGameStatus = 'waiting' | 'playing' | 'finished';

/** One game table as everyone in the office sees it. Seat 0 plays first. */
export interface OfficeGameState {
  table: OfficeGameTable;
  status: OfficeGameStatus;
  players: [string | null, string | null];
  board: CaroBoard;
  /** Who gave up or left, when the game ended that way. */
  forfeitedBy: string | null;
}

export function newCaroBoard(): CaroBoard {
  return { cells: Array.from({ length: CARO_SIZE * CARO_SIZE }, () => null), turn: 0, winner: null, line: null };
}

const CARO_DIRECTIONS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1]
];

function runThrough(cells: (CaroMark | null)[], cell: number, mark: CaroMark, [stepX, stepY]: [number, number]) {
  const column = cell % CARO_SIZE;
  const row = Math.floor(cell / CARO_SIZE);
  const run = [cell];
  for (const direction of [1, -1]) {
    let x = column + stepX * direction;
    let y = row + stepY * direction;
    while (x >= 0 && x < CARO_SIZE && y >= 0 && y < CARO_SIZE && cells[y * CARO_SIZE + x] === mark) {
      run.push(y * CARO_SIZE + x);
      x += stepX * direction;
      y += stepY * direction;
    }
  }

  return run;
}

/**
 * Places `mark` on `cell` and returns the next board, or null when the move is not allowed: the game is over, it is
 * not that player's turn, or the cell is taken or off the board. Five or more in a row in any direction wins.
 */
export function playCaro(board: CaroBoard, mark: CaroMark, cell: number): CaroBoard | null {
  const isOnBoard = Number.isInteger(cell) && cell >= 0 && cell < board.cells.length;
  if (board.winner !== null || board.turn !== mark || !isOnBoard || board.cells[cell] !== null) return null;

  const cells = [...board.cells];
  cells[cell] = mark;
  const line =
    CARO_DIRECTIONS.map((direction) => runThrough(cells, cell, mark, direction)).find(
      (run) => run.length >= CARO_WIN_LENGTH
    ) ?? null;
  const isFull = cells.every((value) => value !== null);

  return {
    cells,
    turn: mark === 0 ? 1 : 0,
    winner: line ? mark : isFull ? 'draw' : null,
    line: line ? [...line].sort((a, b) => a - b) : null
  };
}

export function newOfficeGame(table: OfficeGameTable): OfficeGameState {
  return { table, status: 'waiting', players: [null, null], board: newCaroBoard(), forfeitedBy: null };
}

/** Seats a person at a table. The game starts when the second seat fills. Null when they cannot sit. */
export function sitAtOfficeGame(game: OfficeGameState, playerId: string): OfficeGameState | null {
  if (game.status === 'playing' || game.players.includes(playerId)) return null;

  const base = game.status === 'finished' ? newOfficeGame(game.table) : game;
  const [first, second] = base.players;
  if (first !== null && second !== null) return null;

  const players: [string | null, string | null] = first === null ? [playerId, second] : [first, playerId];
  const isFull = players[0] !== null && players[1] !== null;

  return { ...base, players, status: isFull ? 'playing' : 'waiting' };
}

/** Removes a person from a table. Leaving a game in progress forfeits it to the other player. */
export function leaveOfficeGame(game: OfficeGameState, playerId: string): OfficeGameState | null {
  const seat = game.players.indexOf(playerId);
  if (seat < 0) return null;
  if (game.status !== 'playing') return newOfficeGame(game.table);

  const winner: CaroMark = seat === 0 ? 1 : 0;

  return { ...game, status: 'finished', forfeitedBy: playerId, board: { ...game.board, winner } };
}

/** Applies a move by the person sitting at the table. Null when it is not theirs to make. */
export function moveInOfficeGame(game: OfficeGameState, playerId: string, cell: number): OfficeGameState | null {
  const seat = game.players.indexOf(playerId);
  if (game.status !== 'playing' || seat < 0) return null;

  const board = playCaro(game.board, seat as CaroMark, cell);
  if (!board) return null;

  return { ...game, board, status: board.winner === null ? 'playing' : 'finished' };
}

/** Starts a fresh game between the same two people with the first move swapped. Null unless a game just ended. */
export function rematchOfficeGame(game: OfficeGameState, playerId: string): OfficeGameState | null {
  const [first, second] = game.players;
  if (game.status !== 'finished' || !game.players.includes(playerId) || !first || !second) return null;

  return { ...newOfficeGame(game.table), players: [second, first], status: 'playing' };
}
