import { NotFoundError } from "@/errors/http-errors";
import * as notificationRepository from "@/modules/notifications/repositories/notification.repository";
import type { CreateNotificationInput, Notification } from "@/modules/notifications/types/notification.types";
import type { PoolClient } from "pg";
import {
  emitNotificationRead,
  emitAllNotificationsRead,
  emitNotificationDeleted,
} from "@/realtime/emitters/notification.emitter";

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
    emitNotificationRead(userId, notificationId);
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
    emitAllNotificationsRead(userId, updatedCount);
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
    emitNotificationDeleted(userId, notificationId);
}

export async function createNotification(
    input: CreateNotificationInput,
    client?: PoolClient,
): Promise<Notification | null> {
    if (input.actorId === input.userId) {
        return null;
    }

    const notification =
        await notificationRepository.createNotification(
            {
                userId: input.userId,
                type: input.type,
                entityType: input.entityType,
                entityId: input.entityId,
                message: input.message,
            },
            client,
        );

    return notification;
}