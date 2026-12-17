import { NotFoundError } from "@/errors/http-errors";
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

export async function getUnreadNotificationsCount(userId: string) {
  const unreadCount = await notificationRepository.getUnreadNotificationsCount(userId);

  return {
    unreadCount,
  };
}
export async function markNotificationAsRead(
    notificationId: string,
    userId: string,
) {
    const updated =
        await notificationRepository.markNotificationAsRead(
            notificationId,
            userId,
        );

    if (!updated) {
        throw new NotFoundError(
            "Notification not found",
            "NOTIFICATION_NOT_FOUND",
        );
    }

    return {
        id: notificationId,
        isRead: true,
    };
}

export async function markAllNotificationsAsRead(
    userId: string,
) {
    const updatedCount =
        await notificationRepository.markAllNotificationsAsRead(
            userId,
        );

    return {
        updatedCount,
    };
}

export async function deleteNotification(
    notificationId: string,
    userId: string,
): Promise<void> {
    const deleted =
        await notificationRepository.deleteNotification(
            notificationId,
            userId,
        );

    if (!deleted) {
        throw new NotFoundError(
            "Notification not found",
            "NOTIFICATION_NOT_FOUND",
        );
    }
}