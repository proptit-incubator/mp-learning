import { classroomio, type InferRequestType, type InferResponseType } from '$lib/utils/services/api';

export type SendCoachTurn = typeof classroomio.coach.turn.$post;
export type CoachTurnInput = InferRequestType<SendCoachTurn>['json'];
export type CoachReply = Extract<InferResponseType<SendCoachTurn>, { success: true }>['data'];
export type GetCoachStudio = typeof classroomio.coach.studio.$get;
export type SaveCoachStudio = typeof classroomio.coach.studio.$put;
export type CoachStudioState = Extract<InferResponseType<GetCoachStudio>, { success: true }>['data'];
export type CoachStudioInput = InferRequestType<SaveCoachStudio>['json'];
export type SearchCoachCourses = (typeof classroomio)['learning-paths']['courses']['$get'];
export type CoachCourseOption = Extract<InferResponseType<SearchCoachCourses>, { success: true }>['data'][number];
export type CoachMessage =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; text: string; reply: CoachReply };
