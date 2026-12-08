import { z } from "zod";
import { workspaceIdSchema } from "./workspace.schema";

export const userIdSchema = z.object({
  userId: z.string().regex(/^[1-9]\d*$/),
});

export const memberParamsSchema = workspaceIdSchema.merge(userIdSchema);

export const memberRoleSchema = z.enum(["MODERATOR", "MEMBER"]);

export const addMemberSchema = userIdSchema.strict();

export const updateMemberRoleSchema = z
  .object({
    role: memberRoleSchema,
  })
  .strict();

export type AddMemberInput = z.infer<typeof addMemberSchema>;

export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
