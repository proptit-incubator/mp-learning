import {
  countUnreadNotifications,
  insertNotifications,
  listNotifications,
  markNotificationsRead
} from '@cio/db/queries/notifications';
import type { TNewNotification } from '@cio/db/types';
import type { TNotificationListQuery } from '@cio/utils/validation/notifications';

export type NotificationInput = Omit<TNewNotification, 'id' | 'readAt' | 'createdAt' | 'profileId'> & {
  profileId: string | null | undefined;
};

/**
 * Writes notifications for everyone with a profile, skipping the actor. Never throws: a notification is a side effect
 * and must not fail the action that caused it.
 */
export async function notify(inputs: NotificationInput[]): Promise<void> {
  const rows = inputs.flatMap((input) =>
    input.profileId && input.profileId !== input.actorProfileId ? [{ ...input, profileId: input.profileId }] : []
  );
  try {
    await insertNotifications(rows);
  } catch (error) {
    console.error('notify: failed to write notifications', error);
  }
}

export async function listMyNotifications(organizationId: string, profileId: string, query: TNotificationListQuery) {
  const [items, unread] = await Promise.all([
    listNotifications(organizationId, profileId, { beforeIso: query.before, limit: query.limit }),
    countUnreadNotifications(organizationId, profileId)
  ]);

  return { items, unread, hasMore: items.length === query.limit };
}

export async function getMyUnreadCount(organizationId: string, profileId: string) {
  const unread = await countUnreadNotifications(organizationId, profileId);

  return { unread };
}

export async function readMyNotifications(organizationId: string, profileId: string, ids?: string[]) {
  const marked = await markNotificationsRead(organizationId, profileId, ids);
  const unread = await countUnreadNotifications(organizationId, profileId);

  return { marked, unread };
}
