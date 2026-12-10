import { z } from "zod";

const databaseIdSchema = z.string().regex(/^[1-9]\d*$/, "Invalid database ID");

export const workspaceChatParamsSchema = z.object({
  workspaceId: databaseIdSchema,
});

export const messagePaginationSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(30),

    before: databaseIdSchema.optional(),
  })
  .strict();

export const createMessageSchema = z
  .object({
    content: z.string().trim().min(1, "Message cannot be empty"),
  })
  .strict();

export type MessagePagination = z.infer<typeof messagePaginationSchema>;

export type CreateMessageInput = z.infer<typeof createMessageSchema>;
