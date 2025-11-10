import searchService from '../services/searchService.js';
import logger from '../config/logger.js';
import config from '../config/env.js';
import aiAnswerService from '../services/aiAnswerService.js';

/**
 * 搜索控制器
 */
class SearchController {
  /**
   * 执行搜索
   */
  async search(req, res, next) {
    try {
      const { query } = req.body;

      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: '搜索关键词不能为空',
        });
      }

      logger.info(`搜索请求: ${query}`);

      // 1. 执行网络搜索
      logger.info('步骤1: 执行网络搜索...');
      let searchResults;
      try {
        searchResults = await searchService.search(query, config.search.maxResults);
        logger.info(`找到 ${searchResults.length} 个搜索结果`);
      } catch (error) {
        logger.error('搜索服务失败:', error.message);
        return res.status(500).json({
          success: false,
          message: `搜索失败: ${error.message}`,
          error: process.env.NODE_ENV === 'development' ? error.stack : undefined,
        });
      }

      if (searchResults.length === 0) {
        logger.warn('未找到搜索结果');
        return res.json({
          success: true,
          data: {
            query,
            results: [],
            total: 0,
            message: '未找到相关结果，请尝试其他关键词或检查搜索服务配置',
          },
        });
      }

      // 2. 简化处理：只保留必要字段，不计算评分
      // 根据 queryRelevance 简单排序
      const sortedResults = searchResults.sort((a, b) => {
        const relevanceA = a.queryRelevance || 0;
        const relevanceB = b.queryRelevance || 0;
        return relevanceB - relevanceA; // 降序排列
      });
      
      // 清理结果，只保留必要字段
      const cleanedResults = sortedResults.map(item => ({
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        displayUrl: item.displayUrl || item.url,
        source: item.source,
      }));

      logger.info(`搜索完成: ${query} - 返回 ${cleanedResults.length} 个结果`);

      res.json({
        success: true,
        data: {
          query,
          results: cleanedResults,
          total: cleanedResults.length,
          aiAnswerAvailable: Boolean(config.deepseekApiKey),
        },
      });
    } catch (error) {
      logger.error('搜索失败:', error);
      next(error);
    }
  }

  /**
   * 获取 AI 回答
   */
  async aiAnswer(req, res, next) {
    try {
      const { query } = req.body;

      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: '搜索关键词不能为空',
        });
      }

      if (!config.deepseekApiKey) {
        return res.status(503).json({
          success: false,
          message: 'AI服务未配置',
        });
      }

      const answerResult = await aiAnswerService.getAnswer(query);

      if (!answerResult.success) {
        return res.status(502).json({
          success: false,
          message: answerResult.answer || 'AI回答获取失败',
        });
      }

      res.json({
        success: true,
        data: {
          answer: answerResult.answer,
        },
      });
    } catch (error) {
      logger.error('AI回答失败:', error);
      next(error);
    }
  }
}

export default new SearchController();

