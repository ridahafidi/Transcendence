import type { Request, Response } from "express";
import { dashboardQuerySchema } from "@repo/shared";
import { BadRequestError, UnauthorizedError } from "@/errors/http-errors";
import * as dashboardService from "@/modules/dashboard/services/dashboard.service";
import { dashboardToCsv } from
  "@/modules/dashboard/utils/dashboard-csv";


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

export async function exportDashboard(
  req: Request,
  res: Response,
) {

  const validation = dashboardQuerySchema.safeParse(
    req.query,
  );

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid dashboard parameters",
      "INVALID_DASHBOARD_PARAMS",
    );
  }

  const dashboard = await dashboardService.getDashboard(
    req.user!.id,
    validation.data,
  );

  const csv = dashboardToCsv(
    dashboard,
    validation.data.workspaceId,
  );

  const { from, to } = dashboard.dateRange;

  res.setHeader(
    "Content-Type",
    "text/csv; charset=utf-8",
  );

  res.setHeader(
    "Content-Disposition",
    `attachment; filename="nexa-dashboard-${from}-${to}.csv"`,
  );

  res.setHeader("Cache-Control", "no-store");

  res.status(200).send(csv);
}