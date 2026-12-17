import { Router } from "express";

import { authenticate } from "@/modules/auth/middlewares/authenticate";

import { getNotifications, getUnreadNotificationsCount } from "@/modules/notifications/controllers/notification.controller";

const router = Router();

router.use(authenticate);

router.get("/", getNotifications);
router.get("/unread-count", getUnreadNotificationsCount);
export default router;
