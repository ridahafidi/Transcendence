import { Router } from "express";
import { authenticate } from "@/modules/auth/middlewares/authenticate";
import {
  getWorkspaces,
  createWorkspace,
  deleteWorkspace,
  updateWorkspace,
} from "@/modules/workspace/workspace.controller";

const router = Router();

router.get("/", authenticate, getWorkspaces);
router.post("/", authenticate, createWorkspace);
router.delete("/:workspaceId", authenticate, deleteWorkspace);
router.patch("/:workspaceId", authenticate, updateWorkspace);

export default router;
