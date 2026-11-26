import { BaseApi, classroomio } from '$lib/utils/services/api';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import { get } from 'svelte/store';
import { QuickReferenceFavoriteApi } from '$features/course/api/quick-reference-favorite.svelte';
import type { QuickReferenceLibrary, QuickReferenceLibraryRequest } from '../utils/types';

export class QuickReferenceLibraryApi extends BaseApi {
  library = $state<QuickReferenceLibrary | null>(null);
  loadFailed = $state(false);
  savedOnly = $state(false);
  favorite = new QuickReferenceFavoriteApi();
  favoriteFeedback = $state<'favorite_saved' | 'favorite_removed' | null>(null);
  #controller = new AbortController();
  #organizationId = get(currentOrg).id;
  #profileId = get(profile).id;

  cancel() {
    this.#controller.abort();
    this.favorite.cancel();
  }

  #isActive() {
    return (
      !this.#controller.signal.aborted &&
      get(currentOrg).id === this.#organizationId &&
      get(profile).id === this.#profileId
    );
  }

  async load(savedOnly = this.savedOnly) {
    if (!this.#isActive() || this.isLoading || this.favorite.pendingCourseId) return;

    this.savedOnly = savedOnly;
    this.library = null;
    this.loadFailed = false;
    this.favorite.failedCourseId = null;
    const signal = this.#controller.signal;
    const query = { saved: savedOnly ? 'true' as const : 'false' as const };
    const result = await this.execute<QuickReferenceLibraryRequest>({
      requestFn: () => classroomio.organization['quick-reference'].$get({ query }, { init: { signal, cache: 'no-store' } }),
      logContext: 'loading quick reference library'
    });
    if (!this.#isActive()) return;

    this.library = result?.data ?? null;
    this.loadFailed = !result;
  }

  async toggleFavorite(courseId: string) {
    const item = this.library?.items.find((card) => card.courseId === courseId);
    if (!item || this.isLoading || this.favorite.pendingCourseId) return;

    this.favoriteFeedback = null;
    const result = await this.favorite.setSaved(courseId, !item.saved);
    if (!this.#isActive()) return;

    if (result) {
      item.saved = result.saved;
      this.favoriteFeedback = result.saved ? 'favorite_saved' : 'favorite_removed';
      if (this.savedOnly && !result.saved) await this.load();
    } else if (this.favorite.unavailable) {
      await this.load();
    }
  }
}
