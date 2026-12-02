import { officeRankForLevel } from '@cio/utils/functions/office-level';
import type { TOfficeViewMode } from '@cio/utils/validation/office';

import { officeApi } from '../api/office.svelte';
import { rememberOfficeViewMode } from '../utils/view-mode';
import { OfficeEditor } from './editor.svelte';

const REWARD_CHECKS = 5;
const REWARD_CHECK_MS = 3000;

/**
 * What the 3D office and its 2D counterpart share on one page: the loaded overview, the layout draft and the shop
 * panel. Both views read and write the same server state, so switching between them never forks a balance.
 */
export class OfficeSession {
  readonly editor = new OfficeEditor();
  isShopOpen = $state(false);
  private loadedOrganizationId = '';
  private rewardTimer: ReturnType<typeof setTimeout> | null = null;

  overview = $derived(officeApi.overview);
  slotLimit = $derived(officeApi.overview ? officeRankForLevel(officeApi.overview.profile.level).decorSlots : 0);
  placements = $derived(
    this.editor.isActive ? this.editor.placements : (officeApi.overview?.workspace.layout.placements ?? [])
  );

  /** Loads the overview once per organization; call from an effect that waits for the organization id. */
  load(organizationId: string) {
    if (!organizationId || organizationId === this.loadedOrganizationId) return;

    this.loadedOrganizationId = organizationId;
    officeApi.useOrganization(organizationId);
    void officeApi.loadOverview().then(() => {
      if (officeApi.loadState === 'ready') void officeApi.loadColleagues();
    });
  }

  /**
   * Rewards for learning are paid by a background worker a few seconds after the learning is saved. After the
   * person comes back from a lesson or a call, checks back a few times so the new EXP shows up without a reload.
   */
  watchForRewards() {
    this.stopWatchingForRewards();
    let checksLeft = REWARD_CHECKS;
    const check = async () => {
      checksLeft -= 1;
      const before = officeApi.overview?.profile.totalXp ?? null;
      await officeApi.loadOverview();
      const after = officeApi.overview?.profile.totalXp ?? null;
      if (checksLeft <= 0 || (before !== null && after !== before)) return;

      this.rewardTimer = setTimeout(check, REWARD_CHECK_MS);
    };
    this.rewardTimer = setTimeout(check, REWARD_CHECK_MS);
  }

  stopWatchingForRewards() {
    if (this.rewardTimer) clearTimeout(this.rewardTimer);
    this.rewardTimer = null;
  }

  /** Keeps the draft in step with the server unless the person has unsaved edits. Call from an effect. */
  syncDraft() {
    const overview = this.overview;
    if (!overview) return;

    this.editor.setInventory(overview.inventory, this.slotLimit);
    if (!this.editor.isDirty) this.resetDraft();
  }

  openEditor() {
    this.editor.open();
    void officeApi.markInventorySeen();
  }

  closeEditor() {
    this.editor.discard();
    this.editor.close();
  }

  async saveLayout() {
    const overview = this.overview;
    if (!overview) return;

    await officeApi.saveLayout(overview.workspace.layout.templateKey, this.editor.placements);
    this.resetDraft();
  }

  async chooseViewMode(viewMode: TOfficeViewMode) {
    rememberOfficeViewMode(viewMode);
    await officeApi.setViewMode(viewMode);
  }

  private resetDraft() {
    const latest = officeApi.overview;
    if (!latest) return;

    const slotLimit = officeRankForLevel(latest.profile.level).decorSlots;
    this.editor.sync(
      latest.workspace.layout.templateKey,
      latest.workspace.layout.placements,
      latest.inventory,
      slotLimit
    );
  }
}
