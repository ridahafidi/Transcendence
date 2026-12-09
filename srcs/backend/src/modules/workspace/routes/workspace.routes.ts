import { Router } from "express";
import { authenticate } from "@/modules/auth/middlewares/authenticate";
import {
  getWorkspaces,
  createWorkspace,
  deleteWorkspace,
  updateWorkspace,
  getWorkspaceInfo,
} from "@/modules/workspace/controllers/workspace.controller";
import membersRoutes from "@/modules/workspace/routes/members.routes";

const router = Router();

router.use(authenticate);

router.get("/", getWorkspaces);
router.post("/", createWorkspace);
router.get("/:workspaceId", getWorkspaceInfo);
router.delete("/:workspaceId", deleteWorkspace);
router.patch("/:workspaceId", updateWorkspace);

router.use("/:workspaceId/members", membersRoutes);
export default router;
