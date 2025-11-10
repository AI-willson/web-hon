import './style.css';
import './styles/heritage.css';
import './styles/search.css';
import { post, get } from './utils/api.js';
import { saveAuth, getAuthUser, clearAuth, isAuthenticated, getAuthHeaders } from './utils/auth.js';

async function loadHeritagePromo() {
  try {
    const response = await fetch('/heritage.json');
    if (!response.ok) {
      throw new Error('无法加载宣传素材');
    }
    return await response.json();
  } catch (error) {
    console.warn(error);
    return [];
  }
}

function createAppShell() {
  const app = document.getElementById('heritageApp');
  if (!app) return null;
  app.innerHTML = `
    <div class="heritage-app">
      <header class="heritage-header">
        <div class="header-container">
          <a class="back-home-link" href="/" title="返回首页">← 返回首页</a>
          <div class="search-container">
            <input type="text" class="search-input" placeholder="搜索..." id="searchInput" />
            <button class="search-btn" id="searchBtn" type="button" title="搜索">
              <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.35-4.35"></path>
              </svg>
            </button>
          </div>
          <div class="header-actions">
            <button class="ai-chat-btn" id="aiChatBtn" title="AI对话">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"></path>
              </svg>
              <span>AI对话</span>
            </button>
            <button class="user-center-btn" id="userCenterBtn" title="个人中心">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            </button>
          </div>
        </div>
      </header>
      <main class="heritage-main">
        <section class="heritage-banner">
          <div class="heritage-slider"></div>
          <div class="heritage-controls" id="heritageDots"></div>
        </section>
      </main>
    </div>
  `;
  return app;
}

function setupSlider(slides) {
  const sliderRoot = document.querySelector('.heritage-slider');
  const dotsRoot = document.getElementById('heritageDots');
  if (!sliderRoot || !dotsRoot || !slides.length) return;

  sliderRoot.innerHTML = slides.map((slide, index) => `
    <div class="heritage-slide ${index === 0 ? 'active' : ''}" data-index="${index}">
      <img src="${slide.image}" alt="${slide.headline}">
      <div class="heritage-caption">
        <h3>${slide.headline}</h3>
        <p>${slide.subtext || ''}</p>
      </div>
    </div>
  `).join('');

  dotsRoot.innerHTML = slides.map((_, index) => `
    <button class="heritage-dot ${index === 0 ? 'active' : ''}" data-index="${index}"></button>
  `).join('');

  let activeIndex = 0;
  const switchSlide = (nextIndex) => {
    const slidesEl = document.querySelectorAll('.heritage-slide');
    const dotsEl = document.querySelectorAll('.heritage-dot');
    slidesEl.forEach((el) => el.classList.remove('active'));
    dotsEl.forEach((el) => el.classList.remove('active'));
    const realIndex = (nextIndex % slides.length + slides.length) % slides.length;
    slidesEl[realIndex]?.classList.add('active');
    dotsEl[realIndex]?.classList.add('active');
    activeIndex = realIndex;
  };

  dotsRoot.addEventListener('click', (event) => {
    const target = event.target.closest('[data-index]');
    if (!target) return;
    const index = Number.parseInt(target.dataset.index, 10);
    if (Number.isInteger(index)) {
      switchSlide(index);
    }
  });

  setInterval(() => {
    switchSlide(activeIndex + 1);
  }, 5000);
}

function redirectToSearch(value) {
  if (!value) return;
  const params = new URLSearchParams({
    q: value,
    from: 'heritage',
  });
  window.location.href = `/search.html?${params.toString()}`;
}

function setupCommonFeatures(container) {
  const userCenterBtn = container.querySelector('#userCenterBtn');
  const heritageChatBtn = container.querySelector('#aiChatBtn');
  const searchInput = container.querySelector('#searchInput');
  const searchBtn = container.querySelector('#searchBtn');

  if (searchInput) {
    searchInput.addEventListener('keypress', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        redirectToSearch(searchInput.value.trim());
      }
    });
  }

  if (searchBtn) {
    searchBtn.addEventListener('click', () => {
      redirectToSearch(searchInput?.value.trim());
    });
  }

  if (heritageChatBtn) {
    heritageChatBtn.addEventListener('click', () => {
      const params = new URLSearchParams({ from: 'heritage' });
      window.location.href = `/chat.html?${params.toString()}`;
    });
  }

  if (userCenterBtn) {
    setupAuthUI(userCenterBtn);
  }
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
    tabButtons.forEach((button) => button.classList.remove('active'));
    if (profileEmail) {
      profileEmail.textContent = user.email || '';
    }
    if (profileDisplayName) {
      profileDisplayName.textContent = user.displayName || user.display_name || '未设置';
    }
    setAuthFeedback('');
  }

  function openAuthModal(mode = 'login') {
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
      }
    } catch (error) {
      console.warn('获取用户信息失败:', error);
      clearAuth();
      currentUser = null;
      profileLoaded = false;
      updateUserCenterButton(null);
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

async function init() {
  const shell = createAppShell();
  if (!shell) return;

  const slides = await loadHeritagePromo();
  setupSlider(slides);

  setupCommonFeatures(shell);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
