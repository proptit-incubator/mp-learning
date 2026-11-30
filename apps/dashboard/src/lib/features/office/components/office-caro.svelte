<script lang="ts">
  import XIcon from '@lucide/svelte/icons/x';
  import { CARO_SIZE, CARO_WIN_LENGTH, type OfficeGameState } from '@cio/utils/functions/office-live';

  import { t } from '$lib/utils/functions/translations';

  interface Props {
    game: OfficeGameState;
    selfId: string | null;
    nameOf: (playerId: string) => string;
    onSit: () => void;
    onLeave: () => void;
    onRematch: () => void;
    onPlay: (cell: number) => void;
    onClose: () => void;
  }

  let { game, selfId, nameOf, onSit, onLeave, onRematch, onPlay, onClose }: Props = $props();

  const MARKS = ['✕', '◯'];

  const mySeat = $derived(selfId ? game.players.indexOf(selfId) : -1);
  const isMyTurn = $derived(game.status === 'playing' && mySeat === game.board.turn);
  const winningCells = $derived(new Set(game.board.line ?? []));
  const statusText = $derived.by(() => {
    if (game.status === 'waiting') {
      return $t(game.players.some(Boolean) ? 'office.games.waiting_for_opponent' : 'office.games.empty_table');
    }

    if (game.status === 'playing') {
      const mover = game.players[game.board.turn];

      return isMyTurn
        ? $t('office.games.your_turn')
        : $t('office.games.their_turn', { name: mover ? nameOf(mover) : '' });
    }

    if (game.board.winner === 'draw') return $t('office.games.draw');

    const winner = game.board.winner === null ? null : game.players[game.board.winner];
    const winnerName = winner ? nameOf(winner) : '';

    return game.forfeitedBy
      ? $t('office.games.won_by_forfeit', { name: winnerName })
      : winner === selfId
        ? $t('office.games.you_won')
        : $t('office.games.won', { name: winnerName });
  });
</script>

<section class="office-caro" aria-label={$t('office.games.caro')} data-testid="office-caro" data-status={game.status}>
  <header class="flex items-start justify-between gap-3">
    <div class="min-w-0">
      <h2 class="text-base font-semibold">{$t('office.games.caro')}</h2>
      <p class="text-xs text-white/70">{$t('office.games.caro_rule', { count: CARO_WIN_LENGTH })}</p>
    </div>
    <button type="button" class="office-caro-icon" aria-label={$t('office.games.close')} onclick={onClose}>
      <XIcon class="custom size-4" aria-hidden="true" />
    </button>
  </header>

  <ul class="mt-2 grid grid-cols-2 gap-2 text-sm">
    {#each game.players as playerId, seat (seat)}
      <li
        class="office-caro-player"
        class:is-turn={game.status === 'playing' && game.board.turn === seat}
        data-testid="office-caro-seat-{seat}"
      >
        <span class="office-caro-mark" data-mark={seat}>{MARKS[seat]}</span>
        <span class="truncate">{playerId ? nameOf(playerId) : $t('office.games.free_seat')}</span>
      </li>
    {/each}
  </ul>

  <p class="mt-2 text-center text-sm font-medium" role="status" data-testid="office-caro-status">{statusText}</p>

  <div
    class="office-caro-board mt-2"
    style="grid-template-columns: repeat({CARO_SIZE}, minmax(0, 1fr));"
    role="grid"
    aria-label={$t('office.games.board')}
  >
    {#each game.board.cells as mark, cell (cell)}
      <button
        type="button"
        class="office-caro-cell"
        class:is-winning={winningCells.has(cell)}
        data-mark={mark ?? ''}
        data-testid="office-caro-cell-{cell}"
        disabled={!isMyTurn || mark !== null}
        aria-label={$t('office.games.cell', {
          row: Math.floor(cell / CARO_SIZE) + 1,
          column: (cell % CARO_SIZE) + 1
        })}
        onclick={() => onPlay(cell)}
      >
        {mark === null ? '' : MARKS[mark]}
      </button>
    {/each}
  </div>

  <footer class="mt-3 flex gap-2">
    {#if mySeat < 0 && game.status !== 'playing'}
      <button type="button" class="office-caro-primary" data-testid="office-caro-sit" onclick={onSit}>
        {$t('office.games.sit')}
      </button>
    {/if}
    {#if mySeat >= 0 && game.status === 'finished' && game.players.every(Boolean)}
      <button type="button" class="office-caro-primary" data-testid="office-caro-rematch" onclick={onRematch}>
        {$t('office.games.rematch')}
      </button>
    {/if}
    {#if mySeat >= 0}
      <button type="button" class="office-caro-secondary" data-testid="office-caro-leave" onclick={onLeave}>
        {$t(game.status === 'playing' ? 'office.games.forfeit' : 'office.games.leave')}
      </button>
    {/if}
  </footer>
</section>

<style>
  .office-caro {
    width: min(94vw, 23rem);
    border-radius: 1.3rem;
    border: 1px solid rgb(255 255 255 / 0.14);
    background: rgb(15 22 48 / 0.9);
    padding: 1rem;
    color: #fff;
    box-shadow: 0 24px 60px rgb(10 16 40 / 0.4);
    backdrop-filter: blur(14px);
  }

  .office-caro-icon {
    display: flex;
    height: 1.9rem;
    width: 1.9rem;
    flex: none;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.1);
  }

  .office-caro-player {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 0.45rem;
    border-radius: 0.8rem;
    border: 1px solid transparent;
    background: rgb(255 255 255 / 0.08);
    padding: 0.35rem 0.55rem;
  }

  .office-caro-player.is-turn {
    border-color: #7fd8f2;
    background: rgb(127 216 242 / 0.14);
  }

  .office-caro-mark,
  .office-caro-cell {
    font-weight: 700;
  }

  [data-mark='0'] {
    color: #7fd8f2;
  }

  [data-mark='1'] {
    color: #ffb16e;
  }

  .office-caro-board {
    display: grid;
    gap: 2px;
    border-radius: 0.7rem;
    background: rgb(255 255 255 / 0.14);
    padding: 2px;
  }

  .office-caro-cell {
    display: flex;
    aspect-ratio: 1;
    align-items: center;
    justify-content: center;
    border-radius: 0.25rem;
    background: rgb(15 22 48 / 0.95);
    font-size: 0.8rem;
    line-height: 1;
  }

  .office-caro-cell:not(:disabled):hover {
    background: rgb(127 216 242 / 0.3);
  }

  .office-caro-cell.is-winning {
    background: rgb(52 211 153 / 0.4);
  }

  .office-caro-primary,
  .office-caro-secondary {
    flex: 1;
    border-radius: 0.8rem;
    padding: 0.5rem;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .office-caro-primary {
    background: linear-gradient(120deg, #1859f1, #22a8e6);
  }

  .office-caro-secondary {
    background: rgb(255 255 255 / 0.12);
  }

  .office-caro-icon:focus-visible,
  .office-caro-cell:focus-visible,
  .office-caro-primary:focus-visible,
  .office-caro-secondary:focus-visible {
    outline: 2px solid #7fd8f2;
    outline-offset: 1px;
  }
</style>
