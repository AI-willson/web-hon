import OpenAI from 'openai';
import logger from '../config/logger.js';
import config from '../config/env.js';

/**
 * OpenAI Embeddings 语义相似度服务（可选）
 */
class EmbeddingService {
  constructor() {
    this.client = config.openaiApiKey ? new OpenAI({
      apiKey: config.openaiApiKey,
    }) : null;
    this.enabled = config.search.useEmbeddings && !!config.openaiApiKey;
  }

  /**
   * 获取文本的embedding向量
   */
  async getEmbedding(text) {
    if (!this.enabled || !this.client) {
      return null;
    }

    try {
      const response = await this.client.embeddings.create({
        model: 'text-embedding-3-small',
        input: text.substring(0, 8000), // 限制长度
      });

      return response.data[0].embedding;
    } catch (error) {
      logger.error('获取embedding失败:', error.message);
      return null;
    }
  }

  /**
   * 计算余弦相似度
   */
  cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length) {
      return 0;
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /**
   * 计算查询与结果的语义相似度
   */
  async calculateSimilarity(query, results) {
    if (!this.enabled) {
      // 如果未启用，返回默认相似度
      return results.map(() => 0.5);
    }

    try {
      const queryEmbedding = await this.getEmbedding(query);
      if (!queryEmbedding) {
        return results.map(() => 0.5);
      }

      const similarities = [];
      for (const result of results) {
        const text = `${result.title} ${result.snippet}`;
        const resultEmbedding = await this.getEmbedding(text);
        if (resultEmbedding) {
          const similarity = this.cosineSimilarity(queryEmbedding, resultEmbedding);
          similarities.push(Math.max(0, Math.min(1, similarity))); // 归一化到0-1
        } else {
          similarities.push(0.5);
        }
      }

      return similarities;
    } catch (error) {
      logger.error('计算语义相似度失败:', error.message);
      return results.map(() => 0.5);
    }
  }
}

export default new EmbeddingService();





