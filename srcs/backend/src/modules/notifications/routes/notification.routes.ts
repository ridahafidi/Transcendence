import { Router } from "express";

import { authenticate } from "@/modules/auth/middlewares/authenticate";

import * as notficationController  from "@/modules/notifications/controllers/notification.controller";

const router = Router();

router.use(authenticate);

router.get("/", notficationController.getNotifications);
router.get("/unread-count", notficationController.getUnreadNotificationsCount);
router.patch("/:notificationId/read", notficationController.markNotificationAsRead);
router.patch("/read-all", notficationController.markAllNotificationsAsRead);
router.delete("/:notificationId", notficationController.deleteNotification);

export default router;
