import aiAnswerService from '../services/aiAnswerService.js';
import logger from '../config/logger.js';
import {
  createConversation,
  listUserConversations,
  getConversationById,
  addMessage,
  getConversationMessages,
  getMessagesForCompletion,
  ensureConversationTitle,
} from '../services/chatService.js';
import { searchKnowledge } from '../services/knowledgeService.js';

function mapMessageRow(row) {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  };
}

function mapConversationRow(row) {
  return {
    id: row.id,
    title: row.title || null,
    lastMessage: row.last_message || null,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

class ChatController {
  async listConversations(req, res, next) {
    try {
      const userId = req.user?.sub;
      if (!userId) {
        return res.status(401).json({ success: false, message: '未授权' });
      }

      const conversations = await listUserConversations(userId);
      res.json({
        success: true,
        data: conversations.map(mapConversationRow),
      });
    } catch (error) {
      logger.error('获取对话列表失败:', error);
      next(error);
    }
  }

  async createConversation(req, res, next) {
    try {
      const userId = req.user?.sub;
      if (!userId) {
        return res.status(401).json({ success: false, message: '未授权' });
      }

      const { title } = req.body || {};
      const conversation = await createConversation(userId, title || null);

      res.status(201).json({
        success: true,
        data: {
          id: conversation.id,
          title: conversation.title,
          createdAt: conversation.created_at,
          updatedAt: conversation.updated_at,
        },
      });
    } catch (error) {
      logger.error('创建对话失败:', error);
      next(error);
    }
  }

  async getMessages(req, res, next) {
    try {
      const userId = req.user?.sub;
      if (!userId) {
        return res.status(401).json({ success: false, message: '未授权' });
      }

      const conversationId = Number.parseInt(req.params.conversationId, 10);
      if (!Number.isInteger(conversationId)) {
        return res.status(400).json({
          success: false,
          message: '会话 ID 不合法',
        });
      }

      const conversation = await getConversationById(conversationId, userId);
      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: '会话不存在或已删除',
        });
      }

      const rows = await getConversationMessages(conversationId, userId);

      res.json({
        success: true,
        data: {
          conversation: {
            id: conversation.id,
            title: conversation.title,
            createdAt: conversation.created_at,
            updatedAt: conversation.updated_at,
          },
          messages: rows.map(mapMessageRow),
        },
      });
    } catch (error) {
      logger.error('获取对话消息失败:', error);
      next(error);
    }
  }

  async sendMessage(req, res, next) {
    try {
      const userId = req.user?.sub;
      if (!userId) {
        return res.status(401).json({ success: false, message: '未授权' });
      }

      const { conversationId: rawConversationId, content } = req.body || {};
      const trimmedContent = typeof content === 'string' ? content.trim() : '';

      if (!trimmedContent) {
        return res.status(400).json({
          success: false,
          message: '消息内容不能为空',
        });
      }

      let conversationId = rawConversationId;
      let conversation = null;

      if (conversationId) {
        const parsedId = Number.parseInt(conversationId, 10);
        if (!Number.isInteger(parsedId)) {
          return res.status(400).json({
            success: false,
            message: '会话 ID 不合法',
          });
        }

        conversation = await getConversationById(parsedId, userId);
        if (!conversation) {
          return res.status(404).json({
            success: false,
            message: '会话不存在或已删除',
          });
        }
        conversationId = parsedId;
      } else {
        conversation = await createConversation(userId, null);
        conversationId = conversation.id;
      }

      const userMessage = await addMessage(conversationId, 'user', trimmedContent);

      const historyRows = await getMessagesForCompletion(conversationId, userId, 20);

      const knowledgeHit = searchKnowledge(trimmedContent);
      const knowledgePrelude = knowledgeHit
        ? `以下是知识库提供的信息：${knowledgeHit.content}`
        : null;

      const aiResult = await aiAnswerService.getChatCompletion(historyRows, {
        knowledge: knowledgePrelude,
        query: trimmedContent,
      });

      if (!aiResult.success) {
        logger.warn('AI 回复失败', { conversationId, message: aiResult.answer });
        return res.json({
          success: false,
          message: aiResult.answer || 'AI回复失败',
          data: {
            conversationId,
            messages: [mapMessageRow(userMessage)],
          },
        });
      }

      const assistantMessage = await addMessage(conversationId, 'assistant', aiResult.answer);

      await ensureConversationTitle(conversationId, userId, trimmedContent);

      res.json({
        success: true,
        data: {
          conversationId,
          messages: [mapMessageRow(userMessage), mapMessageRow(assistantMessage)],
          knowledgeUsed: Boolean(knowledgeHit),
        },
      });
    } catch (error) {
      logger.error('发送消息失败:', error);
      next(error);
    }
  }
}

export default new ChatController();

