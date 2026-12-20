import {workspaceIdSchema} from "../workspaces/workspace.schema"
import { z } from "zod";

export const taskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "DONE"]);

export const taskPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200),

    description: z.string().trim().max(5000).nullable().default(null),

    status: taskStatusSchema.default("TODO"),

    priority: taskPrioritySchema.default("MEDIUM"),

    assigneeId: z
      .string()
      .regex(/^[1-9]\d*$/)
      .nullable()
      .default(null),

    dueDate: z.iso.datetime({ offset: true }).nullable().default(null),
  })
  .strict();

export const taskParamsSchema = workspaceIdSchema.extend({
  taskId: z.string().regex(/^[1-9]\d*$/),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),

  description: z.string().trim().max(5000)
    .nullable().optional(),

  status: taskStatusSchema.optional(),

  priority: taskPrioritySchema.optional(),

  assigneeId: z.string()
    .regex(/^[1-9]\d*$/)
    .nullable().optional(),

  dueDate: z.iso.datetime({ offset: true })
    .nullable().optional(),

  version: z.number().int().min(1).max(2147483647),
})
.strict()
.refine(
  (data) => Object.keys(data).some(key => key !== "version"),
  {
    message: "At least one task field must be provided",
  },
);

export type UpdateTaskInput = z.infer<
  typeof updateTaskSchema
>;


export type CreateTaskInput = z.infer<typeof createTaskSchema>;
