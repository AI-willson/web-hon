import { SearchResults } from './components/SearchResults.js';
import { post } from './utils/api.js';

// 获取URL参数
function getQueryParam(name) {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(name);
}

// 初始化搜索结果页面
async function initSearchPage() {
  const query = getQueryParam('q') || decodeURIComponent(getQueryParam('query') || '');
  
  if (!query) {
    document.getElementById('searchResults').innerHTML = `
      <div class="search-results-error">
        <p>未提供搜索关键词</p>
        <a href="/" class="back-to-home">返回首页</a>
      </div>
    `;
    return;
  }

  // 更新页面标题
  document.title = `"${query}" 的搜索结果 - 红脉 · 传承`;
  
  // 初始化搜索结果组件
  const searchResults = new SearchResults('searchResults');
  searchResults.showLoading();

  async function fetchAiAnswer(query) {
    try {
      console.log('[搜索页面] 请求 AI 回答:', query);
      const aiResponse = await post('/ai-answer', { query });
      console.log('[搜索页面] AI 回答响应:', aiResponse);

      if (aiResponse.success && aiResponse.data?.answer) {
        searchResults.updateAiAnswer(aiResponse.data.answer, query);
        console.log('[搜索页面] AI 回答渲染完成');
      } else {
        const message = aiResponse.message || 'AI回答获取失败';
        searchResults.showAiError(message, query);
        console.warn('[搜索页面] AI 回答失败:', message);
      }
    } catch (error) {
      console.error('[搜索页面] AI 回答请求出错:', error);
      let message = 'AI回答请求失败';
      if (error.message) {
        message = `AI回答请求失败：${error.message}`;
      }
      searchResults.showAiError(message, query);
    }
  }

  try {
    console.log('[搜索页面] 开始搜索:', query);
    console.log('[搜索页面] 请求URL: /api/search');
    
    const response = await post('/search', { query });
    console.log('[搜索页面] 搜索响应:', response);
    
    if (response.success && response.data) {
      const results = response.data.results || [];
      const aiAnswer = response.data.aiAnswer || null;
      const aiAnswerAvailable = Boolean(response.data.aiAnswerAvailable) || Boolean(aiAnswer);
      console.log('[搜索页面] 准备渲染结果，数量:', results.length, 'AI回答可用:', aiAnswerAvailable);
      
      if (results.length > 0) {
        searchResults.render(results, query, {
          showAiSection: aiAnswerAvailable,
          aiAnswerLoading: aiAnswerAvailable && !aiAnswer,
          aiAnswer,
        });
        if (aiAnswerAvailable && !aiAnswer) {
          searchResults.showAiLoading('正在生成回答...', query);
          fetchAiAnswer(query).catch(error => {
            console.error('[搜索页面] AI 回答捕获到未处理的错误:', error);
          });
        }
        console.log('[搜索页面] 渲染完成');
      } else {
        const message = response.data.message || '未找到相关结果，请尝试其他关键词';
        console.warn('[搜索页面] 无搜索结果:', message);
        searchResults.showError(message);
      }
    } else {
      const errorMsg = response.message || '搜索失败，请稍后重试';
      console.error('[搜索页面] 搜索失败:', errorMsg);
      searchResults.showError(errorMsg);
    }
  } catch (error) {
    console.error('[搜索页面] 搜索错误:', error);
    
    // 根据错误类型提供更详细的提示
    let errorMessage = '搜索请求失败';
    
    if (error.message.includes('无法连接到服务器')) {
      errorMessage = '无法连接到后端服务器。请检查：\n1. 后端服务是否已启动（应运行在 http://localhost:8080）\n2. 前端代理配置是否正确\n3. 网络连接是否正常';
    } else if (error.status === 404) {
      errorMessage = '搜索接口不存在。请检查后端路由配置。';
    } else if (error.status === 500) {
      errorMessage = `服务器内部错误：${error.message}\n可能原因：搜索服务配置问题或API Key未正确设置。`;
    } else if (error.message) {
      errorMessage = `搜索失败：${error.message}`;
    }
    
    searchResults.showError(errorMessage);
  }
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSearchPage);
} else {
  initSearchPage();
}


