import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(value);

    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Invalid date");

export const dashboardQuerySchema = z
  .object({
    workspaceId: z
      .string()
      .regex(/^[1-9]\d{0,18}$/)
      .refine(
        (id) => id.length < 19 || id <= "9223372036854775807",
        "Invalid workspace ID",
      )
      .optional(),

    range: z.enum(["7d", "30d", "90d", "custom"]).default("30d"),

    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.range !== "custom") {
      if (data.from !== undefined || data.to !== undefined) {
        ctx.addIssue({
          code: "custom",
          message: "Dates require a custom range",
          path: ["range"],
        });
      }

      return;
    }

    if (!data.from || !data.to) {
      ctx.addIssue({
        code: "custom",
        message: "Custom range requires both from and to dates",
      });

      return;
    }

    if (data.from > data.to) {
      ctx.addIssue({
        code: "custom",
        message: "Start date cannot be after end date",
        path: ["from"],
      });
    }

    const days =
      (Date.parse(data.to) - Date.parse(data.from)) /
        86_400_000 +
      1;

    if (days > 90) {
      ctx.addIssue({
        code: "custom",
        message: "Date range cannot exceed 90 days",
        path: ["to"],
      });
    }

    const today = new Date().toISOString().slice(0, 10);

    if (data.to > today) {
      ctx.addIssue({
        code: "custom",
        message: "End date cannot be in the future",
        path: ["to"],
      });
    }
  });

export type DashboardQuery = z.infer<
  typeof dashboardQuerySchema
>;