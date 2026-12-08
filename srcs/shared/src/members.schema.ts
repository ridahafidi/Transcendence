import { z } from "zod";
import { usernameSchema } from "./username.schema";

export const memberRoleSchema = z.enum([
  "MEMBER",
  "MODERATOR",
]);

export const addMemberSchema = z.object({
  username: usernameSchema,
  role: memberRoleSchema,
}).strict();

export type AddMemberInput = z.infer<
  typeof addMemberSchema
>;