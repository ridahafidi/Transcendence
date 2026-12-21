import { databaseIdSchema } from "../common/database-id.schema";
import { z } from "zod";

export const directChatParamsSchema = z
  .object({
    friendId: databaseIdSchema,
  })
  .strict();
export const createDirectMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(4000, "Message cannot exceed 4000 characters"),
}).strict();
