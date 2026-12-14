import { Router } from "express";

import { authenticate } from
  "@/modules/auth/middlewares/authenticate";

import {
  getConversations,
} from "@/modules/direct-chat/controllers/direct-chat.controller";

const router = Router();

router.use(authenticate);

router.get("/", getConversations);

export default router;