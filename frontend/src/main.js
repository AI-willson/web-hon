import './style.css';
import './styles/search.css';
import { SearchResults } from './components/SearchResults.js';
import { post, get } from './utils/api.js';
import { saveAuth, getAuthUser, clearAuth, isAuthenticated, getAuthHeaders } from './utils/auth.js';

// 等待DOM加载完成
function init() {
  const enterBtn = document.getElementById('enterHeritageBtn');
  const userCenterBtn = document.getElementById('userCenterBtn');

  if (enterBtn) {
    enterBtn.addEventListener('click', () => {
      window.location.href = '/heritage.html';
    });
  }

  if (userCenterBtn) {
    setupAuthUI(userCenterBtn);
  }

  initSearch(userCenterBtn);
  setupAiChatEntry();
}

// 如果DOM已经加载完成，直接初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

function setupAuthUI(userCenterBtn) {
  const authModal = document.getElementById('authModal');
  if (!authModal || !userCenterBtn) {
    return;
  }

  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const authFeedback = document.getElementById('authFeedback');
  const tabButtons = Array.from(document.querySelectorAll('[data-auth-tab]'));
  const authModalClose = document.getElementById('authModalClose');
  const backdrop = authModal.querySelector('[data-auth-close]');
  const authProfile = document.getElementById('authProfile');
  const profileEmail = document.getElementById('profileEmail');
  const profileDisplayName = document.getElementById('profileDisplayName');
  const logoutBtn = document.getElementById('logoutBtn');

  let currentUser = getAuthUser();
  let profileLoaded = false;

  function setAuthFeedback(message, isSuccess = false) {
    if (!authFeedback) return;
    authFeedback.textContent = message || '';
    authFeedback.classList.toggle('success', Boolean(isSuccess));
  }

  function updateUserCenterButton(user) {
    if (user) {
      userCenterBtn.classList.add('logged-in');
      userCenterBtn.title = user.displayName ? `${user.displayName}（已登录）` : `${user.email}（已登录）`;
    } else {
      userCenterBtn.classList.remove('logged-in');
      userCenterBtn.title = '个人中心';
    }
  }

  function switchAuthTab(mode) {
    tabButtons.forEach((button) => {
      const isActive = button.dataset.authTab === mode;
      button.classList.toggle('active', isActive);
    });

    if (loginForm && registerForm) {
      if (mode === 'login') {
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
      } else {
        loginForm.classList.add('hidden');
        registerForm.classList.remove('hidden');
      }
    }

    if (authProfile) {
      authProfile.classList.add('hidden');
    }

    setAuthFeedback('');
  }

  function showProfile(user) {
    if (!authProfile) return;
    authProfile.classList.remove('hidden');
    if (loginForm) loginForm.classList.add('hidden');
    if (registerForm) registerForm.classList.add('hidden');
    tabButtons.forEach(button => button.classList.remove('active'));
    if (profileEmail) {
      profileEmail.textContent = user.email || '';
    }
    if (profileDisplayName) {
      profileDisplayName.textContent = user.displayName || user.display_name || '未设置';
    }
    setAuthFeedback('');
  }

  function openAuthModal(mode = 'login') {
    if (!authModal) return;
    authModal.classList.add('visible');
    authModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (isAuthenticated()) {
      if (!profileLoaded) {
        loadProfile();
      } else if (currentUser) {
        showProfile(currentUser);
      }
    } else {
      switchAuthTab(mode);
    }
  }

  function closeAuthModal() {
    authModal.classList.remove('visible');
    authModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    setAuthFeedback('');
  }

  // 暴露登录弹窗控制方法，供其他功能调用
  window.showAuthModal = openAuthModal;
  window.hideAuthModal = closeAuthModal;

  async function loadProfile() {
    if (!isAuthenticated()) {
      updateUserCenterButton(null);
      return;
    }

    try {
      const authHeaders = getAuthHeaders();
      const response = await get('/auth/me', {
        headers: {
          ...authHeaders,
        },
      });

      if (response.success && response.data) {
        currentUser = {
          id: response.data.id,
          email: response.data.email,
          displayName: response.data.displayName,
          createdAt: response.data.createdAt,
        };
        const token = authHeaders.Authorization ? authHeaders.Authorization.split(' ')[1] : null;
        if (token) {
          saveAuth(token, currentUser);
        }
        profileLoaded = true;
        updateUserCenterButton(currentUser);
        if (authModal.classList.contains('visible')) {
          showProfile(currentUser);
        }
      } else {
        clearAuth();
        currentUser = null;
        profileLoaded = false;
        updateUserCenterButton(null);
        document.dispatchEvent(new Event('auth:logout'));
      }
    } catch (error) {
      console.warn('获取用户信息失败:', error);
      clearAuth();
      currentUser = null;
      profileLoaded = false;
      updateUserCenterButton(null);
      document.dispatchEvent(new Event('auth:logout'));
      if (authModal.classList.contains('visible')) {
        switchAuthTab('login');
      }
    }
  }

  async function handleLogin(email, password) {
    setAuthFeedback('登录中，请稍候...', true);
    try {
      const response = await post('/auth/login', { email, password });
      if (response.success && response.data) {
        const { token, user } = response.data;
        const normalizedUser = {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          createdAt: user.createdAt,
        };
        saveAuth(token, normalizedUser);
        currentUser = normalizedUser;
        profileLoaded = true;
        updateUserCenterButton(currentUser);
        showProfile(currentUser);
        setAuthFeedback('登录成功', true);
        document.dispatchEvent(new CustomEvent('auth:login', {
          detail: { user: currentUser },
        }));
        setTimeout(() => {
          closeAuthModal();
        }, 800);
      }
    } catch (error) {
      setAuthFeedback(error.message || '登录失败');
    }
  }

  async function handleRegister(payload) {
    setAuthFeedback('正在提交注册信息...', true);
    try {
      const response = await post('/auth/register', payload);
      if (response.success && response.data) {
        const { token, user } = response.data;
        const normalizedUser = {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          createdAt: user.createdAt,
        };
        saveAuth(token, normalizedUser);
        currentUser = normalizedUser;
        profileLoaded = true;
        updateUserCenterButton(currentUser);
        showProfile(currentUser);
        setAuthFeedback('注册成功，已自动登录', true);
        document.dispatchEvent(new CustomEvent('auth:login', {
          detail: { user: currentUser },
        }));
        setTimeout(() => {
          closeAuthModal();
        }, 1000);
      }
    } catch (error) {
      setAuthFeedback(error.message || '注册失败');
    }
  }

  if (loginForm) {
    loginForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const formData = new FormData(loginForm);
      const email = (formData.get('email') || '').toString().trim();
      const password = (formData.get('password') || '').toString();
      handleLogin(email, password);
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const formData = new FormData(registerForm);
      const email = (formData.get('email') || '').toString().trim();
      const password = (formData.get('password') || '').toString();
      const displayName = (formData.get('displayName') || '').toString().trim();
      handleRegister({ email, password, displayName });
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      clearAuth();
      currentUser = null;
      profileLoaded = false;
      updateUserCenterButton(null);
      switchAuthTab('login');
      setAuthFeedback('已退出登录', true);
      document.dispatchEvent(new Event('auth:logout'));
    });
  }

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.dataset.authTab;
      switchAuthTab(mode);
    });
  });

  if (authModalClose) {
    authModalClose.addEventListener('click', closeAuthModal);
  }
  if (backdrop) {
    backdrop.addEventListener('click', closeAuthModal);
  }

  userCenterBtn.addEventListener('click', () => {
    if (isAuthenticated() && !profileLoaded) {
      loadProfile().then(() => {
        openAuthModal('login');
      });
    } else {
      openAuthModal('login');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && authModal.classList.contains('visible')) {
      closeAuthModal();
    }
  });

  updateUserCenterButton(currentUser);
  if (isAuthenticated() && !profileLoaded) {
    loadProfile();
  }
}

function initSearch(userCenterBtn) {
  // 获取搜索框、搜索按钮和个人中心按钮
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');

  if (!searchInput) {
    console.error('搜索框元素未找到！');
    return;
  }

  if (!searchBtn) {
    console.error('搜索按钮元素未找到！');
    return;
  }

  // 初始化搜索结果组件
  const searchResults = new SearchResults('searchResults');

  // 搜索功能
  let isSearching = false;

  async function fetchAiAnswer(query) {
    try {
      console.log('[首页] 请求 AI 回答:', query);
      const aiResponse = await post('/ai-answer', { query });
      console.log('[首页] AI 回答响应:', aiResponse);

      if (aiResponse.success && aiResponse.data?.answer) {
        searchResults.updateAiAnswer(aiResponse.data.answer, query);
        console.log('[首页] AI 回答渲染完成');
      } else {
        const message = aiResponse.message || 'AI回答获取失败';
        searchResults.showAiError(message, query);
        console.warn('[首页] AI 回答失败:', message);
      }
    } catch (error) {
      console.error('[首页] AI 回答请求出错:', error);
      let message = 'AI回答请求失败';
      if (error.message) {
        message = `AI回答请求失败：${error.message}`;
      }
      searchResults.showAiError(message, query);
    }
  }

  async function performSearch(query) {
    if (isSearching) {
      console.log('[首页] 搜索正在进行中，请稍候...');
      return;
    }
    
    if (!query || query.trim().length === 0) {
      console.warn('[首页] 搜索关键词为空');
      return;
    }
    
    isSearching = true;
    searchResults.showLoading();
    console.log('[首页] 开始搜索:', query);
    
    try {
      const response = await post('/search', { query });
      console.log('[首页] 搜索响应:', response);
      console.log('[首页] 响应数据:', response.data);
      console.log('[首页] 结果数量:', response.data?.results?.length);
      
      if (response.success && response.data) {
        const results = response.data.results || [];
        console.log('[首页] 准备渲染结果，数量:', results.length);
        if (results.length > 0) {
          console.log('[首页] 第一个结果:', results[0]);
        }
        const aiAnswer = response.data.aiAnswer || null;
        const aiAnswerAvailable = Boolean(response.data.aiAnswerAvailable) || Boolean(aiAnswer);

        searchResults.render(results, query, {
          showAiSection: aiAnswerAvailable,
          aiAnswerLoading: aiAnswerAvailable && !aiAnswer,
          aiAnswer,
        });

        if (aiAnswerAvailable && !aiAnswer) {
          searchResults.showAiLoading('正在生成回答...', query);
          fetchAiAnswer(query).catch(error => {
            console.error('[首页] AI 回答捕获到未处理的错误:', error);
          });
        }
        console.log('[首页] 渲染完成');
        
        // 滚动到搜索结果区域
        const resultsContainer = document.getElementById('searchResults');
        if (resultsContainer) {
          resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
          console.log('[首页] 已滚动到搜索结果');
        }
      } else {
        const errorMsg = response.message || '搜索失败，请稍后重试';
        console.warn('[首页] 搜索失败或无数据:', errorMsg);
        searchResults.showError(errorMsg);
      }
    } catch (error) {
      console.error('[首页] 搜索错误:', error);
      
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
    } finally {
      isSearching = false;
    }
  }

  // 搜索框事件监听
  searchInput.addEventListener('focus', () => {
    console.log('搜索框获得焦点');
  });

  searchInput.addEventListener('blur', () => {
    console.log('搜索框失去焦点');
  });

  // 搜索框回车事件 - 跳转到搜索结果页面
  searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const searchValue = searchInput.value.trim();
      if (searchValue) {
        // 跳转到搜索结果页面
        window.location.href = `/search.html?q=${encodeURIComponent(searchValue)}`;
      }
    }
  });

  // 搜索按钮点击事件 - 跳转到搜索结果页面
  searchBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    console.log('搜索按钮被点击');
    const searchValue = searchInput.value.trim();
    if (searchValue) {
      // 跳转到搜索结果页面
      window.location.href = `/search.html?q=${encodeURIComponent(searchValue)}`;
    } else {
      // 如果搜索框为空，让它获得焦点
      searchInput.focus();
    }
  });

  // 个人中心按钮点击事件
  if (userCenterBtn) {
    userCenterBtn.addEventListener('mousedown', () => {
    userCenterBtn.style.transform = 'scale(0.95)';
    });
    userCenterBtn.addEventListener('mouseup', () => {
      userCenterBtn.style.transform = '';
    });
    userCenterBtn.addEventListener('mouseleave', () => {
      userCenterBtn.style.transform = '';
  });
  }
}

function setupAiChatEntry() {
  const aiChatBtn = document.getElementById('aiChatBtn');
  if (!aiChatBtn) return;
  aiChatBtn.addEventListener('click', () => {
    window.location.href = '/chat.html';
  });
}

