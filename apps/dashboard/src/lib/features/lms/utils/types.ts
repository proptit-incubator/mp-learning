import { classroomio, type InferResponseType, type InferRequestType } from '$lib/utils/services/api';

export type LibraryRequest = typeof classroomio.organization.courses.library.$get;
export type LibrarySuccess = Extract<InferResponseType<LibraryRequest>, { success: true }>;
export type LibraryCourse = LibrarySuccess['data'][number];
export type LibraryPagination = LibrarySuccess['pagination'];
export type LibraryDetailRequest = (typeof classroomio.organization.courses.library)[':courseId']['$get'];
export type LibraryDetailSuccess = Extract<InferResponseType<LibraryDetailRequest>, { success: true }>;
export type LibraryEnrollRequest = (typeof classroomio.course)[':courseId']['enroll']['$post'];
type LibraryRequestQuery = InferRequestType<LibraryRequest>['query'];
export type LibraryQuery = Omit<LibraryRequestQuery, 'limit' | 'page'> & { limit?: number; page?: number };

export type ApplicationFeedbackSuggestionRequest = (typeof classroomio.organization)['application-feedback']['$get'];
export type ApplicationFeedbackSuggestion = Extract<
  InferResponseType<ApplicationFeedbackSuggestionRequest>,
  { success: true }
>['data'];

export type LessonBookmarksRequest = (typeof classroomio.organization)['lesson-bookmarks']['$get'];
export type LessonBookmarkRequest = (typeof classroomio.organization)['lesson-bookmarks'][':lessonId']['$get'];
export type SetLessonBookmarkRequest = (typeof classroomio.organization)['lesson-bookmarks'][':lessonId']['$put'];
export type LessonBookmarksSuccess = Extract<InferResponseType<LessonBookmarksRequest>, { success: true }>;
export type LessonBookmarkItem = LessonBookmarksSuccess['data']['items'][number];

export type QuickReferenceLibraryRequest = (typeof classroomio.organization)['quick-reference']['$get'];
export type QuickReferenceLibrary = Extract<InferResponseType<QuickReferenceLibraryRequest>, { success: true }>['data'];

export type MyLearningPathsRequest = (typeof classroomio)['learning-paths']['mine']['$get'];
export type MyLearningPaths = Extract<InferResponseType<MyLearningPathsRequest>, { success: true }>['data'];
export type AgendaGroup = 'overdue' | 'today' | 'upcoming';
export type AgendaSessionsRequest = (typeof classroomio.organization)['agenda-sessions']['$get'];
export type AgendaSessions = Extract<InferResponseType<AgendaSessionsRequest>, { success: true }>['data'];
export type AgendaSession = AgendaSessions['items'][number];
export type AgendaSessionStatus = NonNullable<AgendaSession['response']> | 'live';
export type AgendaItem = {
  id: string;
  title: string;
  targetTitle?: string;
  date: string;
  href: string;
} & ({ kind: 'path' | 'practice' } | { kind: 'session'; startsAt: string; sessionStatus: AgendaSessionStatus | null });
export type AgendaFeed<T> = { status: 'loading' | 'error' } | { status: 'ready'; rows: T };

export type TrainingRecordRequest = (typeof classroomio.organization)['training-record']['$get'];
export type TrainingRecordData = Extract<InferResponseType<TrainingRecordRequest>, { success: true }>['data'];
export type TrainingRecordRow = TrainingRecordData['items'][number];
export type TrainingRecordCategory = 'all' | 'coursework' | 'certificate';
export type TrainingRecordScope = 'current' | 'history';
export type TrainingRecordFeed = { status: 'loading' | 'error' } | { status: 'ready'; data: TrainingRecordData };
export type TrainingRecordFilters = {
  search: string;
  status: TrainingRecordRow['status'] | 'all';
  year: string;
};
