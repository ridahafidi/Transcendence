import type { Request, Response } from "express";

import { notificationPaginationSchema } from "@repo/contracts";

import { BadRequestError } from "@/errors/http-errors";

import { notificationParamsSchema } from "@repo/contracts";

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
    const result = await notificationService.getUnreadNotificationsCount(
        req.user!.id,
    );

    res.status(200).json({
        data: result,
    });
}

export async function markNotificationAsRead(
    req: Request,
    res: Response,
) {
    const validation =
        notificationParamsSchema.safeParse(req.params);

    if (!validation.success) {
        throw new BadRequestError(
            "Invalid notification ID",
            "INVALID_NOTIFICATION_ID",
        );
    }

    const { notificationId } = validation.data;

    const result =
        await notificationService.markNotificationAsRead(
            notificationId,
            req.user!.id,
        );

    res.status(200).json({
        data: result,
    });
}

export async function markAllNotificationsAsRead(
    req: Request,
    res: Response,
) {
    const result =
        await notificationService.markAllNotificationsAsRead(
            req.user!.id,
        );

    res.status(200).json({
        data: result,
    });
}

export async function deleteNotification(
    req: Request,
    res: Response,
) {
    const validation =
        notificationParamsSchema.safeParse(req.params);

    if (!validation.success) {
        throw new BadRequestError(
            "Invalid notification ID",
            "INVALID_NOTIFICATION_ID",
        );
    }

    const { notificationId } = validation.data;

    await notificationService.deleteNotification(
        notificationId,
        req.user!.id,
    );

    res.status(204).send();
}
