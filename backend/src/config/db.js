import { Pool } from 'pg';
import config from './env.js';
import logger from './logger.js';

if (!config.database.url) {
  logger.error('数据库连接字符串未配置，请设置 DATABASE_URL 环境变量');
}

const pool = new Pool({
  connectionString: config.database.url,
  ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
  max: config.database.maxConnections || 10,
});

pool.on('error', (error) => {
  logger.error('数据库连接池发生错误:', error);
});

export async function initializeDatabase() {
  try {
    await pool.query('SELECT 1');
    logger.info('数据库连接成功');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        display_name VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_conversations (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id SERIAL PRIMARY KEY,
        conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
        role VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_conversations_user ON chat_conversations(user_id, updated_at DESC);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id, created_at ASC);
    `);

    logger.info('数据库表已准备就绪');
  } catch (error) {
    logger.error('初始化数据库失败:', error);
    throw error;
  }
}

export function getDbClient() {
  return pool;
}

export async function query(text, params) {
  return pool.query(text, params);
}

export default {
  pool,
  initializeDatabase,
  query,
};


