import axios from 'axios';
import * as cheerio from 'cheerio';
import logger from '../config/logger.js';
import config from '../config/env.js';

/**
 * 百度搜索 API 服务
 */
class BaiduSearchService {
  constructor(apiKey = null, secretKey = null) {
    this.apiKey = apiKey;
    this.secretKey = secretKey;
    this.baseUrl = 'https://www.baidu.com/s';
    this.tokenUrl = 'https://aip.baidubce.com/oauth/2.0/token';
    this.accessToken = null;
    this.tokenExpireTime = null;
    this.useWebParsing = !apiKey || !secretKey; // 如果没有API Key，使用网页解析
  }

  /**
   * 获取 Access Token（仅在使用百度开放平台API时）
   */
  async getAccessToken() {
    if (this.useWebParsing) {
      return null; // 使用网页解析时不需要token
    }

    // 如果 token 未过期，直接返回
    if (this.accessToken && this.tokenExpireTime && Date.now() < this.tokenExpireTime) {
      return this.accessToken;
    }

    try {
      const response = await axios.post(
        this.tokenUrl,
        null,
        {
          params: {
            grant_type: 'client_credentials',
            client_id: this.apiKey,
            client_secret: this.secretKey,
          },
        }
      );

      this.accessToken = response.data.access_token;
      // token 有效期通常是 30 天，这里设置提前 1 天刷新
      this.tokenExpireTime = Date.now() + (response.data.expires_in - 86400) * 1000;

      return this.accessToken;
    } catch (error) {
      logger.error('获取百度Access Token失败:', error.message);
      throw new Error(`获取百度Access Token失败: ${error.message}`);
    }
  }

  /**
   * 百度搜索（解析百度搜索结果页面）
   */
  async search(query, count = 10) {
    try {
      // 使用百度搜索页面并解析结果
      const response = await axios.get(this.baseUrl, {
        params: {
          wd: encodeURIComponent(query),
          rn: Math.min(count, 50), // 百度最多返回50条
          ie: 'utf-8',
          oe: 'utf-8',
        },
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
        timeout: 10000,
      });

      const html = response.data;
      const $ = cheerio.load(html);
      
      // 改进验证码检测逻辑
      const captchaKeywords = [
        '验证', 'captcha', '安全验证', 'security-verify', 
        'security_verify', '验证码', '人机验证', '百度安全验证',
        '请完成安全验证', '需要验证'
      ];
      
      const hasCaptcha = captchaKeywords.some(keyword => 
        html.toLowerCase().includes(keyword.toLowerCase())
      );
      
      // 检查是否是验证页面（通过检查是否有搜索结果）
      const hasResults = $('.result, .c-container, .result-op, [mu]').length > 0;
      
      if (hasCaptcha && !hasResults) {
        logger.warn('百度返回验证页面，可能需要人工验证或等待一段时间');
        throw new Error('百度返回验证页面，请稍后重试（建议等待几分钟后再次尝试，或配置 Bing/SERPAPI 作为备用）');
      }
      
      const results = [];
      
      // 调试：记录HTML结构
      logger.debug(`HTML中 .result 数量: ${$('.result').length}`);
      logger.debug(`HTML中 .c-container 数量: ${$('.c-container').length}`);
      logger.debug(`HTML中 .result-op 数量: ${$('.result-op').length}`);
      logger.debug(`HTML中 h3 a 数量: ${$('h3 a').length}`);
      
      // 需要排除的URL模式（热搜、首页等非搜索结果）
      const excludePatterns = [
        /top\.baidu\.com/i,           // 百度热搜
        /baidu\.com\/board/i,         // 百度榜单
        /baidu\.com\/s\?/i,           // 百度搜索链接本身
        /baidu\.com\/link\?url=/i,    // 百度跳转链接（但我们会在后面处理）
        /baidu\.com\/zhidao/i,        // 百度知道
        /baidu\.com\/tieba/i,         // 百度贴吧
        /baidu\.com\/map/i,           // 百度地图
        /baidu\.com\/image/i,         // 百度图片
      ];
      
      // 解析百度搜索结果
      // 百度搜索结果通常在 <div class="result"> 或类似的容器中
      $('.result, .c-container, .result-op, [mu]').each((index, element) => {
        if (results.length >= count) return false; // 停止遍历
        
        const $elem = $(element);
        
        // 排除热搜榜单区域
        if ($elem.closest('.c-border, .c-gap-top-small, #content_right, .cr-content').length > 0) {
          // 检查是否在侧边栏或其他非结果区域
          const parentText = $elem.parent().text();
          if (parentText.includes('热搜') || parentText.includes('热搜榜') || parentText.includes('民生榜')) {
            return; // 跳过热搜区域
          }
        }
        
        // 提取标题和链接 - 尝试多种选择器
        let titleLink = $elem.find('h3 a').first();
        if (titleLink.length === 0) {
          titleLink = $elem.find('.t a').first();
        }
        if (titleLink.length === 0) {
          titleLink = $elem.find('.c-title-text a').first();
        }
        if (titleLink.length === 0) {
          titleLink = $elem.find('a[href*="http"]').first();
        }
        
        const title = titleLink.text().trim();
        let url = titleLink.attr('href') || titleLink.attr('data-url') || titleLink.attr('data-href') || '';
        
        // 过滤无效标题
        if (!title || title.length < 2 || title === '口口' || /^[\u25A0\u25A1\u25CF\u25CB]+$/.test(title)) {
          return; // 跳过无效标题
        }
        
        // 提取摘要
        const snippet = $elem.find('.c-abstract, .c-span9, .content-right_8Zs40').text().trim() || 
                       $elem.find('span').not('.c-icon').text().trim();
        
        // 过滤包含热搜关键词的摘要
        if (snippet.includes('热搜榜') || snippet.includes('民生榜') || snippet.includes('财经榜')) {
          return; // 跳过热搜相关内容
        }
        
        // 提取显示URL
        const displayUrl = $elem.find('.c-showurl, .c-url, .c-gray').text().trim() || url;
        
        if (title && url) {
          // 处理百度跳转链接
          let finalUrl = url;
          if (url.startsWith('/link?url=') || url.includes('baidu.com/link?url=')) {
            // 尝试提取真实URL
            try {
              const urlMatch = url.match(/url=([^&]+)/);
              if (urlMatch) {
                finalUrl = decodeURIComponent(urlMatch[1]);
              }
            } catch (e) {
              logger.warn('URL解码失败:', e.message);
              return; // 解码失败，跳过
            }
          } else if (url.startsWith('/')) {
            // 相对路径，转换为绝对路径
            finalUrl = `https://www.baidu.com${url}`;
          }
          
          // 确保URL是有效的HTTP链接
          if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
            logger.warn(`跳过无效URL: ${finalUrl}`);
            return; // 跳过这个结果
          }
          
          // 检查是否需要排除（排除百度内部页面、热搜等）
          const shouldExclude = excludePatterns.some(pattern => pattern.test(finalUrl));
          if (shouldExclude) {
            logger.debug(`跳过排除URL: ${finalUrl}`);
            return; // 跳过百度内部页面
          }
          
          // 确保标题不是空的占位符
          if (title.trim().length === 0) {
            return; // 跳过空标题
          }
          
          results.push({
            title,
            url: finalUrl,
            snippet: snippet.substring(0, 200), // 限制长度
            displayUrl: displayUrl || finalUrl,
            source: 'baidu',
          });
        }
      });

      // 如果解析结果为空，尝试其他选择器
      if (results.length === 0) {
        logger.warn('使用备用解析方式');
        
        // 需要排除的URL模式（热搜、首页等非搜索结果）
        const excludePatterns = [
          /top\.baidu\.com/i,           // 百度热搜
          /baidu\.com\/board/i,         // 百度榜单
          /baidu\.com\/s\?/i,           // 百度搜索链接本身
        ];
        
        // 备用解析方式 - 尝试多种选择器组合
        const backupSelectors = [
          'h3 a',  // 标题链接
          '.c-title-text a',  // 标题文本链接
          '.t a',  // 标题链接（简化版）
        ];
        
        for (const selector of backupSelectors) {
          if (results.length >= count) break;
          
          $(selector).each((index, element) => {
            if (results.length >= count) return false;
            
            const $link = $(element);
            const title = $link.text().trim();
            let url = $link.attr('href') || '';
            
            // 过滤无效标题
            if (!title || title.length < 2 || title === '口口' || /^[\u25A0\u25A1\u25CF\u25CB]+$/.test(title)) {
              return; // 跳过无效标题
            }
            
            // 处理相对路径
            if (url && !url.startsWith('http')) {
              if (url.startsWith('/link?url=')) {
                try {
                  const urlMatch = url.match(/url=([^&]+)/);
                  if (urlMatch) {
                    url = decodeURIComponent(urlMatch[1]);
                  }
                } catch (e) {
                  logger.warn('URL解析失败:', e.message);
                  return; // 解析失败，跳过
                }
              } else {
                url = `https://www.baidu.com${url}`;
              }
            }
            
            // 检查是否需要排除
            if (url && excludePatterns.some(pattern => pattern.test(url))) {
              return; // 跳过百度内部页面
            }
            
            // 查找摘要
            let snippet = '';
            const $parent = $link.closest('.result, .c-container, [mu]');
            if ($parent.length > 0) {
              snippet = $parent.find('.c-abstract, .c-span9, .c-content').text().trim();
              
              // 过滤包含热搜关键词的摘要
              if (snippet.includes('热搜榜') || snippet.includes('民生榜') || snippet.includes('财经榜')) {
                return; // 跳过热搜相关内容
              }
            }
            
            if (title && url && url.startsWith('http')) {
              results.push({
                title,
                url,
                snippet: snippet.substring(0, 200),
                displayUrl: url,
                source: 'baidu',
              });
            }
          });
        }
      }
      
      if (results.length === 0) {
        logger.warn('百度搜索解析失败，HTML结构可能已改变或返回了验证页面');
        logger.warn('建议：1) 等待几分钟后重试；2) 在浏览器中手动访问百度搜索完成验证；3) 配置 SerpAPI 作为备用');
        logger.debug('页面前1000字符:', response.data.substring(0, 1000));
      }

      logger.info(`百度搜索 "${query}" 找到 ${results.length} 个结果`);
      
      return results.slice(0, count);
    } catch (error) {
      logger.error('百度搜索失败:', error.message);
      throw new Error(`百度搜索失败: ${error.message}`);
    }
  }
}

/**
 * SerpAPI 服务（备用）
 */
class SerpAPIService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.baseUrl = 'https://serpapi.com/search.json';
  }

  async search(query, count = 10) {
    try {
      const response = await axios.get(this.baseUrl, {
        params: {
          q: query,
          engine: 'google',
          num: count,
          hl: 'zh-cn',
          gl: 'cn',
          api_key: this.apiKey,
        },
      });

      const results = response.data.organic_results || [];
      return results.map(item => ({
        title: item.title,
        url: item.link,
        snippet: item.snippet,
        displayUrl: item.display_link,
        source: 'serpapi',
      }));
    } catch (error) {
      logger.error('SerpAPI搜索失败:', error.message);
      
      // 改进401错误的提示
      if (error.response && error.response.status === 401) {
        throw new Error(`SerpAPI搜索失败: API Key无效或已过期（401错误）。请检查 backend/.env 文件中的 SERPAPI_KEY 是否正确，或访问 https://serpapi.com/ 获取新的API Key`);
      }
      
      throw new Error(`SerpAPI搜索失败: ${error.message}`);
    }
  }
}

/**
 * 统一搜索服务
 */
class SearchService {
  constructor() {
    // 百度搜索服务：即使没有API Key也可以使用（使用网页解析）
    this.baiduService = new BaiduSearchService(config.baiduApiKey, config.baiduSecretKey);
    
    // SerpAPI 服务
    if (config.serpapiKey) {
      this.serpapiService = new SerpAPIService(config.serpapiKey);
      logger.info(`SerpAPI 服务已初始化（API Key 长度: ${config.serpapiKey.length}）`);
    } else {
      this.serpapiService = null;
      logger.info('SerpAPI 服务未配置（SERPAPI_KEY 未设置）');
    }
  }

  /**
   * 优化搜索查询，添加相关关键词
   */
  optimizeQuery(query) {
    // 检测查询是否已经包含红色主题相关词
    const redKeywords = ['党史', '党', '红色', '革命', '爱国', '正能量', '共产党', '马克思主义'];
    const hasRedKeyword = redKeywords.some(keyword => query.includes(keyword));
    
    // 如果没有红色关键词，添加相关修饰词提高相关性
    if (!hasRedKeyword) {
      // 不修改原始查询，让搜索更自然
      return query;
    }
    
    return query;
  }

  /**
   * 检查搜索结果质量
   * 如果结果质量不好（如只有热搜链接、无效结果），返回 false
   */
  isResultsValid(results, query) {
    if (!results || results.length === 0) {
      return false;
    }
    
    // 检查是否都是无效结果（热搜、百度内部页面等）
    const invalidPatterns = [
      /top\.baidu\.com/i,
      /baidu\.com\/board/i,
      /baidu\.com\/s\?/i,
    ];
    
    const validResults = results.filter(item => {
      const url = item.url || '';
      const title = item.title || '';
      
      // 检查 URL 是否是无效的
      const isInvalidUrl = invalidPatterns.some(pattern => pattern.test(url));
      
      // 检查标题是否是无效的
      const isInvalidTitle = !title || title.length < 2 || title === '口口' || 
                            /^[\u25A0\u25A1\u25CF\u25CB]+$/.test(title);
      
      // 检查摘要是否包含热搜关键词
      const snippet = item.snippet || '';
      const isHotSearchContent = snippet.includes('热搜榜') || 
                                 snippet.includes('民生榜') || 
                                 snippet.includes('财经榜');
      
      return !isInvalidUrl && !isInvalidTitle && !isHotSearchContent;
    });
    
    // 如果有效结果少于总数的 50%，认为结果质量不好
    const validRatio = validResults.length / results.length;
    logger.debug(`搜索结果质量检查: 总数 ${results.length}, 有效 ${validResults.length}, 有效率 ${(validRatio * 100).toFixed(1)}%`);
    
    return validRatio >= 0.5 && validResults.length > 0;
  }

  async search(query, count = config.search.maxResults) {
    // 优化查询
    const optimizedQuery = this.optimizeQuery(query);
    logger.info(`原始查询: "${query}", 优化后: "${optimizedQuery}"`);
    
    const errors = []; // 记录所有服务的错误信息
    
    // 优先使用 SerpAPI
    if (this.serpapiService) {
      logger.info('开始调用 SerpAPI 搜索服务（优先级最高）...');
      try {
        const results = await this.serpapiService.search(optimizedQuery, count);
        if (results && results.length > 0) {
          logger.info(`SerpAPI搜索成功，找到 ${results.length} 个结果`);
          const enrichedResults = results.map(item => ({
            ...item,
            queryRelevance: this.calculateQueryRelevance(query, item),
          }));
          return enrichedResults;
        } else {
          logger.warn('SerpAPI搜索返回空结果，将尝试备用服务');
          errors.push('SerpAPI搜索：返回空结果');
        }
      } catch (error) {
        const errorMsg = `SerpAPI搜索失败: ${error.message}`;
        logger.error(errorMsg);
        logger.error('SerpAPI 错误详情:', {
          message: error.message,
          status: error.response?.status,
          statusText: error.response?.statusText,
          data: error.response?.data,
        });
        errors.push(errorMsg);
        // 不在这里抛出错误，继续执行下面的逻辑
      }
    } else {
      logger.warn('SerpAPI 服务未配置（SERPAPI_KEY 未设置），将使用百度搜索');
    }

    // 备用：使用百度搜索
    if (this.baiduService) {
      logger.info('尝试使用百度搜索作为备用服务...');
      try {
        const results = await this.baiduService.search(optimizedQuery, count);
        if (results && results.length > 0) {
          // 检查结果质量
          if (this.isResultsValid(results, query)) {
            logger.info(`百度搜索成功，找到 ${results.length} 个有效结果`);
            // 添加查询相关性评分
            const enrichedResults = results.map(item => ({
              ...item,
              queryRelevance: this.calculateQueryRelevance(query, item),
            }));
            return enrichedResults;
          } else {
            logger.warn(`百度搜索返回 ${results.length} 个结果，但质量不佳（可能包含热搜或无效内容）`);
            errors.push('百度搜索：返回结果质量不佳，可能包含热搜或无效内容');
          }
        } else {
          logger.warn('百度搜索返回空结果，可能解析失败');
          errors.push('百度搜索：返回空结果，可能解析失败或被验证码拦截');
        }
      } catch (error) {
        const errorMsg = `百度搜索失败: ${error.message}`;
        logger.error(errorMsg);
        errors.push(errorMsg);
      }
    }

    // 如果所有搜索服务都失败，返回友好的错误信息
    logger.error('所有搜索服务都失败');
    
    // 检查是否有可用的搜索服务
    const availableServices = [];
    if (this.baiduService) availableServices.push('百度');
    if (this.serpapiService) availableServices.push('SerpAPI');
    
    let errorMsg = '搜索服务暂时不可用。';
    
    if (availableServices.length === 0) {
      errorMsg += '未配置任何搜索服务。请在 .env 文件中配置以下至少一个：\n' +
        '- BAIDU_API_KEY 和 BAIDU_SECRET_KEY: 百度搜索API密钥（可选，也可以使用网页解析方式）\n' +
        '- SERPAPI_KEY: SerpAPI密钥';
    } else {
      errorMsg += '所有搜索服务都失败：\n\n';
      
      // 如果有记录的错误信息，显示具体的错误
      if (errors.length > 0) {
        errorMsg += '具体错误信息：\n';
        errors.forEach((err, index) => {
          errorMsg += `${index + 1}. ${err}\n`;
        });
        errorMsg += '\n';
      } else {
        // 否则显示一般性的错误提示
        if (this.baiduService) {
          errorMsg += '- 百度搜索：可能被验证码拦截或网页解析失败\n';
        }
        if (this.serpapiService) {
          errorMsg += '- SerpAPI：API Key可能无效或请求失败（401错误通常表示API Key无效或已过期）\n';
        }
      }
      
      errorMsg += '\n建议和解决方案：\n';
      errorMsg += '1. 百度搜索验证码问题：\n';
      errorMsg += '   - 等待 5-10 分钟后重试\n';
      errorMsg += '   - 或在浏览器中手动访问一次百度搜索，完成验证\n';
      errorMsg += '   - 或配置 SerpAPI 作为备用（推荐）\n';
      errorMsg += '2. SerpAPI 401 错误：\n';
      errorMsg += '   - 检查 backend/.env 文件中的 SERPAPI_KEY 是否正确\n';
      errorMsg += '   - 访问 https://serpapi.com/ 验证 API Key 是否有效\n';
      errorMsg += '   - 获取新的 API Key 并更新配置\n';
      errorMsg += '3. 如果所有服务都失败：\n';
      errorMsg += '   - 检查网络连接是否正常\n';
      errorMsg += '   - 暂时禁用无效的 API Key（删除或注释掉 .env 中的对应行）\n';
      errorMsg += '   - 等待一段时间后重试百度搜索';
    }
    
    throw new Error(errorMsg);
  }

  /**
   * 计算查询与结果的相关性
   */
  calculateQueryRelevance(query, result) {
    const queryWords = query.toLowerCase().split(/\s+/);
    const title = (result.title || '').toLowerCase();
    const snippet = (result.snippet || '').toLowerCase();
    const combinedText = `${title} ${snippet}`;
    
    let matchCount = 0;
    queryWords.forEach(word => {
      if (word.length > 1 && combinedText.includes(word)) {
        matchCount++;
      }
    });
    
    // 计算匹配度（0-1）
    const relevance = Math.min(1, matchCount / Math.max(1, queryWords.length));
    
    // 如果标题包含查询词，提高相关性
    const titleMatch = queryWords.some(word => title.includes(word));
    if (titleMatch) {
      return Math.min(1, relevance + 0.2);
    }
    
    return relevance;
  }
}

export default new SearchService();

