import { Router } from "express";
import { getMembers, addMember } from "@/modules/workspace/controllers/members.controller";

const router = Router({ mergeParams: true });

router.get("/", getMembers);
router.post("/", addMember);

export default router;
