import { z } from "zod";

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1, "Page must be at least 1.").default(1),

  limit: z.coerce
    .number()
    .int()
    .min(1, "Limit must be at least 1.")
    .max(50, "Limit cannot exceed 50.")
    .default(8),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
