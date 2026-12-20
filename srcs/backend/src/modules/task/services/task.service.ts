import * as taskRepository from "@/modules/task/repositories/task.repository";
import * as membersRepository from "@/modules/workspace/repositories/members.repository";
import {
  ForbiddenError,
  ConflictError,
  BadRequestError,
  NotFoundError,
} from "@/errors/http-errors";
import type { CreateTaskInput, UpdateTaskInput } from "@repo/shared";
import { pool } from "@/config/database";
import { createTaskAssignmentNotifications } from "@/modules/notifications/utils/notification.utils";
import type { Notification } from "@/modules/notifications/types/notification.types";
import { emitNewNotification } from "@/realtime/emitters/notification.emitter";
import { invalidateWorkspaceDashboard } from "@/realtime/emitters/dashboard.emitter";

export async function getTasks(workspaceId: string, requesterId: string) {
  const role = await membersRepository.getMemberRole(workspaceId, requesterId);

  if (!role) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  return await taskRepository.getTasks(workspaceId, requesterId);
}
export async function createTask(
  workspaceId: string,
  requesterId: string,
  data: CreateTaskInput,
) {
  const requesterRole = await membersRepository.getMemberRole(
    workspaceId,
    requesterId,
  );

  if (!requesterRole) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  if (data.assigneeId !== null) {
    const assigneeRole = await membersRepository.getMemberRole(
      workspaceId,
      data.assigneeId,
    );

    if (!assigneeRole) {
      throw new BadRequestError(
        "Assignee must be a workspace member",
        "INVALID_ASSIGNEE",
      );
    }
  }

  let result;
  const client = await pool.connect();
  let notifications: Notification[] = [];

  try {
    await client.query("BEGIN");
    result = await taskRepository.createTask(
      workspaceId,
      requesterId,
      data,
      client,
    );

    if (!result) {
      throw new ConflictError("Workspace membership changed. Please retry");
    }
    notifications = await createTaskAssignmentNotifications(
      {
        taskId: result.id,
        taskTitle: result.title,
        actorId: requesterId,
        previousAssigneeId: null,
        newAssigneeId: result.assignee?.id ?? null,
      },
      client,
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  for (const notification of notifications) emitNewNotification(notification);
  await invalidateWorkspaceDashboard(workspaceId);
  return result;
}

export async function updateTask(
  workspaceId: string,
  taskId: string,
  requesterId: string,
  data: UpdateTaskInput,
) {
  const role = await membersRepository.getMemberRole(workspaceId, requesterId);

  if (!role) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  if (!(await taskRepository.findTask(workspaceId, taskId))) {
    throw new NotFoundError("Task not found");
  }

  if (data.assigneeId !== undefined && data.assigneeId !== null) {
    const assigneeRole = await membersRepository.getMemberRole(
      workspaceId,
      data.assigneeId,
    );

    if (!assigneeRole) {
      throw new BadRequestError(
        "Assignee must be a workspace member",
        "INVALID_ASSIGNEE",
      );
    }
  }
  let result;
  let notifications: Notification[] = [];
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const row = await taskRepository.updateTask(
      workspaceId,
      taskId,
      requesterId,
      data,
      client,
    );

    if (!row) {
      throw new ConflictError(
        "Task or workspace membership has changed. Refresh and retry",
      );
    }
    const { previousAssigneeId, ...task } = row;
    result = task;

    notifications = await createTaskAssignmentNotifications(
      {
        taskId: task.id,
        taskTitle: task.title,
        actorId: requesterId,
        previousAssigneeId: previousAssigneeId ?? null,
        newAssigneeId: task.assignee?.id ?? null,
      },
      client,
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  for (const notification of notifications) emitNewNotification(notification);
  await invalidateWorkspaceDashboard(workspaceId);
  return result;
}

export async function deleteTask(
  workspaceId: string,
  taskId: string,
  requesterId: string,
): Promise<void> {
  const role = await membersRepository.getMemberRole(workspaceId, requesterId);

  if (!role) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  const task = await taskRepository.findTask(workspaceId, taskId);

  if (!task) {
    throw new NotFoundError("Task not found");
  }

  const deleted = await taskRepository.deleteTask(
    workspaceId,
    taskId,
    requesterId,
  );

  if (!deleted) {
    throw new ForbiddenError("Cannot delete this task");
  }
  await invalidateWorkspaceDashboard(workspaceId);
}

export async function getTaskById(
  taskId: string,
  requesterId: string,
) {
  // First, resolve the task's workspace.
  const workspaceId = await taskRepository.getTaskWorkspaceId(taskId);

  if (!workspaceId) {
    throw new NotFoundError("Task not found");
  }

  // Then verify the requester belongs to that workspace.
  const role = await membersRepository.getMemberRole(
    workspaceId,
    requesterId,
  );

  if (!role) {
    throw new ForbiddenError(
      "You are not a member of this workspace",
    );
  }

  const task = await taskRepository.getTask(workspaceId, taskId);

  if (!task) {
    throw new NotFoundError("Task not found");
  }

  return task;
}

export async function updateTaskById(
  taskId: string,
  requesterId: string,
  data: UpdateTaskInput,
) {
  const workspaceId = await taskRepository.getTaskWorkspaceId(taskId);

  if (!workspaceId) {
    throw new NotFoundError("Task not found");
  }

  return updateTask(workspaceId, taskId, requesterId, data);
}

export async function deleteTaskById(
  taskId: string,
  requesterId: string,
): Promise<void> {
  const workspaceId = await taskRepository.getTaskWorkspaceId(taskId);

  if (!workspaceId) {
    throw new NotFoundError("Task not found");
  }

  return deleteTask(workspaceId, taskId, requesterId);
}
