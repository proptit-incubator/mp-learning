import { classroomio, type InferResponseType, type InferRequestType } from '$lib/utils/services/api';

type CollectionEndpoint = (typeof classroomio.organization)['training-collections'];
export type ListCollectionsRequest = CollectionEndpoint['$get'];
export type SetCollectionSavedRequest = CollectionEndpoint[':collectionId']['saved']['$put'];
export type ListAuthorCollectionsRequest = CollectionEndpoint['author']['$get'];
export type SearchCollectionCoursesRequest = CollectionEndpoint['courses']['$get'];
export type CreateCollectionRequest = CollectionEndpoint['author']['$post'];
export type UpdateCollectionRequest = CollectionEndpoint['author'][':collectionId']['$put'];

export type LearnerCollection = Extract<InferResponseType<ListCollectionsRequest>, { success: true }>['data'][number];
export type AuthorCollection = Extract<InferResponseType<ListAuthorCollectionsRequest>, { success: true }>['data'][number];
export type CollectionCourse = AuthorCollection['courses'][number];
export type CollectionPicker = Extract<InferResponseType<SearchCollectionCoursesRequest>, { success: true }>['data'];
export type CollectionAction = InferRequestType<UpdateCollectionRequest>['json']['action'];
