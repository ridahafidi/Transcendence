import { getIO } from "@/realtime/socket";
import { userRoom } from "@/realtime/utils/rooms";

import type { Notification } from "@/modules/notifications/types/notification.types";

function emitSafely(userId: string, event: string, payload: unknown): void {
  try {
    getIO().to(userRoom(userId)).emit(event, payload);
  } catch (error) {
    console.error(`Failed to emit ${event} to user ${userId}`, error);
  }
}

export function emitNewNotification(notification: Notification | null): void {
  if (!notification) return;

  emitSafely(notification.userId, "notification:new", notification);
}

export function emitNotificationRead(
  userId: string,
  notificationId: string,
): void {
  emitSafely(userId, "notification:read", {
    id: notificationId,
  });
}

export function emitAllNotificationsRead(
  userId: string,
  updatedCount: number,
): void {
  emitSafely(userId, "notification:read_all", {
    updatedCount,
  });
}

export function emitNotificationDeleted(
  userId: string,
  notificationId: string,
): void {
  emitSafely(userId, "notification:deleted", {
    id: notificationId,
  });
}
