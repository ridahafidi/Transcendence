import { Router } from "express";

import { authenticate } from "@/modules/auth/middlewares/authenticate";

import {
  getConversations,
  getDirectMessages,
} from "@/modules/direct-chat/controllers/direct-chat.controller";

const router = Router();

router.use(authenticate);

router.get("/", getConversations);

router.get("/direct/:friendId/messages", getDirectMessages);

export default router;