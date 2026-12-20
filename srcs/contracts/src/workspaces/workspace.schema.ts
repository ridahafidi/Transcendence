import { z } from "zod";
import { paginationSchema } from "../common/pagination.schema";

export const workspaceSchema = z.object({
  name: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? "Name is required."
          : "Name must be a string.",
    })
    .trim()
    .min(2, "Name must contain at least 2 characters.")
    .max(150, "Name must not exceed 155 characters."),

  description: z
    .string()
    .trim()
    .max(2000, "Name must not exceed 2000 characters.")
    .optional(),
});

export const workspaceIdSchema = z.object({
  workspaceId: z.string().regex(/^[1-9]\d*$/),
});

export const updateWorkspaceSchema = workspaceSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });
export const workspaceQuerySchema = paginationSchema.extend({
  filter: z.enum(["all", "with_tasks", "without_tasks"]).default("all"),

  sort: z.enum(["name", "tasks", "recent"]).default("recent"),
});

export type WorkspaceQuery = z.infer<typeof workspaceQuerySchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
