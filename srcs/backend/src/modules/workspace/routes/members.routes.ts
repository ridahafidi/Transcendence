import { Router } from "express";
import {
  getMembers,
  addMember,
  updateMemberRole,
  transferOwnership,
  removeMember,
} from "@/modules/workspace/controllers/members.controller";

const router = Router({ mergeParams: true });

router.get("/", getMembers);
router.post("/", addMember);
router.post("/:userId/transfer-ownership", transferOwnership);
router.patch("/:userId", updateMemberRole);
router.delete("/:userId", removeMember);

export default router;
