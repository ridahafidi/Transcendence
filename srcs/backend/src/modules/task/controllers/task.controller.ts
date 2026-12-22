import type { Request, Response } from "express";
import * as taskService from "@/modules/task/services/task.service";
import { BadRequestError } from "@/errors/http-errors";
import { workspaceIdSchema, createTaskSchema, taskParamsSchema, updateTaskSchema } from "@repo/contracts";

export async function getTasks(req: Request, res: Response) {
  const validation = workspaceIdSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  const { workspaceId } = validation.data;

  const result = await taskService.getTasks(workspaceId, req.user!.id);

  res.status(200).json({ data: result });
}
export async function createTask(req: Request, res: Response) {
  const paramsValidation = workspaceIdSchema.safeParse(req.params);

  const bodyValidation = createTaskSchema.safeParse(req.body);

  if (!paramsValidation.success) {
    throw new BadRequestError("Invalid workspace ID", "INVALID_WORKSPACE_ID");
  }

  if (!bodyValidation.success) {
    throw new BadRequestError("Invalid task data", "INVALID_TASK_DATA");
  }

  const { workspaceId } = paramsValidation.data;

  const result = await taskService.createTask(
    workspaceId,
    req.user!.id,
    bodyValidation.data,
  );

  res.status(201).json({ data: result });
}
export async function updateTask(
  req: Request,
  res: Response,
) {

  const paramsValidation =
    taskParamsSchema.safeParse(req.params);

  const bodyValidation =
    updateTaskSchema.safeParse(req.body);

  if (!paramsValidation.success) {
    throw new BadRequestError(
      "Invalid task parameters",
      "INVALID_TASK_PARAMS",
    );
  }

  if (!bodyValidation.success) {
    throw new BadRequestError(
      "Invalid task data",
      "INVALID_TASK_DATA",
    );
  }

  const { workspaceId, taskId } = paramsValidation.data;

  const result = await taskService.updateTask(
    workspaceId,
    taskId,
    req.user!.id,
    bodyValidation.data,
  );

  res.status(200).json({ data: result });
}

export async function deleteTask(
  req: Request,
  res: Response,
) {

  const validation =
    taskParamsSchema.safeParse(req.params);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid task parameters",
      "INVALID_TASK_PARAMS",
    );
  }

  const { workspaceId, taskId } = validation.data;

  await taskService.deleteTask(
    workspaceId,
    taskId,
    req.user!.id,
  );

  res.status(204).send();
}