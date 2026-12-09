import { Router } from "express";

import {
  getTasks,
  createTask,
  updateTask,
} from "@/modules/task/controllers/task.controller";

const router = Router({ mergeParams: true });

router.get("/", getTasks);
router.post("/", createTask);
router.patch("/:taskId", updateTask);
export default router;
