/**
 * 搜索结果组件
 */
export class SearchResults {
  constructor(containerId) {
    this.containerId = containerId;
    this.container = document.getElementById(containerId);
    this.aiAnswerContainer = null;
    this.aiAnswerContent = null;
    this.currentQuery = null;
    
    if (!this.container) {
      console.error(`搜索结果容器 "${containerId}" 未找到！`);
      console.error('当前页面元素:', document.querySelectorAll('[id]'));
    } else {
      console.log('搜索结果容器已找到:', this.container);
    }
  }

  escapeHtml(text = '') {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  normalizeAiOptions(options) {
    if (typeof options === 'string') {
      return {
        showAiSection: true,
        aiAnswer: options,
        aiAnswerLoading: false,
        aiError: null,
      };
    }

    if (options && typeof options === 'object' && !Array.isArray(options)) {
      const aiAnswer = options.aiAnswer || null;
      const aiError = options.aiError || null;
      const explicitShow = typeof options.showAiSection === 'boolean' ? options.showAiSection : false;
      return {
        showAiSection: explicitShow || Boolean(aiAnswer) || Boolean(aiError) || Boolean(options.aiAnswerLoading),
        aiAnswer,
        aiAnswerLoading: Boolean(options.aiAnswerLoading),
        aiError,
      };
    }

    return {
      showAiSection: false,
      aiAnswer: null,
      aiAnswerLoading: false,
      aiError: null,
    };
  }

  buildAiSection({ aiAnswer, aiAnswerLoading, aiError }) {
    let contentHtml = '';

    if (aiError) {
      contentHtml = `<p class="ai-answer-error">${this.escapeHtml(aiError).replace(/\n/g, '<br>')}</p>`;
    } else if (aiAnswer) {
      contentHtml = `<p>${this.escapeHtml(aiAnswer).replace(/\n/g, '<br>')}</p>`;
    } else if (aiAnswerLoading) {
      contentHtml = this.getAiLoadingMarkup();
    } else {
      contentHtml = `<p class="ai-answer-placeholder">AI 回答未启用</p>`;
    }

    return `
      <div class="ai-answer-container" data-ai-answer-container>
        <div class="ai-answer-header">
          <h3 class="ai-answer-title">钟台和</h3>
        </div>
        <div class="ai-answer-content" data-ai-answer-content>
          ${contentHtml}
        </div>
      </div>
    `;
  }

  getAiLoadingMarkup(message = '正在生成回答...') {
    return `
      <div class="ai-answer-loading">
        <div class="loading-spinner small"></div>
        <p>${this.escapeHtml(message)}</p>
      </div>
    `;
  }

  /**
   * 渲染搜索结果
   */
  render(results, query, options = {}) {
    const aiOptions = this.normalizeAiOptions(options);
    console.log('SearchResults.render 被调用', { results, query, aiOptions, container: this.container });
    this.currentQuery = query;
    
    if (!this.container) {
      console.error('搜索结果容器不存在！');
      return;
    }

    if (!results || results.length === 0) {
      console.log('结果为空，显示空状态');
      this.container.innerHTML = `
        <div class="search-results-empty">
          <p>未找到相关结果</p>
        </div>
      `;
      return;
    }

    console.log(`准备渲染 ${results.length} 个结果`);

    // AI回答区域
    const aiAnswerHtml = aiOptions.showAiSection ? this.buildAiSection(aiOptions) : '';

    const html = results.map((result, index) => {
      return `
        <div class="search-result-item" data-index="${index}">
          <div class="result-header">
            <h3 class="result-title">
              <a href="${this.escapeHtml(result.url)}" target="_blank" rel="noopener noreferrer">
                ${this.escapeHtml(result.title)}
              </a>
            </h3>
          </div>
          
          <p class="result-snippet">${this.escapeHtml(result.snippet)}</p>
          
          <div class="result-meta">
            <span class="result-url">${this.escapeHtml(result.displayUrl || result.url)}</span>
          </div>
        </div>
      `;
    }).join('');

    this.container.innerHTML = `
      <div class="search-results-header">
        <p class="results-count">找到 ${results.length} 个结果 (关键词: "${this.escapeHtml(query)}")</p>
      </div>
      ${aiAnswerHtml}
      <div class="search-results-list">
        ${html}
      </div>
    `;

    this.aiAnswerContainer = this.container.querySelector('[data-ai-answer-container]');
    this.aiAnswerContent = this.container.querySelector('[data-ai-answer-content]');
    
    console.log('搜索结果HTML已设置，容器内容长度:', this.container.innerHTML.length);
    console.log('容器是否可见:', this.container.offsetParent !== null);
    console.log('容器位置:', {
      top: this.container.offsetTop,
      left: this.container.offsetLeft,
      width: this.container.offsetWidth,
      height: this.container.offsetHeight,
      display: window.getComputedStyle(this.container).display,
      visibility: window.getComputedStyle(this.container).visibility,
      opacity: window.getComputedStyle(this.container).opacity
    });
  }

  /**
   * 显示加载状态
   */
  showLoading() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="search-results-loading">
        <div class="loading-spinner"></div>
        <p>正在搜索...</p>
      </div>
    `;
  }

  /**
   * 显示错误
   */
  showError(message) {
    if (!this.container) return;
    
    const escapedMessage = this.escapeHtml(message);
    const formattedMessage = escapedMessage.replace(/\n/g, '<br>');
    
    this.container.innerHTML = `
      <div class="search-results-error">
        <p>${formattedMessage}</p>
        <a href="/" class="back-to-home">返回首页</a>
      </div>
    `;
  }

  showAiLoading(message = '正在生成回答...', query = null) {
    if (query && query !== this.currentQuery) return;
    if (!this.aiAnswerContent) return;
    this.aiAnswerContent.innerHTML = this.getAiLoadingMarkup(message);
  }

  updateAiAnswer(answer, query = null) {
    if (query && query !== this.currentQuery) return;
    if (!this.aiAnswerContent) return;
    if (this.currentQuery && !answer) {
      this.aiAnswerContent.innerHTML = '<p class="ai-answer-placeholder">暂未生成回答</p>';
      return;
    }
    this.aiAnswerContent.innerHTML = `<p>${this.escapeHtml(answer).replace(/\n/g, '<br>')}</p>`;
  }

  showAiError(message, query = null) {
    if (query && query !== this.currentQuery) return;
    if (!this.aiAnswerContent) return;
    this.aiAnswerContent.innerHTML = `<p class="ai-answer-error">${this.escapeHtml(message).replace(/\n/g, '<br>')}</p>`;
  }

  /**
   * 清空结果
   */
  clear() {
    if (this.container) {
      this.container.innerHTML = '';
    }
  }
}

