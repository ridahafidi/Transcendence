import { Router } from "express";
import {getWorkspaces,createWorkspace} from "@/modules/workspace/workspace.controller";

const router = Router();


router.get('/', getWorkspaces);
router.post('/', createWorkspace);

export default router;