import { Router } from "express";
import { authenticate } from "@/modules/auth/middlewares/authenticate";
import {
  getWorkspaces,
  createWorkspace,
} from "@/modules/workspace/workspace.controller";

const router = Router();

router.get("/", authenticate, getWorkspaces);
router.post("/", authenticate, createWorkspace);

export default router;