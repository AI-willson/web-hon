import logger from '../config/logger.js';
import config from '../config/env.js';

/**
 * 综合评分服务
 */
class ScoringService {
  /**
   * 计算来源信誉分数
   */
  calculateSourceCredibility(url) {
    const domain = new URL(url).hostname.toLowerCase();
    
    // 政府和教育机构域名
    if (domain.includes('.gov.cn') || domain.includes('.edu.cn')) {
      return 1.0;
    }
    
    // 主流媒体
    const mainstreamMedia = [
      'xinhuanet.com', 'people.com.cn', 'cctv.com', 'chinadaily.com.cn',
      'rmrb.com.cn', 'gmw.cn', 'cpc.people.com.cn', 'china.com.cn', 'cri.cn', 'youth.cn','taiwan.cn'
    ];
    
    if (mainstreamMedia.some(media => domain.includes(media))) {
      return 0.9;
    }
    
    // 其他可信域名
    if (domain.includes('.org') || domain.includes('.ac.cn')) {
      return 0.8;
    }
    
    // 默认分数
    return 0.6;
  }

  /**
   * 综合评分计算
   */
  calculateScore(item) {
    const {
      sourceCredibility = 0.6,
      semanticSimilarity = 0.5,
      deepseekClassification = { isRedTheme: false, confidence: 0 },
      visualScore = { score: 0.5 },
      queryRelevance = 0.5, // 查询相关性
    } = item;

    const weights = config.weights;

    // 如果DeepSeek判定不是红色主题，降低分数
    let classificationScore = deepseekClassification.isRedTheme 
      ? deepseekClassification.confidence 
      : deepseekClassification.confidence * 0.3;

    // 综合分数（加入查询相关性）
    const totalScore = 
      sourceCredibility * weights.sourceCredibility +
      semanticSimilarity * weights.semanticSimilarity +
      classificationScore * weights.deepseekClassification +
      visualScore.score * weights.visualScore +
      queryRelevance * 0.15; // 查询相关性权重
    
    // 如果查询相关性很低，进一步降低分数
    const finalScore = queryRelevance < 0.3 ? totalScore * 0.7 : totalScore;

    return {
      totalScore: finalScore,
      breakdown: {
        sourceCredibility: sourceCredibility * weights.sourceCredibility,
        semanticSimilarity: semanticSimilarity * weights.semanticSimilarity,
        classification: classificationScore * weights.deepseekClassification,
        visual: visualScore.score * weights.visualScore,
        queryRelevance: queryRelevance * 0.15,
      },
    };
  }

  /**
   * 对结果进行排序
   */
  sortResults(results) {
    return results.sort((a, b) => {
      // 首先按总分排序
      if (b.score.totalScore !== a.score.totalScore) {
        return b.score.totalScore - a.score.totalScore;
      }
      
      // 如果分数相同，优先显示红色主题
      if (b.deepseekClassification.isRedTheme !== a.deepseekClassification.isRedTheme) {
        return b.deepseekClassification.isRedTheme ? 1 : -1;
      }
      
      // 最后按来源信誉排序
      return b.sourceCredibility - a.sourceCredibility;
    });
  }
}

export default new ScoringService();

