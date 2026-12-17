import { Router } from "express";

import { authenticate } from "@/modules/auth/middlewares/authenticate";

import * as notificationController from "@/modules/notifications/controllers/notification.controller";

const router = Router();

router.use(authenticate);

router.get("/", notificationController.getNotifications);

export default router;
