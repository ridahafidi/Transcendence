import type { PoolClient } from "pg";

import type {
  Notification,
} from "@/modules/notifications/types/notification.types";

import {
  createNotification,
} from "@/modules/notifications/services/notification.service";

interface TaskAssignmentChange {
  taskId: string;
  taskTitle: string;
  actorId: string;
  previousAssigneeId: string | null;
  newAssigneeId: string | null;
}

export async function createTaskAssignmentNotifications(
  change: TaskAssignmentChange,
  client: PoolClient,
): Promise<Notification[]> {
  const notifications: Notification[] = [];

  const {
    taskId,
    taskTitle,
    actorId,
    previousAssigneeId,
    newAssigneeId,
  } = change;

  if (previousAssigneeId === newAssigneeId) {
    return notifications;
  }

  if (previousAssigneeId !== null) {
    const notification = await createNotification(
      {
        userId: previousAssigneeId,
        actorId,
        type: "TASK_UNASSIGNED",
        entityType: "TASK",
        entityId: taskId,
        message:
          `You were unassigned from the task "${taskTitle}".`,
      },
      client,
    );

    if (notification) {
      notifications.push(notification);
    }
  }

  if (newAssigneeId !== null) {
    const notification = await createNotification(
      {
        userId: newAssigneeId,
        actorId,
        type: "TASK_ASSIGNED",
        entityType: "TASK",
        entityId: taskId,
        message:
          `You were assigned the task "${taskTitle}".`,
      },
      client,
    );

    if (notification) {
      notifications.push(notification);
    }
  }

  return notifications;
}