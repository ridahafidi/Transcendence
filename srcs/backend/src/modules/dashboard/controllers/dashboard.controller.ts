import type { Request, Response } from "express";
import { dashboardQuerySchema } from "@repo/shared";
import { BadRequestError } from "@/errors/http-errors";
import * as dashboardService from "@/modules/dashboard/services/dashboard.service";

export async function getDashboard(req: Request, res: Response) {
  const validation = dashboardQuerySchema.safeParse(req.query);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid dashboard parameters",
      "INVALID_DASHBOARD_PARAMS",
    );
  }

  const result = await dashboardService.getDashboard(req.user!.id, validation.data);

  res.status(200).json({
    data: result,
  });
}
