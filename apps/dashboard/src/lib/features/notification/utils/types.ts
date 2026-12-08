import { classroomio, type InferResponseType } from '$lib/utils/services/api';

export type GetNotificationsRequest = typeof classroomio.notification.$get;
export type GetUnreadNotificationsRequest = (typeof classroomio.notification)['unread-count']['$get'];
export type MarkNotificationsReadRequest = typeof classroomio.notification.read.$post;

type SuccessData<TRequest> = Extract<InferResponseType<TRequest>, { success: true }>['data'];

export type NotificationPage = SuccessData<GetNotificationsRequest>;
export type NotificationItem = NotificationPage['items'][number];

export interface NotificationMessage {
  key: string;
  params: Record<string, string | number>;
}
