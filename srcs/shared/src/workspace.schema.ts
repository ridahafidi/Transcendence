import { z } from "zod";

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
    .max(255, "Name must not exceed 255 characters."),

  description: z.string().trim().max(2000, "Name must not exceed 2000 characters.").optional(),
});

export type WorkspaceInput = z.infer<typeof workspaceSchema>;
