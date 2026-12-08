import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';

import type {
  GetNotificationsRequest,
  GetUnreadNotificationsRequest,
  MarkNotificationsReadRequest,
  NotificationItem
} from '../utils/types';

const PAGE_SIZE = 20;

class NotificationApi extends BaseApiWithErrors {
  items = $state<NotificationItem[]>([]);
  unread = $state(0);
  hasMore = $state(false);
  isLoadingList = $state(false);
  isLoadingMore = $state(false);
  listFailed = $state(false);

  /** Forgets the previous organization's notifications and counts the current one's. */
  switchOrganization() {
    this.items = [];
    this.hasMore = false;
    this.unread = 0;
    void this.refreshUnread();
  }

  async refreshUnread() {
    const response = await this.execute<GetUnreadNotificationsRequest>({
      requestFn: () => classroomio.notification['unread-count'].$get(),
      logContext: 'counting unread notifications'
    });
    if (response) this.unread = response.data.unread;
  }

  async loadFirstPage() {
    this.isLoadingList = true;
    this.listFailed = false;
    const response = await this.execute<GetNotificationsRequest>({
      requestFn: () => classroomio.notification.$get({ query: { limit: String(PAGE_SIZE) } }),
      logContext: 'loading notifications'
    });
    if (response) {
      this.items = response.data.items;
      this.unread = response.data.unread;
      this.hasMore = response.data.hasMore;
    } else {
      this.listFailed = true;
    }
    this.isLoadingList = false;
  }

  async loadMore() {
    const oldest = this.items.at(-1);
    if (!oldest || this.isLoadingMore) return;

    this.isLoadingMore = true;
    const response = await this.execute<GetNotificationsRequest>({
      requestFn: () => classroomio.notification.$get({ query: { limit: String(PAGE_SIZE), before: oldest.createdAt } }),
      logContext: 'loading more notifications'
    });
    if (response) {
      const known = new Set(this.items.map((item) => item.id));
      this.items = [...this.items, ...response.data.items.filter((item) => !known.has(item.id))];
      this.hasMore = response.data.hasMore;
    }
    this.isLoadingMore = false;
  }

  /** Marks the given notifications read, or all of them when `ids` is omitted; the list updates before the server answers. */
  async markRead(ids?: string[]) {
    const readAt = new Date().toISOString();
    const targets = ids ? new Set(ids) : null;
    this.items = this.items.map((item) =>
      !item.readAt && (!targets || targets.has(item.id)) ? { ...item, readAt } : item
    );
    const response = await this.execute<MarkNotificationsReadRequest>({
      requestFn: () => classroomio.notification.read.$post({ json: ids ? { ids } : {} }),
      logContext: 'marking notifications read'
    });
    if (response) this.unread = response.data.unread;
  }
}

export const notificationApi = new NotificationApi();
