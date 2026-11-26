import { get } from 'svelte/store';
import { ErrorCodes } from '@cio/utils/constants';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ApiError } from '$lib/utils/services/api/types';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import type {
  GetLiveSessionRsvpRequest,
  LiveSessionRsvp,
  LiveSessionRsvpResponse,
  LiveSessionRsvpScope,
  SetLiveSessionRsvpRequest
} from '../utils/types';

const endpoint = classroomio.course[':courseId'].lesson[':lessonId'].rsvp;

export class LiveSessionRsvpApi extends BaseApi {
  session = $state<LiveSessionRsvp | null>(null);
  feedback = $state<'saved' | 'full' | 'waitlist-unavailable' | 'stale' | 'error' | null>(null);
  #controller = new AbortController();
  #status = 0;

  get requiresRefresh() {
    return this.feedback === 'stale' || this.feedback === 'error';
  }

  get canJoinWaitlist() {
    return !!this.session && this.session.capacity !== null && this.session.fullyBooked && this.session.response !== 'attending';
  }

  cancel() {
    this.#controller.abort();
  }

  #isActive(scope: LiveSessionRsvpScope) {
    return (
      !this.#controller.signal.aborted &&
      get(currentOrg).id === scope.organizationId &&
      get(profile).id === scope.profileId
    );
  }

  async #request(request: () => Promise<Response>) {
    this.#status = 0;
    try {
      const response = await request();
      this.#status = response.status;
      return response;
    } catch (error) {
      if (error instanceof ApiError) this.#status = error.status ?? 0;

      throw error;
    }
  }

  async load(scope: LiveSessionRsvpScope, lessonAt: string, conflict: 'full' | 'waitlist-unavailable' | null = null) {
    if (!this.#isActive(scope) || this.isLoading) return;

    const { courseId, lessonId } = scope;
    const signal = this.#controller.signal;
    const result = await this.execute<GetLiveSessionRsvpRequest>({
      requestFn: () => this.#request(() => endpoint.$get({ param: { courseId, lessonId } }, { init: { signal } })),
      logContext: 'loading live session RSVP'
    });
    if (!this.#isActive(scope)) return;

    if (!result) {
      if (this.#status === 403 || this.#status === 404) {
        this.session = null;
        this.feedback = null;
      } else {
        this.feedback = 'error';
      }
      return;
    }

    if (Date.parse(result.data.startsAt) <= Date.now()) {
      this.session = null;
      this.feedback = null;
      return;
    }

    this.session = result.data;
    if (Date.parse(result.data.startsAt) !== Date.parse(lessonAt) || result.data.revision !== scope.revision) {
      this.feedback = 'stale';
    } else {
      this.feedback = conflict;
    }
  }

  async respond(scope: LiveSessionRsvpScope, response: LiveSessionRsvpResponse) {
    const session = this.session;
    if (!session || this.isLoading || this.requiresRefresh || !this.#isActive(scope)) return;

    if (response === 'attending' && session.fullyBooked && session.response !== 'attending') return;
    if (response === 'waiting' && !this.canJoinWaitlist) return;

    if (Date.parse(session.startsAt) <= Date.now()) {
      this.session = null;
      return;
    }

    const { courseId, lessonId } = scope;
    const { startsAt, revision } = session;
    const signal = this.#controller.signal;
    this.feedback = null;
    let conflict: 'full' | 'waitlist-unavailable' | null = null;
    const result = await this.execute<SetLiveSessionRsvpRequest>({
      requestFn: () =>
        this.#request(() =>
          endpoint.$put({ param: { courseId, lessonId }, json: { startsAt, revision, response } }, { init: { signal } })
        ),
      logContext: 'saving live session RSVP',
      onError: (error) => {
        if (typeof error !== 'object' || error === null || !('code' in error)) return;

        if (error.code === ErrorCodes.LIVE_TRAINING_FULL) conflict = 'full';
        if (error.code === ErrorCodes.LIVE_TRAINING_WAITLIST_UNAVAILABLE) conflict = 'waitlist-unavailable';
      }
    });
    if (!this.#isActive(scope)) return;

    if (result) {
      this.session = result.data;
      this.feedback = 'saved';
    } else if (this.#status === 403 || this.#status === 404) {
      this.session = null;
      this.feedback = null;
    } else if (this.#status === 409 && conflict) {
      await this.load(scope, startsAt, conflict);
    } else {
      this.feedback = this.#status === 409 ? 'stale' : 'error';
    }
  }
}
