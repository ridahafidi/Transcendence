import { Router } from "express";

import {
  getWorkspaceMessages,
  createWorkspaceMessage,
} from "../controllers/workspace-chat.controller";

const router = Router({ mergeParams: true });

router.get("/", getWorkspaceMessages);
router.post("/", createWorkspaceMessage);

export default router;
