import { Router } from "express";

import { getTasks } from "@/modules/task/controllers/task.controller";

const router = Router({ mergeParams: true });

router.get("/", getTasks);

export default router;
