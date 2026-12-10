import * as taskRepository from "@/modules/task/repositories/task.repository";
import * as membersRepository from "@/modules/workspace/repositories/members.repository";
import { ForbiddenError, ConflictError, BadRequestError, NotFoundError } from "@/errors/http-errors";
import type { CreateTaskInput, UpdateTaskInput} from "@repo/shared";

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
  const requesterRole =
    await membersRepository.getMemberRole(
      workspaceId,
      requesterId,
    );

  if (!requesterRole) {
    throw new ForbiddenError(
      "You are not a member of this workspace",
    );
  }

  if (data.assigneeId !== null) {
    const assigneeRole =
      await membersRepository.getMemberRole(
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

  const result = await taskRepository.createTask(
    workspaceId,
    requesterId,
    data,
  );

  if (!result) {
    throw new ConflictError(
      "Workspace membership changed. Please retry",
    );
  }

  return result;
}

export async function updateTask(
  workspaceId: string,
  taskId: string,
  requesterId: string,
  data: UpdateTaskInput,
) {
  const role = await membersRepository.getMemberRole(
    workspaceId,
    requesterId,
  );

  if (!role) {
    throw new ForbiddenError(
      "You are not a member of this workspace",
    );
  }

  const task = await taskRepository.findTask(
    workspaceId,
    taskId,
  );

  if (!task) {
    throw new NotFoundError("Task not found");
  }

  if (
    data.assigneeId !== undefined &&
    data.assigneeId !== null
  ) {
    const assigneeRole =
      await membersRepository.getMemberRole(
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

  const result = await taskRepository.updateTask(
    workspaceId,
    taskId,
    requesterId,
    data,
  );

  if (!result) {
    throw new ConflictError(
      "Task or workspace membership has changed. Refresh and retry",
    );
  }

  return result;
}

export async function deleteTask(
  workspaceId: string,
  taskId: string,
  requesterId: string,
): Promise<void> {
  const role = await membersRepository.getMemberRole(
    workspaceId,
    requesterId,
  );

  if (!role) {
    throw new ForbiddenError(
      "You are not a member of this workspace",
    );
  }

  const task = await taskRepository.findTask(
    workspaceId,
    taskId,
  );

  if (!task) {
    throw new NotFoundError("Task not found");
  }

  const deleted = await taskRepository.deleteTask(
    workspaceId,
    taskId,
    requesterId,
  );

  if (!deleted) {
    throw new ForbiddenError(
      "Cannot delete this task",
    );
  }
}