import { query } from '../config/db.js';
import logger from '../config/logger.js';

function normalizeTitleFromMessage(message) {
  if (!message) return null;
  const trimmed = message.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  return trimmed.length > 30 ? `${trimmed.slice(0, 30)}...` : trimmed;
}

export async function createConversation(userId, title = null) {
  const result = await query(
    `INSERT INTO chat_conversations (user_id, title)
     VALUES ($1, $2)
     RETURNING id, user_id, title, created_at, updated_at`,
    [userId, title],
  );
  return result.rows[0];
}

export async function listUserConversations(userId) {
  const result = await query(
    `SELECT
        c.id,
        c.title,
        c.created_at,
        c.updated_at,
        COALESCE(c.title, '') AS safe_title,
        (
          SELECT content
          FROM chat_messages m
          WHERE m.conversation_id = c.id
          ORDER BY m.created_at DESC
          LIMIT 1
        ) AS last_message
     FROM chat_conversations c
     WHERE c.user_id = $1
     ORDER BY c.updated_at DESC, c.id DESC`,
    [userId],
  );
  return result.rows;
}

export async function getConversationById(conversationId, userId) {
  const result = await query(
    `SELECT id, user_id, title, created_at, updated_at
     FROM chat_conversations
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [conversationId, userId],
  );
  return result.rows[0] || null;
}

export async function addMessage(conversationId, role, content) {
  const result = await query(
    `INSERT INTO chat_messages (conversation_id, role, content)
     VALUES ($1, $2, $3)
     RETURNING id, conversation_id, role, content, created_at`,
    [conversationId, role, content],
  );

  await query(
    `UPDATE chat_conversations
     SET updated_at = NOW()
     WHERE id = $1`,
    [conversationId],
  );

  return result.rows[0];
}

export async function getConversationMessages(conversationId, userId) {
  const result = await query(
    `SELECT m.id, m.role, m.content, m.created_at
     FROM chat_messages m
     INNER JOIN chat_conversations c ON m.conversation_id = c.id
     WHERE c.id = $1 AND c.user_id = $2
     ORDER BY m.created_at ASC, m.id ASC`,
    [conversationId, userId],
  );
  return result.rows;
}

export async function getMessagesForCompletion(conversationId, userId, limit = 20) {
  const result = await query(
    `SELECT sub.role, sub.content
     FROM (
       SELECT m.role, m.content, m.created_at, m.id
       FROM chat_messages m
       INNER JOIN chat_conversations c ON m.conversation_id = c.id
       WHERE c.id = $1 AND c.user_id = $2
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT $3
     ) sub
     ORDER BY sub.created_at ASC, sub.id ASC`,
    [conversationId, userId, limit],
  );
  return result.rows;
}

export async function ensureConversationTitle(conversationId, userId, fallbackTitle) {
  if (!fallbackTitle) return;
  const normalized = normalizeTitleFromMessage(fallbackTitle);
  if (!normalized) return;
  try {
    await query(
      `UPDATE chat_conversations
       SET title = COALESCE(NULLIF(title, ''), $3)
       WHERE id = $1 AND user_id = $2`,
      [conversationId, userId, normalized],
    );
  } catch (error) {
    logger.warn('更新会话标题失败', { conversationId, error: error.message });
  }
}

export async function deleteConversation(conversationId, userId) {
  await query(
    `DELETE FROM chat_conversations
     WHERE id = $1 AND user_id = $2`,
    [conversationId, userId],
  );
}

export default {
  createConversation,
  listUserConversations,
  getConversationById,
  addMessage,
  getConversationMessages,
  getMessagesForCompletion,
  ensureConversationTitle,
  deleteConversation,
};


