import { get } from 'svelte/store';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ApiError, type RequestConfig } from '$lib/utils/services/api/types';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import { TRAINING_COLLECTION_COURSE_LIMIT, TRAINING_COLLECTION_LIMIT, ZTrainingCollection } from '@cio/utils/validation/course';
import type {
  AuthorCollection,
  CollectionAction,
  CollectionCourse,
  CollectionPicker,
  CreateCollectionRequest,
  LearnerCollection,
  ListAuthorCollectionsRequest,
  ListCollectionsRequest,
  SearchCollectionCoursesRequest,
  SetCollectionSavedRequest,
  UpdateCollectionRequest
} from '../utils/types';

const endpoint = classroomio.organization['training-collections'];

class ScopedCollectionsApi extends BaseApi {
  protected controller = new AbortController();
  private organizationId = get(currentOrg).id;
  private profileId = get(profile).id;
  protected status = 0;

  protected get active() {
    return !this.controller.signal.aborted && get(currentOrg).id === this.organizationId && get(profile).id === this.profileId;
  }

  protected async request(send: () => Promise<Response>) {
    this.status = 0;
    try {
      const response = await send();
      this.status = response.status;
      return response;
    } catch (error) {
      if (error instanceof ApiError) this.status = error.status ?? 0;
      throw error;
    }
  }

  cancel() {
    this.controller.abort();
  }
}

export class LearnerCollectionsApi extends ScopedCollectionsApi {
  collections = $state<LearnerCollection[]>([]);
  failed = $state(false);
  saveFailed = $state(false);
  pendingCollectionId = $state<string | null>(null);

  async load() {
    if (!this.active || this.isLoading) return;

    this.failed = false;
    this.saveFailed = false;
    const signal = this.controller.signal;
    const result = await this.execute<ListCollectionsRequest>({
      requestFn: () => this.request(() => endpoint.$get({}, { init: { signal, cache: 'no-store' } })),
      logContext: 'loading training collections'
    });
    if (!this.active) return;

    this.collections = result?.data ?? [];
    this.failed = !result && this.status !== 403 && this.status !== 404;
  }

  async setSaved(collectionId: string, saved: boolean) {
    if (!this.active || this.isLoading) return;

    const collection = this.collections.find(({ id }) => id === collectionId);
    if (!collection?.canSave || collection.saved === saved) return;

    this.pendingCollectionId = collectionId;
    this.saveFailed = false;
    const init: RequestConfig = { signal: this.controller.signal, cache: 'no-store', retries: 0 };
    const result = await this.execute<SetCollectionSavedRequest>({
      requestFn: () =>
        this.request(() =>
          endpoint[':collectionId'].saved.$put({ param: { collectionId }, json: { saved } }, { init })
        ),
      logContext: 'updating saved training collection'
    });
    if (!this.active) return;

    this.pendingCollectionId = null;
    if (result) {
      collection.saved = result.data.saved;
      return;
    }

    await this.load();
    if (this.active) this.saveFailed = true;
  }
}

export class CollectionPickerApi extends ScopedCollectionsApi {
  result = $state<CollectionPicker | null>(null);
  failed = $state(false);
  page = $state(1);
  search = $state('');
  private pending: AbortController | null = null;

  async load(search = this.search, page = this.page) {
    if (!this.active) return;

    this.pending?.abort();
    const controller = new AbortController();
    this.pending = controller;
    this.search = search;
    this.page = page;
    this.result = null;
    this.failed = false;
    const result = await this.execute<SearchCollectionCoursesRequest>({
      requestFn: () => endpoint.courses.$get({ query: { search, page: String(page) } }, { init: { signal: controller.signal, cache: 'no-store' } }),
      logContext: 'searching collection courses'
    });
    if (!this.active || controller.signal.aborted) return;

    this.result = result?.data ?? null;
    this.failed = !result;
  }

  override cancel() {
    this.pending?.abort();
    super.cancel();
  }
}

export class AuthorCollectionsApi extends ScopedCollectionsApi {
  collections = $state<AuthorCollection[]>([]);
  loadState = $state<'loading' | 'ready' | 'hidden' | 'error'>('loading');
  message = $state<'saved' | 'published' | 'unpublished' | 'save_error' | 'conflict' | 'limit' | 'invalid' | null>(null);
  editing = $state(false);
  selected = $state<AuthorCollection | null>(null);
  form = $state({ title: '', description: '', courses: [] as CollectionCourse[] });

  get atLimit() {
    return this.collections.length >= TRAINING_COLLECTION_LIMIT;
  }

  get atCourseLimit() {
    return this.form.courses.length >= TRAINING_COLLECTION_COURSE_LIMIT;
  }

  get fields() {
    return { title: this.form.title, description: this.form.description, courseIds: this.form.courses.map(({ id }) => id) };
  }

  get valid() {
    return this.form.courses.every(({ eligible }) => eligible) && ZTrainingCollection.safeParse(this.fields).success;
  }

  get dirty() {
    const original = this.selected;
    return this.form.title !== (original?.title ?? '') || this.form.description !== (original?.description ?? '') ||
      JSON.stringify(this.fields.courseIds) !== JSON.stringify(original?.courses.map(({ id }) => id) ?? []);
  }

  edit(collection: AuthorCollection | null) {
    this.selected = collection;
    this.form.title = collection?.title ?? '';
    this.form.description = collection?.description ?? '';
    this.form.courses = collection?.courses.map((course) => ({ ...course })) ?? [];
    this.editing = true;
    this.message = null;
  }

  close() {
    this.editing = false;
    this.selected = null;
    this.form.title = '';
    this.form.description = '';
    this.form.courses = [];
    this.message = null;
  }

  add(course: CollectionPicker['courses'][number]) {
    if (this.atCourseLimit || this.form.courses.some(({ id }) => id === course.id)) return;

    this.form.courses.push({ ...course, eligible: true });
  }

  remove(index: number) {
    this.form.courses.splice(index, 1);
  }

  move(index: number, offset: number) {
    const next = index + offset;
    if (next < 0 || next >= this.form.courses.length) return;

    const [course] = this.form.courses.splice(index, 1);
    this.form.courses.splice(next, 0, course);
  }

  async load(selectedId?: string) {
    if (!this.active || this.isLoading) return;

    this.close();
    this.collections = [];
    this.loadState = 'loading';
    const signal = this.controller.signal;
    const result = await this.execute<ListAuthorCollectionsRequest>({
      requestFn: () => this.request(() => endpoint.author.$get({}, { init: { signal, cache: 'no-store' } })),
      logContext: 'loading author collections'
    });
    if (!this.active) return;

    if (!result) {
      this.loadState = this.status === 403 || this.status === 404 ? 'hidden' : 'error';
      return;
    }

    this.collections = result.data;
    this.loadState = 'ready';
    const selected = result.data.find(({ id }) => id === selectedId);
    if (selected) this.edit(selected);
  }

  async update(action: CollectionAction) {
    if (!this.active || this.isLoading || !this.editing || this.loadState !== 'ready') return;

    const selected = this.selected;
    const parsed = ZTrainingCollection.safeParse(this.fields);
    if (action !== 'unpublish' && (!this.valid || !parsed.success)) {
      this.message = 'invalid';
      return;
    }

    this.message = null;
    const init: RequestConfig = { signal: this.controller.signal, cache: 'no-store', retries: 0 };
    const options = { init };
    const result = selected
      ? await this.execute<UpdateCollectionRequest>({
          requestFn: () => this.request(() => endpoint.author[':collectionId'].$put({
            param: { collectionId: selected.id },
            json: action === 'unpublish' ? { action, revision: selected.revision } : { action, revision: selected.revision, collection: this.fields }
          }, options)),
          logContext: 'updating training collection'
        })
      : await this.execute<CreateCollectionRequest>({
          requestFn: () => this.request(() => endpoint.author.$post({ json: this.fields }, options)),
          logContext: 'creating training collection'
        });
    if (!this.active) return;

    if (!result) {
      if (this.status === 403 || this.status === 404) {
        await this.load();
        return;
      }

      this.message = this.status === 409 ? (selected ? 'conflict' : 'limit') : 'save_error';
      return;
    }

    await this.load(result.data.id);
    if (this.active && this.loadState === 'ready') {
      this.message = action === 'publish' ? 'published' : action === 'unpublish' ? 'unpublished' : 'saved';
    }
  }
}
