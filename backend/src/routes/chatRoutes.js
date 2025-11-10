import express from 'express';
import chatController from '../controllers/chatController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import rateLimiter from '../middleware/rateLimiter.js';

const router = express.Router();

router.get('/chat/conversations', authenticate, (req, res, next) => {
  chatController.listConversations(req, res, next);
});

router.post('/chat/conversations', authenticate, (req, res, next) => {
  chatController.createConversation(req, res, next);
});

router.get('/chat/conversations/:conversationId/messages', authenticate, (req, res, next) => {
  chatController.getMessages(req, res, next);
});

router.post('/chat/messages', authenticate, rateLimiter, (req, res, next) => {
  chatController.sendMessage(req, res, next);
});

export default router;
