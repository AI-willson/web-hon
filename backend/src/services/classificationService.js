import axios from 'axios';
import logger from '../config/logger.js';
import config from '../config/env.js';

/**
 * DeepSeek API 主题分类服务
 */
class ClassificationService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.baseUrl = 'https://api.deepseek.com/v1/chat/completions';
  }

  /**
   * 判断网页内容是否属于红色/党史/正能量主题
   */
  async classify(content) {
    if (!this.apiKey) {
      logger.warn('DeepSeek API Key 未配置，跳过分类');
      return {
        isRedTheme: false,
        confidence: 0,
        reason: 'API Key 未配置',
      };
    }

    try {
      // 改进的提示词，更准确
      const prompt = `你是一个专业的主题分类助手。请判断以下网页内容是否属于"红色主题/党史/正能量"相关主题。

红色主题的关键词包括：
- 党史、中国共产党、革命历史、抗战、解放战争
- 爱国主义、红色文化、革命精神、英雄事迹
- 正能量、先进事迹、模范人物、红色教育
- 马克思主义、社会主义、共产主义、中国特色社会主义

网页内容：
${content.substring(0, 3000)}

请严格按照以下JSON格式返回结果，不要添加任何其他文字：
{
  "isRedTheme": true或false,
  "confidence": 0.0到1.0之间的数字,
  "reason": "简短的判断理由"
}

如果内容与红色主题、党史、正能量相关，isRedTheme为true，confidence应该较高（0.7-1.0）。
如果内容完全不相关，isRedTheme为false，confidence应该较低（0.0-0.3）。`;

      const response = await axios.post(
        this.baseUrl,
        {
          model: 'deepseek-chat',
          messages: [
            {
              role: 'system',
              content: '你是一个专业的主题分类助手，专门判断内容是否属于红色主题/党史/正能量。你必须只返回JSON格式，不要添加任何解释文字。',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.2, // 降低温度提高准确性
          max_tokens: 300,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 30000, // 30秒超时
        }
      );

      logger.info('DeepSeek API 响应:', {
        status: response.status,
        hasChoices: !!response.data?.choices?.[0],
      });

      if (!response.data?.choices?.[0]?.message?.content) {
        logger.warn('DeepSeek API 返回空内容');
        return {
          isRedTheme: false,
          confidence: 0,
          reason: 'API返回空内容',
        };
      }

      const text = response.data.choices[0].message.content;
      logger.debug('DeepSeek 原始响应:', text);

      // 尝试解析JSON - 更严格的匹配
      let jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        // 尝试提取JSON代码块
        jsonMatch = text.match(/```json\s*(\{[\s\S]*?\})\s*```/);
        if (jsonMatch) {
          jsonMatch = [jsonMatch[1]];
        }
      }

      if (jsonMatch) {
        try {
          const result = JSON.parse(jsonMatch[0]);
          logger.info('DeepSeek 分类结果:', result);
          
          // 验证结果格式
          const classification = {
            isRedTheme: Boolean(result.isRedTheme),
            confidence: Math.max(0, Math.min(1, parseFloat(result.confidence) || 0)),
            reason: String(result.reason || ''),
          };
          
          return classification;
        } catch (parseError) {
          logger.error('JSON解析失败:', parseError);
        }
      }

      // 如果解析失败，尝试从文本中提取信息
      const lowerText = text.toLowerCase();
      const hasTrue = lowerText.includes('"isredtheme":true') || lowerText.includes('"isRedTheme":true') || lowerText.includes('"isredtheme": true');
      const hasFalse = lowerText.includes('"isredtheme":false') || lowerText.includes('"isRedTheme":false') || lowerText.includes('"isredtheme": false');
      
      // 尝试提取confidence数值
      const confidenceMatch = text.match(/"confidence"\s*:\s*([0-9.]+)/i);
      const confidence = confidenceMatch ? parseFloat(confidenceMatch[1]) : 0.5;

      logger.warn('使用备用解析方法', { hasTrue, hasFalse, confidence });

      return {
        isRedTheme: hasTrue && !hasFalse,
        confidence: confidence,
        reason: 'JSON解析失败，使用文本提取',
      };
    } catch (error) {
      logger.error('DeepSeek分类失败:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
      });
      
      // 失败时返回默认值
      return {
        isRedTheme: false,
        confidence: 0,
        reason: `分类失败: ${error.message}`,
      };
    }
  }

  /**
   * 批量分类多个网页
   */
  async classifyBatch(contents) {
    const results = [];
    for (const content of contents) {
      try {
        const result = await this.classify(content);
        results.push(result);
        // 添加延迟避免速率限制
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (error) {
        results.push({
          isRedTheme: false,
          confidence: 0,
          reason: error.message,
        });
      }
    }
    return results;
  }
}

export default new ClassificationService(config.deepseekApiKey);

