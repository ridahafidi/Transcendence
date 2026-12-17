import * as notificationRepository from "@/modules/notifications/repositories/notification.repository";

export async function getNotifications(
  userId: string,
  limit: number,
  before?: string,
  unreadOnly: boolean = false,
) {
  const rows = await notificationRepository.getNotificationsByUserId(
    userId,
    limit,
    before,
    unreadOnly,
  );

  const hasMore = rows.length > limit;

  const notifications = rows.slice(0, limit);

  const nextCursor = hasMore
    ? notifications[notifications.length - 1].id
    : null;

  return {
    notifications,
    pagination: {
      hasMore,
      nextCursor,
    },
  };
}

export async function getUnreadCount(userId: string) {
  const unreadCount = await notificationRepository.getUnreadCount(userId);

  return {
    unreadCount,
  };
}
