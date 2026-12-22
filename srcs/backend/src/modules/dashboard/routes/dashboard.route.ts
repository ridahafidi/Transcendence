import { Router } from "express";
import { authenticate } from "@/modules/auth/middlewares/authenticate";
import * as dashboardController from "@/modules/dashboard/controllers/dashboard.controller";

const router = Router();

router.use(authenticate);
router.get("/", dashboardController.getDashboard);
router.get("/export", dashboardController.exportDashboard);

export default router;
