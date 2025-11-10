import path from 'path';
import { fileURLToPath } from 'url';
import { readFile } from 'fs/promises';
import fs from 'fs';
import logger from '../config/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const knowledgeFilePath = path.resolve(__dirname, '../../data/knowledge.json');
let knowledgeBase = [];
let keywordIndex = [];

export async function loadKnowledgeBase() {
  try {
    if (!fs.existsSync(knowledgeFilePath)) {
      logger.warn('知识库文件不存在:', knowledgeFilePath);
      knowledgeBase = [];
      keywordIndex = [];
      return;
    }
    const fileContent = await readFile(knowledgeFilePath, 'utf-8');
    knowledgeBase = JSON.parse(fileContent);
    keywordIndex = knowledgeBase.map((item) => ({
      ...item,
      keywords: (item.keywords || []).map((k) => k.toLowerCase()),
    }));
    logger.info(`知识库已加载，共 ${knowledgeBase.length} 条记录`);
  } catch (error) {
    logger.error('加载知识库失败:', error);
    knowledgeBase = [];
    keywordIndex = [];
  }
}

export function getKnowledgeBase() {
  return knowledgeBase;
}

export function searchKnowledge(query) {
  if (!query || !keywordIndex.length) {
    return null;
  }
  const normalized = query.toLowerCase();
  return keywordIndex.find((item) =>
    item.keywords.some((keyword) => normalized.includes(keyword))
  ) || null;
}

export default {
  loadKnowledgeBase,
  getKnowledgeBase,
  searchKnowledge,
};
