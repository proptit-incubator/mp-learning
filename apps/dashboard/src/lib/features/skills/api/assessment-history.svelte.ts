import { get } from 'svelte/store';
import { SKILL_RATING_SOURCES, type TSkillRatingSource } from '@cio/utils/validation/skills';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import type { GetMySkillAssessmentHistoryRequest, SkillAssessmentHistory } from '../utils/types';

export class SkillAssessmentHistoryApi extends BaseApi {
  organizationId = $state('');
  profileId = $state('');
  data = $state<SkillAssessmentHistory | null>(null);
  skills = $state<SkillAssessmentHistory['skills']>([]);
  skillId = $state('all');
  source = $state<TSkillRatingSource | 'all'>('all');
  cursors = $state<(string | undefined)[]>([undefined]);
  page = $derived(this.cursors.length);
  failed = $state(false);
  private controller: AbortController | undefined;

  cancel() {
    this.controller?.abort();
  }

  loadScope(organizationId: string, profileId: string) {
    this.cancel();
    this.organizationId = organizationId;
    this.profileId = profileId;
    this.skills = [];
    this.data = null;
    this.failed = false;
    this.clearFilters();
  }

  setSkill(skillId: string) {
    this.skillId = skillId;
    this.restart();
  }

  setSource(value: string) {
    this.source = SKILL_RATING_SOURCES.find((source) => source === value) ?? 'all';
    this.restart();
  }

  clearFilters() {
    this.skillId = 'all';
    this.source = 'all';
    this.restart();
  }

  restart() {
    this.cursors = [undefined];
    void this.loadPage();
  }

  next() {
    if (!this.data?.nextCursor) return;

    this.cursors = [...this.cursors, this.data.nextCursor];
    void this.loadPage();
  }

  previous() {
    if (this.page <= 1) return;

    this.cursors = this.cursors.slice(0, -1);
    void this.loadPage();
  }

  async loadPage() {
    const organizationId = this.organizationId;
    const profileId = this.profileId;
    if (!organizationId || !profileId || get(currentOrg).id !== organizationId || get(profile).id !== profileId) return;

    this.cancel();
    const controller = new AbortController();
    this.controller = controller;
    this.data = null;
    this.failed = false;
    const query = {
      skillId: this.skillId === 'all' ? undefined : this.skillId,
      source: this.source === 'all' ? undefined : this.source,
      before: this.cursors.at(-1)
    };
    const result = await this.execute<GetMySkillAssessmentHistoryRequest>({
      requestFn: () => classroomio.skills.history.me.$get({ query }, { init: { signal: controller.signal } }),
      logContext: 'loading skill assessment history'
    });
    if (controller.signal.aborted || get(currentOrg).id !== organizationId || get(profile).id !== profileId) return;

    this.data = result?.data ?? null;
    if (this.data) this.skills = this.data.skills;
    this.failed = !this.data;
  }
}
