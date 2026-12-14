import { z } from "zod";

const databaseIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,18}$/, "Invalid database ID")
  .refine((value) => {
    if (value.length < 19) return true;

    return value <= "9223372036854775807";
  }, "Database ID exceeds BIGINT range");

export const directChatParamsSchema = z
  .object({
    friendId: databaseIdSchema,
  })
  .strict();
