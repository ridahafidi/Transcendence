import type { Request, Response } from "express";

import { notificationPaginationSchema } from "@repo/shared";

import { BadRequestError } from "@/errors/http-errors";

import * as notificationService from "@/modules/notifications/services/notification.service";

export async function getNotifications(req: Request, res: Response) {
  const validation = notificationPaginationSchema.safeParse(req.query);

  if (!validation.success) {
    throw new BadRequestError(
      "Invalid notification pagination parameters",
      "INVALID_PAGINATION",
    );
  }

  const { limit, before, unreadOnly } = validation.data;

  const result = await notificationService.getNotifications(
    req.user!.id,
    limit,
    before,
    unreadOnly,
  );

  res.status(200).json({
    data: result,
  });
}

export async function getUnreadNotificationsCount(req: Request, res: Response) {
  const count = await notificationService.getUnreadNotificationsCount(
    req.user!.id,
  );

  res.status(200).json({
    data: {
      unreadCount: count,
    },
  });
}
