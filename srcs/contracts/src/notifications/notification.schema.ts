import { databaseIdSchema } from "../common/database-id.schema";
import { z } from "zod";

export const notificationIdSchema = databaseIdSchema;

export const notificationPaginationSchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20),

    before: notificationIdSchema.optional(),

    unreadOnly: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
  })
  .strict();

export const notificationParamsSchema = z
  .object({
    notificationId: notificationIdSchema,
  })
  .strict();

export type NotificationPagination = z.infer<
  typeof notificationPaginationSchema
>;
