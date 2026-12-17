import { Router } from "express";
import { authenticate } from "@/modules/auth/middlewares/authenticate";
import { getNotifications } from "@/modules/notification/controllers/notification.controller";

const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get("/", getNotifications);


export default notificationRouter;
