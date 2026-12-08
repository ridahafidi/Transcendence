import { Router } from "express";
import { getMembers } from "@/modules/workspace/controllers/members.controller";

const router = Router({ mergeParams: true });

router.get("/", getMembers);

export default router;
