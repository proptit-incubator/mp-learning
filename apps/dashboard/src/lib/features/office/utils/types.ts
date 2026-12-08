import { classroomio, type InferResponseType } from '$lib/utils/services/api';

export type GetOfficeSettingsRequest = typeof classroomio.office.settings.$get;
export type UpdateOfficeSettingsRequest = typeof classroomio.office.settings.$put;
export type GetOfficeOverviewRequest = typeof classroomio.office.overview.$get;
export type GetOfficeAdminReportRequest = typeof classroomio.office.admin.report.$get;
export type RetryOfficeEventsRequest = typeof classroomio.office.admin.events.retry.$post;
export type GetOfficeTodayRequest = typeof classroomio.office.today.$get;
export type GetOfficeDiscoverRequest = typeof classroomio.office.discover.$get;
export type GetOfficePassportRequest = typeof classroomio.office.passport.$get;
export type GetOfficeReviewRequest = typeof classroomio.office.review.$get;
export type GetOfficeFeedRequest = typeof classroomio.office.feed.$get;
export type BuyOfficeStreakFreezeRequest = typeof classroomio.office.streak.freezes.$post;
export type GiveOfficeKudosRequest = typeof classroomio.office.feed.kudos.$post;
export type TakeBackOfficeKudosRequest = typeof classroomio.office.feed.kudos.remove.$post;
export type MarkOfficeKudosSeenRequest = typeof classroomio.office.feed.seen.$post;
export type UpdateOfficeFeedPreferencesRequest = typeof classroomio.office.feed.preferences.$put;
export type AnswerOfficeReviewRequest = typeof classroomio.office.review.answers.$post;
export type GetOfficeColleaguesRequest = typeof classroomio.office.colleagues.$get;
export type GetOfficeShopRequest = typeof classroomio.office.shop.$get;
export type PurchaseOfficeItemRequest = typeof classroomio.office.shop.purchases.$post;
export type SaveOfficeWorkspaceRequest = typeof classroomio.office.workspace.$put;
export type UpdateOfficePreferencesRequest = typeof classroomio.office.preferences.$put;
export type AcknowledgeOfficeLevelUpRequest = (typeof classroomio.office)['level-up']['acknowledge']['$post'];
export type MarkOfficeInventorySeenRequest = typeof classroomio.office.inventory.seen.$post;

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type OfficeSettings = SuccessData<GetOfficeSettingsRequest>;
export type OfficeAdminReport = SuccessData<GetOfficeAdminReportRequest>;
export type OfficeOverview = SuccessData<GetOfficeOverviewRequest>;
export type OfficeProfile = OfficeOverview['profile'];
export type OfficeInventoryItem = OfficeOverview['inventory'][number];
export type OfficeIndicators = OfficeOverview['indicators'];
export type OfficeToday = SuccessData<GetOfficeTodayRequest>;
export type OfficeDiscover = SuccessData<GetOfficeDiscoverRequest>;
export type OfficePassport = SuccessData<GetOfficePassportRequest>;
export type OfficePassportSkill = OfficePassport['skills'][number];
export type OfficeReview = SuccessData<GetOfficeReviewRequest>;
export type OfficeFeed = SuccessData<GetOfficeFeedRequest>;
export type OfficeFeedItem = OfficeFeed['items'][number];
export type OfficeMission = OfficeToday['missions'][number];
export type OfficeColleague = SuccessData<GetOfficeColleaguesRequest>[number];
/** What the 3D stage needs to draw a placed item, whether it is the person's own or a colleague's. */
export type OfficeStageItem = Pick<OfficeInventoryItem, 'id' | 'assetKey' | 'zone' | 'footprint' | 'variants'>;
export type OfficeShopItem = SuccessData<GetOfficeShopRequest>[number];
export type OfficePurchaseResult = SuccessData<PurchaseOfficeItemRequest>;

export type OfficeLoadState = 'loading' | 'ready' | 'disabled' | 'failed';
export type OfficePanel = 'shop' | 'inventory' | null;
