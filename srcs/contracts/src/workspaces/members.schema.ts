import { z } from "zod";
import { usernameSchema } from "../identity/username.schema";
import { workspaceIdSchema } from "./workspace.schema";

export const memberRoleSchema = z.enum([
  "MEMBER",
  "MODERATOR",
]);

export const addMemberSchema = z.object({
  username: usernameSchema,
  role: memberRoleSchema,
}).strict();


export const updateMemberRoleSchema = z.object({
  role: memberRoleSchema,
}).strict();

export const memberParamsSchema = workspaceIdSchema.extend({
  userId: z.string().regex(/^[1-9]\d*$/),
});

export type UpdateMemberRoleInput = z.infer<
  typeof updateMemberRoleSchema
>;

export type AddMemberInput = z.infer<
  typeof addMemberSchema
>;
