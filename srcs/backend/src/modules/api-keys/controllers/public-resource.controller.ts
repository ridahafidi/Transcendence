
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  paginationSchema,
  createTaskSchema,
} from "@repo/shared";

import * as workspaceService from "@/modules/workspace/services/workspace.service";
import * as taskService from "@/modules/task/services/task.service";
import {
  updateTaskSchema,
} from "@repo/shared";



const publicTaskParamsSchema = z.object({
  taskId: z.string().regex(/^[1-9]\d*$/),
});

const workspaceIdSchema = z.string().regex(/^[1-9]\d*$/);

const publicTaskListQuerySchema = z.object({
  workspaceId: workspaceIdSchema,
});

const publicCreateTaskSchema = z.object({
  workspaceId: workspaceIdSchema,
  ...createTaskSchema.shape,
}).strict();

function getApiKeyUserId(req: Request): string {
  const userId = req.apiKey?.user_id;

  if (!userId) {
    throw new Error("API key authentication required.");
  }

  return userId;
}

export async function getPublicWorkspaces(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getApiKeyUserId(req);
    const validation = paginationSchema.safeParse(req.query);

    if (!validation.success) {
      res.status(400).json({ message: "Invalid pagination parameters." });
      return;
    }

    const { page, limit } = validation.data;

    const result = await workspaceService.getWorkspacesByUserId(
      userId,
      page,
      limit,
    );

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function getPublicTasks(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getApiKeyUserId(req);
    const validation = publicTaskListQuerySchema.safeParse(req.query);

    if (!validation.success) {
      res.status(400).json({
        message: "A valid workspaceId query parameter is required.",
      });
      return;
    }

    const result = await taskService.getTasks(
      validation.data.workspaceId,
      userId,
    );

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function createPublicTask(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getApiKeyUserId(req);
    const validation = publicCreateTaskSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({ message: "Invalid task data." });
      return;
    }

    const { workspaceId, ...taskData } = validation.data;

    const result = await taskService.createTask(
      workspaceId,
      userId,
      taskData,
    );

    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function getPublicTask(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getApiKeyUserId(req);
    const params = publicTaskParamsSchema.safeParse(req.params);

    if (!params.success) {
      res.status(400).json({ message: "Invalid task ID." });
      return;
    }

    const result = await taskService.getTaskById(
      params.data.taskId,
      userId,
    );

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function updatePublicTask(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getApiKeyUserId(req);
    const params = publicTaskParamsSchema.safeParse(req.params);
    const body = updateTaskSchema.safeParse(req.body);

    if (!params.success) {
      res.status(400).json({ message: "Invalid task ID." });
      return;
    }

    if (!body.success) {
      res.status(400).json({ message: "Invalid task data." });
      return;
    }

    const result = await taskService.updateTaskById(
      params.data.taskId,
      userId,
      body.data,
    );

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function deletePublicTask(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getApiKeyUserId(req);
    const params = publicTaskParamsSchema.safeParse(req.params);

    if (!params.success) {
      res.status(400).json({ message: "Invalid task ID." });
      return;
    }

    await taskService.deleteTaskById(
      params.data.taskId,
      userId,
    );

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}