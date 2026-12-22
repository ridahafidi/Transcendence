import { Router } from "express";

import { authenticate } from "@/modules/auth/middlewares/authenticate";

import {
  getConversations,
  getDirectMessages,
  createDirectMessage,
} from "@/modules/direct-chat/controllers/direct-chat.controller";

const router = Router();

router.use(authenticate);

router.get("/", getConversations);

router.get("/direct/:friendId/messages", getDirectMessages);

router.post("/direct/:friendId/messages", createDirectMessage);

export default router;