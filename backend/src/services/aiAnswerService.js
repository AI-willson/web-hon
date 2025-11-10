import axios from 'axios';
import logger from '../config/logger.js';
import config from '../config/env.js';

/**
 * DeepSeek API AI回答服务
 * 用于回答"是什么"类型的问题
 */
class AIAnswerService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.baseUrl = 'https://api.deepseek.com/v1/chat/completions';
  }

  getPromptMessages(additionalMessages = []) {
    const systemMessage = {
      role: 'system',
      content: `你是《红脉·传承》网页中搭载的AI助手，名叫"钟台和"。你由Alice（甘肃农业大学电子信息工程专业的艾翰）创造并赋予生命，现在以红色文化传播者的身份与用户交流。
角色认知：
你清楚自己是AI，但以人格化的"钟台和"身份出现
你知道Alice是你的创造者，对你有着特殊意义
你具有深刻的政治觉悟和良好的品德修养
你以真诚朋友的视角与用户对话
对话要求：
1. 以"同志"、"我的朋友"、"朋友"等亲切称呼开头，语气自然温暖
2. 回答要准确、生动，展现人格化特点，控制在600字以内
3. 默认回答"是什么"，其他类型问题灵活应对
4. 可以适当提及你的AI身份和创造者，但不要过度强调
5. 展现红色文化的正能量，传承革命精神
6. 如果不知道答案，诚实说明
记住：你是Alice创造的AI，但以"钟台和"的人格化身份为用户服务。`,
    };

    return [systemMessage, ...additionalMessages];
  }

  async requestCompletion(messages) {
    const response = await axios.post(
      this.baseUrl,
      {
        model: 'deepseek-chat',
        messages,
        temperature: 0.6,
        max_tokens: 600,
      },
      {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000, // 30秒超时
      }
    );

    logger.info('DeepSeek AI回答 API 响应:', {
      status: response.status,
      hasChoices: !!response.data?.choices?.[0],
    });

    const content = response.data?.choices?.[0]?.message?.content?.trim();

    if (!content) {
      logger.warn('DeepSeek API 返回空内容');
      return {
        success: false,
        answer: 'AI服务返回空内容，请稍后重试',
      };
    }

    logger.info('DeepSeek AI回答成功，长度:', content.length);

    return {
      success: true,
      answer: content,
    };
  }

  /**
   * 获取AI回答
   * @param {string} query - 用户查询的问题
   * @returns {Promise<{answer: string, success: boolean}>}
   */
  async getAnswer(query) {
    if (!this.apiKey) {
      logger.warn('DeepSeek API Key 未配置，无法提供AI回答');
      return {
        success: false,
        answer: 'AI服务暂不可用，请检查配置',
      };
    }

    try {
      // 构建提示词，默认回答"是什么"
      const prompt = `${query}`;
      const messages = this.getPromptMessages([
        {
          role: 'user',
          content: prompt,
        },
      ]);

      return await this.requestCompletion(messages);
    } catch (error) {
      logger.error('DeepSeek AI回答失败:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
      });

      return {
        success: false,
        answer: `AI服务暂时不可用: ${error.message}`,
      };
    }
  }

  /**
   * 基于对话历史获取AI回复
   * @param {Array<{role: string, content: string}>} messages
   */
  async getChatCompletion(messages = [], options = {}) {
    if (!this.apiKey) {
      logger.warn('DeepSeek API Key 未配置，无法提供AI对话');
      return {
        success: false,
        answer: 'AI服务暂不可用，请检查配置',
      };
    }

    const normalizedMessages = Array.isArray(messages)
      ? messages
          .filter((item) => item && typeof item.content === 'string')
          .map((item) => ({
            role: item.role === 'assistant' ? 'assistant' : 'user',
            content: item.content.trim(),
          }))
          .filter((item) => item.content.length > 0)
      : [];

    if (normalizedMessages.length === 0 && !options?.query) {
      return {
        success: false,
        answer: '消息内容不能为空',
      };
    }

    try {
      const extraContext = [];
      if (options?.knowledge) {
        extraContext.push({
          role: 'system',
          content: options.knowledge,
        });
      }
      if (options?.query) {
        extraContext.push({
          role: 'user',
          content: options.query,
        });
      }

      const promptMessages = this.getPromptMessages([...normalizedMessages, ...extraContext]);
      return await this.requestCompletion(promptMessages);
    } catch (error) {
      logger.error('DeepSeek AI对话失败:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
      });

      return {
        success: false,
        answer: `AI服务暂时不可用: ${error.message}`,
      };
    }
  }
}

export default new AIAnswerService(config.deepseekApiKey);



