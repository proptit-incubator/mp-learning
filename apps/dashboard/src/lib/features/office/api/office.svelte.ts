import type { OfficePlacement } from '@cio/utils/functions/office-workspace';
import type { TOfficeViewMode } from '@cio/utils/validation/office';

import type { OfficeKudosEmoji } from '@cio/utils/functions/office-feed';
import { snackbar } from '$features/ui/snackbar/store';
import { t } from '$lib/utils/functions/translations';
import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';

import { rememberOfficeViewMode } from '../utils/view-mode';
import type {
  AcknowledgeOfficeLevelUpRequest,
  GetOfficeAdminReportRequest,
  GetOfficeColleaguesRequest,
  AnswerOfficeReviewRequest,
  GetOfficeDiscoverRequest,
  GetOfficePassportRequest,
  BuyOfficeStreakFreezeRequest,
  GetOfficeFeedRequest,
  GetOfficeReviewRequest,
  GiveOfficeKudosRequest,
  MarkOfficeKudosSeenRequest,
  TakeBackOfficeKudosRequest,
  UpdateOfficeFeedPreferencesRequest,
  GetOfficeOverviewRequest,
  GetOfficeSettingsRequest,
  GetOfficeShopRequest,
  GetOfficeTodayRequest,
  MarkOfficeInventorySeenRequest,
  OfficeAdminReport,
  OfficeColleague,
  OfficeDiscover,
  OfficePassport,
  OfficeFeed,
  OfficeReview,
  OfficeLoadState,
  OfficeOverview,
  OfficeSettings,
  OfficeToday,
  OfficeShopItem,
  PurchaseOfficeItemRequest,
  RetryOfficeEventsRequest,
  SaveOfficeWorkspaceRequest,
  UpdateOfficePreferencesRequest,
  UpdateOfficeSettingsRequest
} from '../utils/types';

const PURCHASE_ERROR_KEYS: Record<string, string> = {
  OFFICE_INSUFFICIENT_COINS: 'office.shop.errors.insufficient_coins',
  OFFICE_ITEM_LOCKED: 'office.shop.errors.locked',
  OFFICE_ITEM_OWNED: 'office.shop.errors.owned'
};

function errorCode(error: unknown): string | null {
  const isCoded = typeof error === 'object' && error !== null && 'code' in error;

  return isCoded && typeof error.code === 'string' ? error.code : null;
}

class OfficeApi extends BaseApiWithErrors {
  loadState = $state<OfficeLoadState>('loading');
  overview = $state<OfficeOverview | null>(null);
  shop = $state<OfficeShopItem[] | null>(null);
  colleagues = $state<OfficeColleague[]>([]);
  today = $state<OfficeToday | null>(null);
  settings = $state<OfficeSettings | null>(null);
  isSavingLayout = $state(false);
  isSavingSettings = $state(false);
  adminReport = $state<OfficeAdminReport | null>(null);
  isRetryingEvents = $state(false);
  buyingItemKey = $state<string | null>(null);
  shopState = $state<'idle' | 'loading' | 'failed'>('idle');
  adminReportState = $state<'idle' | 'loading' | 'failed'>('idle');
  discover = $state<OfficeDiscover | null>(null);
  review = $state<OfficeReview | null>(null);
  feed = $state<OfficeFeed | null>(null);
  isBuyingFreeze = $state(false);
  discoverState = $state<'idle' | 'loading' | 'failed'>('idle');
  passport = $state<OfficePassport | null>(null);
  passportState = $state<'idle' | 'loading' | 'failed'>('idle');
  private organizationId = '';

  /**
   * Points the shared state at one organization. Switching organization drops everything loaded for the previous
   * one, and a state left over from an earlier failure goes back to loading so it cannot redirect anyone.
   */
  useOrganization(organizationId: string) {
    if (organizationId !== this.organizationId) {
      this.organizationId = organizationId;
      this.overview = null;
      this.shop = null;
      this.colleagues = [];
      this.today = null;
      this.adminReport = null;
      this.discover = null;
      this.passport = null;
      this.review = null;
      this.feed = null;
      this.loadState = 'loading';

      return;
    }

    if (this.loadState !== 'ready') this.loadState = 'loading';
  }

  async loadOverview() {
    await this.execute<GetOfficeOverviewRequest>({
      requestFn: () => classroomio.office.overview.$get(),
      logContext: 'loading MP Office',
      onSuccess: (response) => {
        this.overview = response.data;
        this.loadState = 'ready';
        rememberOfficeViewMode(response.data.profile.viewMode);
        void this.loadToday();
        void this.loadReview();
        void this.loadFeed();
      },
      onError: (error) => {
        const isDisabled = errorCode(error) === 'OFFICE_DISABLED';
        if (this.overview && !isDisabled) {
          snackbar.error('office.errors.load_title');

          return;
        }

        this.loadState = isDisabled ? 'disabled' : 'failed';
      }
    });
  }

  async loadToday() {
    await this.execute<GetOfficeTodayRequest>({
      requestFn: () => classroomio.office.today.$get(),
      logContext: 'loading today in MP Office',
      onSuccess: (response) => {
        this.today = response.data;
      }
    });
  }

  async loadColleagues() {
    await this.execute<GetOfficeColleaguesRequest>({
      requestFn: () => classroomio.office.colleagues.$get(),
      logContext: 'loading MP Office colleagues',
      onSuccess: (response) => {
        this.colleagues = response.data;
      }
    });
  }

  async loadShop() {
    this.shopState = 'loading';
    await this.execute<GetOfficeShopRequest>({
      requestFn: () => classroomio.office.shop.$get(),
      logContext: 'loading MP Shop',
      onSuccess: (response) => {
        this.shop = response.data;
        this.shopState = 'idle';
      },
      onError: () => {
        this.shopState = 'failed';
      }
    });
  }

  /** Buys an item. The same `idempotencyKey` may be sent again safely; resolves whether the item is now owned. */
  async purchase(itemKey: string, idempotencyKey: string): Promise<boolean> {
    this.buyingItemKey = itemKey;
    const result = await this.execute<PurchaseOfficeItemRequest>({
      requestFn: () => classroomio.office.shop.purchases.$post({ json: { itemKey, idempotencyKey } }),
      logContext: 'buying office item',
      onError: (error) => snackbar.error(PURCHASE_ERROR_KEYS[errorCode(error) ?? ''] ?? 'office.shop.errors.failed')
    });
    this.buyingItemKey = null;
    if (!result) return false;

    await Promise.all([this.loadOverview(), this.loadShop()]);
    snackbar.success('office.shop.purchased');

    return true;
  }

  /** Saves the layout against the revision last loaded. Resolves false when the server refused it. */
  async saveLayout(templateKey: string, placements: OfficePlacement[]): Promise<boolean> {
    if (!this.overview) return false;

    this.isSavingLayout = true;
    const revision = this.overview.workspace.revision;
    const result = await this.execute<SaveOfficeWorkspaceRequest>({
      requestFn: () => classroomio.office.workspace.$put({ json: { revision, templateKey, placements } }),
      logContext: 'saving office layout',
      onError: (error) =>
        snackbar.error(
          errorCode(error) === 'OFFICE_LAYOUT_CONFLICT'
            ? 'office.editor.errors.conflict'
            : 'office.editor.errors.failed'
        )
    });
    this.isSavingLayout = false;
    if (!result) {
      await this.loadOverview();

      return false;
    }

    await this.loadOverview();
    snackbar.success('office.editor.saved');

    return true;
  }

  async setViewMode(viewMode: TOfficeViewMode) {
    if (!this.overview) return;

    this.overview.profile.viewMode = viewMode;
    await this.execute<UpdateOfficePreferencesRequest>({
      requestFn: () => classroomio.office.preferences.$put({ json: { viewMode } }),
      logContext: 'saving office view mode',
      onError: () => snackbar.error('office.errors.preference_failed')
    });
  }

  async acknowledgeLevelUp() {
    if (this.overview) this.overview.profile.uncelebratedLevel = null;

    await this.execute<AcknowledgeOfficeLevelUpRequest>({
      requestFn: () => classroomio.office['level-up'].acknowledge.$post(),
      logContext: 'acknowledging level-up'
    });
  }

  async markInventorySeen() {
    if (!this.overview?.indicators.newItems) return;

    this.overview.indicators.newItems = 0;
    await this.execute<MarkOfficeInventorySeenRequest>({
      requestFn: () => classroomio.office.inventory.seen.$post(),
      logContext: 'marking office inventory as seen'
    });
  }

  async loadSettings() {
    await this.execute<GetOfficeSettingsRequest>({
      requestFn: () => classroomio.office.settings.$get(),
      logContext: 'loading MP Office settings',
      onSuccess: (response) => {
        this.settings = response.data;
      }
    });
  }

  /** Buys one streak freeze with Coin, then refreshes the balance and today's freezes. */
  async buyStreakFreeze() {
    this.isBuyingFreeze = true;
    const result = await this.execute<BuyOfficeStreakFreezeRequest>({
      requestFn: () => classroomio.office.streak.freezes.$post({ json: { idempotencyKey: crypto.randomUUID() } }),
      logContext: 'buying a streak freeze',
      onError: (error) =>
        snackbar.error(
          errorCode(error) === 'OFFICE_INSUFFICIENT_COINS'
            ? 'office.today.freezes.errors.coins'
            : errorCode(error) === 'CONFLICT'
              ? 'office.today.freezes.full'
              : 'office.today.freezes.errors.failed'
        )
    });
    this.isBuyingFreeze = false;
    if (!result) return;

    await Promise.all([this.loadOverview(), this.loadToday()]);
    snackbar.success('office.today.freezes.bought');
  }

  /** Loads the office feed of colleagues' learning moments, with the kudos given on them. */
  async loadFeed() {
    await this.execute<GetOfficeFeedRequest>({
      requestFn: () => classroomio.office.feed.$get(),
      logContext: 'loading the office feed',
      onSuccess: (response) => {
        this.feed = response.data;
      }
    });
  }

  async giveKudos(itemKey: string, emoji: OfficeKudosEmoji) {
    await this.execute<GiveOfficeKudosRequest>({
      requestFn: () => classroomio.office.feed.kudos.$post({ json: { itemKey, emoji } }),
      logContext: 'giving kudos',
      onSuccess: (response) => {
        this.feed = response.data;
      },
      onError: () => snackbar.error('office.feed.kudos_failed')
    });
  }

  async takeBackKudos(itemKey: string) {
    await this.execute<TakeBackOfficeKudosRequest>({
      requestFn: () => classroomio.office.feed.kudos.remove.$post({ json: { itemKey } }),
      logContext: 'taking back kudos',
      onSuccess: (response) => {
        this.feed = response.data;
      },
      onError: () => snackbar.error('office.feed.kudos_failed')
    });
  }

  async markKudosSeen() {
    await this.execute<MarkOfficeKudosSeenRequest>({
      requestFn: () => classroomio.office.feed.seen.$post(),
      logContext: 'marking kudos as seen',
      onSuccess: () => {
        if (this.feed) this.feed.unseenKudos = 0;
      }
    });
  }

  async setShareActivity(shareActivity: boolean) {
    await this.execute<UpdateOfficeFeedPreferencesRequest>({
      requestFn: () => classroomio.office.feed.preferences.$put({ json: { shareActivity } }),
      logContext: 'saving feed sharing',
      onSuccess: (response) => {
        this.feed = response.data;
      },
      onError: () => snackbar.error('office.feed.share_failed')
    });
  }

  /** Loads today's quick review; the day's questions are fixed by the server the first time. */
  async loadReview() {
    await this.execute<GetOfficeReviewRequest>({
      requestFn: () => classroomio.office.review.$get(),
      logContext: 'loading the quick review',
      onSuccess: (response) => {
        this.review = response.data;
      }
    });
  }

  /** Checks one answer of today's review; the response says whether it was right and which options were. */
  async answerReview(itemKey: string, optionIds: number[]) {
    await this.execute<AnswerOfficeReviewRequest>({
      requestFn: () => classroomio.office.review.answers.$post({ json: { itemKey, optionIds } }),
      logContext: 'checking a quick review answer',
      onSuccess: (response) => {
        this.review = response.data;
      },
      onError: () => {
        snackbar.error('office.review.check_failed');
        void this.loadReview();
      }
    });
  }

  /** Loads what the bookshelf offers the person. Keeps the previous picks on screen while it refreshes. */
  async loadDiscover() {
    this.discoverState = 'loading';
    await this.execute<GetOfficeDiscoverRequest>({
      requestFn: () => classroomio.office.discover.$get(),
      logContext: 'loading learning picks',
      onSuccess: (response) => {
        this.discover = response.data;
        this.discoverState = 'idle';
      },
      onError: () => {
        this.discoverState = 'failed';
      }
    });
  }

  /**
   * Loads the Skill Passport. Opening it grants any skill item newly earned, so the overview is reloaded when one
   * arrives to put it in the drawer.
   */
  async loadPassport() {
    this.passportState = 'loading';
    await this.execute<GetOfficePassportRequest>({
      requestFn: () => classroomio.office.passport.$get(),
      logContext: 'loading the skill passport',
      onSuccess: (response) => {
        this.passport = response.data;
        this.passportState = 'idle';
        if (response.data.newItemKeys.length) void this.loadOverview();
      },
      onError: () => {
        this.passportState = 'failed';
      }
    });
  }

  async loadAdminReport() {
    this.adminReportState = 'loading';
    await this.execute<GetOfficeAdminReportRequest>({
      requestFn: () => classroomio.office.admin.report.$get(),
      logContext: 'loading the MP Office report',
      onSuccess: (response) => {
        this.adminReport = response.data;
        this.adminReportState = 'idle';
      },
      onError: () => {
        this.adminReportState = 'failed';
      }
    });
  }

  async retryFailedEvents() {
    this.isRetryingEvents = true;
    await this.execute<RetryOfficeEventsRequest>({
      requestFn: () => classroomio.office.admin.events.retry.$post(),
      logContext: 'retrying MP Office events',
      onSuccess: (response) =>
        snackbar.success(t.get('office.admin.report.retried', { count: response.data.requeued })),
      onError: () => snackbar.error('office.admin.report.retry_failed')
    });
    this.isRetryingEvents = false;
    await this.loadAdminReport();
  }

  async updateSettings(enabled: boolean): Promise<boolean> {
    this.isSavingSettings = true;
    const result = await this.execute<UpdateOfficeSettingsRequest>({
      requestFn: () => classroomio.office.settings.$put({ json: { enabled } }),
      logContext: 'updating MP Office settings',
      onSuccess: (response) => {
        this.settings = response.data;
      },
      onError: () => snackbar.error('office.admin.save_failed')
    });
    this.isSavingSettings = false;

    return Boolean(result);
  }
}

export const officeApi = new OfficeApi();
