import { classroomio, type InferRequestType, type InferResponseType } from '$lib/utils/services/api';

export type LiveTrainingRequest = (typeof classroomio.organization)['live-training']['$get'];
export type LiveTrainingSuccess = Extract<InferResponseType<LiveTrainingRequest>, { success: true }>;
export type LiveTrainingSession = LiveTrainingSuccess['data'][number];
export type LiveTrainingMode = NonNullable<NonNullable<InferRequestType<LiveTrainingRequest>['query']>['mode']>;

export type LiveTrainingRosterRequest = (typeof classroomio.organization)['live-training']['roster']['$get'];
export type LiveTrainingRosterQuery = NonNullable<InferRequestType<LiveTrainingRosterRequest>['query']>;
export type LiveTrainingRosterSuccess = Extract<InferResponseType<LiveTrainingRosterRequest>, { success: true }>;
export type LiveTrainingRoster = LiveTrainingRosterSuccess['data'];
export type LiveTrainingRosterStatus = LiveTrainingRoster['rows'][number]['status'];
