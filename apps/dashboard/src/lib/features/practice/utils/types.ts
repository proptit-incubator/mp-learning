import { classroomio, type InferResponseType } from '$lib/utils/services/api';
import type {
  TPracticeNoticeCode,
  TPracticePendingResultsQuery,
  TPracticeSpeaker
} from '@cio/utils/validation/practice';

export type GetPracticeScenariosRequest = typeof classroomio.practice.scenarios.$get;
export type GetManagedPracticeScenariosRequest = typeof classroomio.practice.scenarios.manage.$get;
export type CreatePracticeScenarioRequest = typeof classroomio.practice.scenarios.$post;
export type UpdatePracticeScenarioRequest = (typeof classroomio.practice.scenarios)[':scenarioId']['$put'];
export type DeletePracticeScenarioRequest = (typeof classroomio.practice.scenarios)[':scenarioId']['$delete'];
export type AddSamplePracticeScenariosRequest = typeof classroomio.practice.scenarios.samples.$post;

export type GetPracticeCapabilitiesRequest = typeof classroomio.practice.calls.capabilities.$get;
export type GetPracticeHistoryRequest = typeof classroomio.practice.calls.$get;
export type GetCoachingFeedbackRequest = (typeof classroomio.practice.calls)['coaching-feedback']['$get'];
export type GetPracticeResultsRequest = typeof classroomio.practice.calls.results.$get;
export type GetPendingPracticeResultsRequest = typeof classroomio.practice.calls.results.pending.$get;
export type StartPracticeCallRequest = typeof classroomio.practice.calls.$post;
export type GetPracticeCallRequest = (typeof classroomio.practice.calls)[':callId']['$get'];
export type RunPracticeAssistantRequest = (typeof classroomio.practice.scenarios)['assistant']['$post'];
export type EndPracticeCallRequest = (typeof classroomio.practice.calls)[':callId']['end']['$post'];
export type RegradePracticeCallRequest = (typeof classroomio.practice.calls)[':callId']['grade']['$post'];
export type ReassignPracticeCallRequest = (typeof classroomio.practice.calls)[':callId']['reassign']['$post'];
export type ReviewPracticeCallRequest = (typeof classroomio.practice.calls)[':callId']['review']['$put'];
export type MarkPracticeFeedbackSeenRequest = (typeof classroomio.practice.calls)[':callId']['feedback-seen']['$put'];
export type GetMyPracticeStatsRequest = typeof classroomio.practice.calls.stats.$get;
export type GetPracticeOrgStatsRequest = typeof classroomio.practice.calls.results.stats.$get;
export type GetPracticeHomeRequest = typeof classroomio.practice.home.$get;
export type GetMyPracticeAssignmentsRequest = typeof classroomio.practice.home.assignments.mine.$get;
export type GetTeamPracticeFollowUpRequest = (typeof classroomio.practice.home.assignments)['follow-up']['$get'];
export type UpdateTeamPracticeAssignmentRequest =
  (typeof classroomio.practice.home.assignments)[':assignmentId']['$patch'];
export type AssignPracticeRequest = typeof classroomio.practice.home.assignments.$post;
export type CancelPracticeAssignmentRequest =
  (typeof classroomio.practice.home.assignments)[':assignmentId']['$delete'];

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type PracticeScenario = SuccessData<GetPracticeScenariosRequest>[number];
export type ManagedPracticeScenario = SuccessData<GetManagedPracticeScenariosRequest>[number];
export type PracticeCapabilities = SuccessData<GetPracticeCapabilitiesRequest>;
export type PracticeCallSummary = SuccessData<GetPracticeHistoryRequest>[number];
export type CoachingFeedback = SuccessData<GetCoachingFeedbackRequest>;
export type PracticeResult = SuccessData<GetPracticeResultsRequest>[number];
export type PendingPracticeResults = SuccessData<GetPendingPracticeResultsRequest>;
export type PracticeResultsMode = 'pending' | 'recent';
export type PracticeResultsFilters = Partial<Omit<TPracticePendingResultsQuery, 'page'>>;
export type PracticeCallDetail = SuccessData<GetPracticeCallRequest>;
export type PracticeCallScenario = PracticeCallDetail['scenario'];
export type ScenarioBrief = Pick<PracticeCallScenario, 'persona' | 'objective' | 'tip'>;
export type ScenarioFormMode = 'manual' | 'assistant' | 'duplicate';
export type PracticeFeedback = NonNullable<PracticeCallDetail['feedback']>;
export type PracticeCallReview = NonNullable<PracticeCallDetail['review']>;
export type PracticeReviewChecklistItem = NonNullable<PracticeCallDetail['reviewChecklist']>['items'][number];
export type MyPracticeStats = SuccessData<GetMyPracticeStatsRequest>;
export type PracticeOrgStats = SuccessData<GetPracticeOrgStatsRequest>;
export type PracticeCriterionAverage = MyPracticeStats['criteria'][number];
export type PracticeDailyCalls = MyPracticeStats['activity'][number];
export type PracticeLearnerStats = PracticeOrgStats['learners'][number];
export type PracticeHome = SuccessData<GetPracticeHomeRequest>;
export type MyPracticeAssignments = SuccessData<GetMyPracticeAssignmentsRequest>;
export type TeamPracticeFollowUp = SuccessData<GetTeamPracticeFollowUpRequest>;
export type PracticeHomeScenario = PracticeHome['scenarios'][number];
export type PracticeHomeAssignment = PracticeHome['assignments'][number];
export type PracticeHomeRecommendation = PracticeHome['recommendations'][number];
export type PracticeHomeSkill = PracticeHome['skills'][number];
export type PracticeCallSkill = PracticeCallDetail['skills'][number];

export type PracticeStatusFilter = 'ALL' | 'TODO' | 'PASSED';

export interface PracticeReviewDraft {
  score: number | null;
  comment: string;
  playbackSeconds?: number | null;
  checklist?: PracticeReviewChecklistItem[];
}

export type PracticeDifficultyFilter = 'ALL' | 'EASY' | 'MEDIUM' | 'HARD';

export type PracticePublicationFilter = 'ALL' | 'PUBLISHED' | 'DRAFT';

export interface ScenarioLibraryFilters {
  search: string;
  publication: PracticePublicationFilter;
  difficulty: PracticeDifficultyFilter;
  skillId: string;
}

export type PracticeCallPhase = 'idle' | 'connecting' | 'live' | 'ending' | 'ended' | 'failed';

export type PracticeCallFailure = 'connection_lost' | 'refused' | 'replaced' | 'start_failed';

export interface PracticeChatMessage {
  id: string;
  speaker: TPracticeSpeaker;
  text: string;
  pending: boolean;
  offsetSeconds?: number;
}

export type PracticeNotice = TPracticeNoticeCode | 'MIC_DENIED';

export interface PracticeAssistantChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  /** Local status note (e.g. "saved"); shown in the chat but never sent to the AI. */
  isNotice?: boolean;
}

export interface PracticeScenarioDraft {
  title: string;
  summary: string;
  topic: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  customerName: string;
  persona: string;
  hiddenContext: string;
  objective: string;
  tip: string;
  openingLine: string;
  evaluationCriteria: string;
  criticalErrors?: string;
  voiceId: string;
  isPublished: boolean;
  /** Skills the AI grades level by level. Absent on AI assistant drafts, which keep the scenario's skills. */
  skillIds?: string[];
}
