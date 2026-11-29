import type { OfficePlacement } from '@cio/utils/functions/office-workspace';

import { firstFreePlacement, isLayoutValid, nextRotation, nextVariant } from '../utils/office-utils';
import type { OfficeInventoryItem } from '../utils/types';

const HISTORY_LIMIT = 40;

function samePlacements(first: OfficePlacement[], second: OfficePlacement[]): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/**
 * The draft of a desk layout while the person is rearranging it. Every change is checked with the same rules the
 * server applies, so an edit that cannot be saved is never applied to the draft.
 */
export class OfficeEditor {
  isActive = $state(false);
  placements = $state<OfficePlacement[]>([]);
  selectedId = $state<string | null>(null);
  private saved = $state<OfficePlacement[]>([]);
  private undoStack = $state<OfficePlacement[][]>([]);
  private redoStack = $state<OfficePlacement[][]>([]);
  private templateKey = 'starter-desk';
  private inventory: OfficeInventoryItem[] = [];
  private slotLimit = 0;

  isDirty = $derived(!samePlacements(this.placements, this.saved));
  canUndo = $derived(this.undoStack.length > 0);
  canRedo = $derived(this.redoStack.length > 0);
  selected = $derived(this.placements.find((placement) => placement.inventoryId === this.selectedId) ?? null);
  isFull = $derived(this.placements.length >= this.slotLimit);

  /** Loads what is saved on the server as the starting point of the draft. */
  sync(templateKey: string, placements: OfficePlacement[], inventory: OfficeInventoryItem[], slotLimit: number) {
    this.templateKey = templateKey;
    this.inventory = inventory;
    this.slotLimit = slotLimit;
    this.saved = placements.map((placement) => ({ ...placement }));
    this.placements = placements.map((placement) => ({ ...placement }));
    this.undoStack = [];
    this.redoStack = [];
    if (this.selectedId && !inventory.some((item) => item.id === this.selectedId)) this.selectedId = null;
  }

  /** Refreshes what the person owns without touching the draft, so something bought mid-edit can be placed. */
  setInventory(inventory: OfficeInventoryItem[], slotLimit: number) {
    this.inventory = inventory;
    this.slotLimit = slotLimit;
  }

  open() {
    this.isActive = true;
  }

  close() {
    this.isActive = false;
    this.selectedId = null;
  }

  isPlaced(inventoryId: string): boolean {
    return this.placements.some((placement) => placement.inventoryId === inventoryId);
  }

  canMove(inventoryId: string, cell: { x: number; y: number }): boolean {
    return this.isAcceptable(this.withChange(inventoryId, cell));
  }

  /** Puts an unplaced item on its first free cell. Returns false when its zone is full or the slot limit is reached. */
  place(item: OfficeInventoryItem): boolean {
    if (this.isPlaced(item.id)) return true;

    const placement = firstFreePlacement(this.templateKey, this.placements, this.inventory, item);
    if (!placement) return false;

    const isApplied = this.apply([...this.placements, placement]);
    if (isApplied) this.selectedId = item.id;

    return isApplied;
  }

  store(inventoryId: string) {
    this.apply(this.placements.filter((placement) => placement.inventoryId !== inventoryId));
    if (this.selectedId === inventoryId) this.selectedId = null;
  }

  move(inventoryId: string, cell: { x: number; y: number }): boolean {
    return this.apply(this.withChange(inventoryId, cell));
  }

  rotate(inventoryId: string): boolean {
    const placement = this.placements.find((candidate) => candidate.inventoryId === inventoryId);
    if (!placement) return false;

    return this.apply(this.withChange(inventoryId, { rotation: nextRotation(placement.rotation) }));
  }

  cycleVariant(inventoryId: string) {
    const placement = this.placements.find((candidate) => candidate.inventoryId === inventoryId);
    const item = this.inventory.find((candidate) => candidate.id === inventoryId);
    if (!placement || !item) return;

    this.apply(this.withChange(inventoryId, { variant: nextVariant(item.variants, placement.variant) }));
  }

  clear() {
    this.apply([]);
    this.selectedId = null;
  }

  undo() {
    const previous = this.undoStack.at(-1);
    if (!previous) return;

    this.redoStack = [...this.redoStack, this.placements];
    this.undoStack = this.undoStack.slice(0, -1);
    this.placements = previous;
  }

  redo() {
    const next = this.redoStack.at(-1);
    if (!next) return;

    this.undoStack = [...this.undoStack, this.placements];
    this.redoStack = this.redoStack.slice(0, -1);
    this.placements = next;
  }

  discard() {
    this.placements = this.saved.map((placement) => ({ ...placement }));
    this.undoStack = [];
    this.redoStack = [];
    this.selectedId = null;
  }

  private withChange(inventoryId: string, change: Partial<OfficePlacement>): OfficePlacement[] {
    return this.placements.map((placement) =>
      placement.inventoryId === inventoryId ? { ...placement, ...change } : placement
    );
  }

  private isAcceptable(candidate: OfficePlacement[]): boolean {
    return isLayoutValid(this.templateKey, candidate, this.inventory, this.slotLimit);
  }

  private apply(candidate: OfficePlacement[]): boolean {
    if (!this.isAcceptable(candidate)) return false;
    if (samePlacements(candidate, this.placements)) return true;

    this.undoStack = [...this.undoStack.slice(-HISTORY_LIMIT + 1), this.placements];
    this.redoStack = [];
    this.placements = candidate;

    return true;
  }
}
