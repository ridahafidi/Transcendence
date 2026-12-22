import { Router } from "express";

import {
  getTasks,
  createTask,
  updateTask,
  deleteTask
} from "@/modules/task/controllers/task.controller";

const router = Router({ mergeParams: true });

router.get("/", getTasks);
router.post("/", createTask);
router.patch("/:taskId", updateTask);
router.delete("/:taskId", deleteTask);

export default router;
