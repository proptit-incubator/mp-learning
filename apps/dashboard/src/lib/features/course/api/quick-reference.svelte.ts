import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ApiError } from '$lib/utils/services/api/types';
import { ZCourseQuickReferenceAction, type TCourseQuickReference } from '@cio/utils/validation/course';
import { QuickReferenceFavoriteApi } from './quick-reference-favorite.svelte';
import { getQuickReferenceChanges } from '../utils/quick-reference-changes';
import type {
  GetQuickReferenceAuthorRequest,
  GetQuickReferenceRequest,
  QuickReferenceAction,
  QuickReferenceAuthor,
  QuickReferenceLearner,
  UpdateQuickReferenceRequest
} from '../utils/types';

const endpoint = classroomio.course[':courseId']['quick-reference'];

function formFrom(card: TCourseQuickReference | null) {
  return { title: card?.title ?? '', context: card?.context ?? '', steps: [...(card?.steps ?? [''])] };
}

export class QuickReferenceApi extends BaseApi {
  favorite = new QuickReferenceFavoriteApi();
  author = $state<QuickReferenceAuthor | null>(null);
  learner = $state<QuickReferenceLearner | null>(null);
  form = $state(formFrom(null));
  draftReviewDueDate = $state('');
  reviewDueDate = $state('');
  reviewStale = $state(false);
  loadState = $state<'loading' | 'ready' | 'hidden' | 'error'>('loading');
  message = $state<
    | 'saved'
    | 'published'
    | 'unpublished'
    | 'reviewed'
    | 'save_error'
    | 'invalid'
    | 'review_error'
    | 'review_stale'
    | 'review_refresh_error'
    | null
  >(null);
  #controller = new AbortController();

  get dirty() {
    return (
      this.author !== null &&
      (JSON.stringify(this.form) !== JSON.stringify(formFrom(this.author.draft)) ||
        this.draftReviewDueDate !== (this.author.draftReviewDueDate ?? ''))
    );
  }

  get valid() {
    return ZCourseQuickReferenceAction.safeParse({
      action: 'save',
      card: this.form,
      reviewDueDate: this.draftReviewDueDate || null
    }).success;
  }

  get canPublish() {
    return (
      !this.isLoading &&
      !this.reviewStale &&
      this.valid &&
      (this.dirty || !this.author?.published || this.draftDiffersFromPublished)
    );
  }

  get canReview() {
    return (
      !this.isLoading &&
      !this.reviewStale &&
      !!this.author?.published &&
      ZCourseQuickReferenceAction.safeParse({
        action: 'review',
        expectedRevision: this.author.publishedRevision,
        reviewDueDate: this.reviewDueDate || null
      }).success
    );
  }

  get draftDiffersFromPublished() {
    return (
      JSON.stringify(formFrom(this.author?.draft ?? null)) !== JSON.stringify(formFrom(this.author?.published ?? null)) ||
      this.author?.draftReviewDueDate !== this.author?.reviewDueDate
    );
  }

  get publicationChanges() {
    if (!this.author?.published || this.reviewStale) return null;

    const proposed = ZCourseQuickReferenceAction.safeParse({
      action: 'publish',
      card: this.form,
      reviewDueDate: this.draftReviewDueDate || null
    });
    if (!proposed.success || proposed.data.action !== 'publish') return null;

    return getQuickReferenceChanges(
      this.author.published,
      proposed.data.card,
      this.author.reviewDueDate,
      proposed.data.reviewDueDate ?? null
    );
  }

  cancel() {
    this.#controller.abort();
    this.favorite.cancel();
  }

  private async loadResponse(request: () => Promise<Response>) {
    try {
      const response = await request();
      if (response.status === 403 || response.status === 404) this.loadState = 'hidden';
      return response;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) this.loadState = 'hidden';
      throw error;
    }
  }

  private finishFailedLoad() {
    if (this.loadState !== 'hidden') this.loadState = 'error';
  }

  async loadAuthor(courseId: string) {
    if (this.isLoading) return;

    const refreshing = this.reviewStale;
    const preserveEdits = refreshing && this.dirty;
    if (!refreshing) this.loadState = 'loading';
    const signal = this.#controller.signal;
    const result = await this.execute<GetQuickReferenceAuthorRequest>({
      requestFn: () => this.loadResponse(() => endpoint.author.$get({ param: { courseId } }, { init: { signal } })),
      logContext: 'loading quick reference draft'
    });
    if (signal.aborted) return;

    if (!result) {
      if (refreshing && this.loadState !== 'hidden') {
        this.message = 'review_refresh_error';
        return;
      }

      this.finishFailedLoad();
      return;
    }

    this.author = result.data;
    if (!preserveEdits) this.resetForm();
    this.reviewDueDate = result.data.reviewDueDate ?? '';
    this.reviewStale = false;
    this.message = null;
    this.loadState = 'ready';
  }

  async loadLearner(courseId: string) {
    if (this.isLoading || !this.favorite.isActive()) return;

    this.loadState = 'loading';
    const signal = this.#controller.signal;
    const result = await this.execute<GetQuickReferenceRequest>({
      requestFn: () =>
        this.loadResponse(() => endpoint.$get({ param: { courseId } }, { init: { signal, cache: 'no-store' } })),
      logContext: 'loading quick reference'
    });
    if (signal.aborted || !this.favorite.isActive()) return;

    if (!result) {
      this.finishFailedLoad();
      return;
    }

    this.learner = result.data;
    this.loadState = 'ready';
  }

  async toggleFavorite(courseId: string) {
    if (!this.learner?.card || this.loadState !== 'ready' || this.isLoading || this.favorite.pendingCourseId) return;

    const result = await this.favorite.setSaved(courseId, !this.learner.saved);
    if (!this.favorite.isActive()) return;

    if (result && this.learner) {
      this.learner.saved = result.saved;
    } else if (this.favorite.unavailable) {
      this.learner = null;
      this.loadState = 'hidden';
    }
  }

  resetForm() {
    const next = formFrom(this.author?.draft ?? null);
    this.form.title = next.title;
    this.form.context = next.context;
    this.form.steps = next.steps;
    this.draftReviewDueDate = this.author?.draftReviewDueDate ?? '';
    if (!this.reviewStale) this.message = null;
  }

  addStep() {
    if (this.form.steps.length < 8) this.form.steps.push('');
  }

  removeStep(index: number) {
    if (this.form.steps.length > 1) this.form.steps.splice(index, 1);
  }

  async update(courseId: string, action: QuickReferenceAction) {
    if (this.isLoading || this.reviewStale || this.loadState !== 'ready' || !this.author) return;

    if (action === 'review' && !this.canReview) return;

    const payload =
      action === 'unpublish'
        ? { action }
        : action === 'review'
          ? { action, expectedRevision: this.author.publishedRevision, reviewDueDate: this.reviewDueDate || null }
          : { action, card: this.form, reviewDueDate: this.draftReviewDueDate || null };
    const parsed = ZCourseQuickReferenceAction.safeParse(payload);
    if (!parsed.success) {
      this.message = 'invalid';
      return;
    }

    const preserveEdits = (action === 'review' || action === 'unpublish') && this.dirty;
    const previousRevision = this.author.publishedRevision;
    const signal = this.#controller.signal;
    this.message = null;
    const result = await this.execute<UpdateQuickReferenceRequest>({
      requestFn: async () => {
        try {
          const response = await endpoint.author.$put({ param: { courseId }, json: parsed.data }, { init: { signal } });
          if (action === 'review' && response.status === 409) this.reviewStale = true;
          return response;
        } catch (error) {
          if (action === 'review' && error instanceof ApiError && error.status === 409) this.reviewStale = true;
          throw error;
        }
      },
      logContext: 'updating quick reference'
    });
    if (signal.aborted) return;

    if (!result) {
      this.message = this.reviewStale ? 'review_stale' : action === 'review' ? 'review_error' : 'save_error';
      return;
    }

    this.author = result.data;
    if (!preserveEdits) this.resetForm();
    if (action !== 'save' || result.data.publishedRevision !== previousRevision) {
      this.reviewDueDate = result.data.reviewDueDate ?? '';
    }
    this.message =
      action === 'publish' ? 'published' : action === 'unpublish' ? 'unpublished' : action === 'review' ? 'reviewed' : 'saved';
  }
}
