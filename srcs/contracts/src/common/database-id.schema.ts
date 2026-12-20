import { z } from "zod";

export const databaseIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,18}$/, "Invalid database ID")
  .refine((value) => {
    if (value.length < 19) return true;

    return value <= "9223372036854775807";
  }, "Database ID exceeds BIGINT range");
