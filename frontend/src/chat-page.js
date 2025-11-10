import './styles/chat.css';
import { get, post } from './utils/api.js';
import { isAuthenticated, getAuthHeaders, getAuthUser, clearAuth } from './utils/auth.js';

const state = {
  conversations: [],
  activeConversationId: null,
  messages: [],
  sending: false,
  pendingRetry: null,
};

const GROUP_LABELS = ['今天', '昨天', '7天内', '30天内', '更早'];

function $(selector) {
  return document.querySelector(selector);
}

function parseDate(value) {
  if (!value) return new Date();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function isYesterday(date, now) {
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameDay(date, yesterday);
}

function getGroupLabel(date) {
  const now = new Date();
  if (isSameDay(date, now)) return '今天';
  if (isYesterday(date, now)) return '昨天';
  const diffTime = now.getTime() - date.getTime();
  const diffDays = diffTime / (1000 * 60 * 60 * 24);
  if (diffDays < 7) return '7天内';
  if (diffDays < 30) return '30天内';
  return '更早';
}

function formatConversationTime(date) {
  const now = new Date();
  if (isSameDay(date, now)) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  if (isYesterday(date, now)) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatPreview(text = '') {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '暂无内容';
  return normalized.length > 24 ? `${normalized.slice(0, 24)}...` : normalized;
}

function escapeHtml(text = '') {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function ensureAuth() {
  const guard = $('#chatAuthGuard');
  const textarea = $('#chatInput');
  const sendBtn = $('.chat-send-btn');
  if (!isAuthenticated()) {
    guard?.classList.remove('hidden');
    textarea?.setAttribute('disabled', 'true');
    sendBtn?.setAttribute('disabled', 'true');
    return false;
  }
  guard?.classList.add('hidden');
  textarea?.removeAttribute('disabled');
  sendBtn?.removeAttribute('disabled');
  return true;
}

function applyUserInfo() {
  const info = $('#chatUserInfo');
  if (!info) return;
  const user = getAuthUser();
  if (user) {
    info.textContent = user.displayName ? `${user.displayName}（已登录）` : `${user.email}`;
  } else {
    info.textContent = '';
  }
}

function renderConversations() {
  const list = $('#chatConversationList');
  if (!list) return;

  if (!state.conversations.length) {
    list.innerHTML = '<p class="chat-empty">暂无对话</p>';
    list.scrollTop = 0;
    return;
  }

  const groups = {
    今天: [],
    昨天: [],
    '7天内': [],
    '30天内': [],
    更早: [],
  };

  const ordered = [...state.conversations];
  ordered.sort((a, b) => {
    const aDate = parseDate(a.updatedAt || a.createdAt);
    const bDate = parseDate(b.updatedAt || b.createdAt);
    return bDate.getTime() - aDate.getTime();
  });

  ordered.forEach((item) => {
    const timestamp = parseDate(item.updatedAt || item.createdAt);
    const groupLabel = getGroupLabel(timestamp);
    groups[groupLabel].push({
      ...item,
      timestamp,
      preview: formatPreview(item.lastMessage || ''),
      timeLabel: formatConversationTime(timestamp),
    });
  });

  const html = GROUP_LABELS.map((label) => {
    const items = groups[label];
    if (!items || !items.length) return '';
    const itemsHtml = items
      .map((item) => {
        const isActive = item.id === state.activeConversationId;
        return `
          <div class="chat-conversation-item${isActive ? ' active' : ''}" data-id="${item.id}">
            <span class="chat-conversation-title">${escapeHtml(item.title || `新建对话 ${item.id}`)}</span>
            <span class="chat-conversation-preview">${escapeHtml(item.preview)}</span>
            <span class="chat-conversation-time">${label} · ${escapeHtml(item.timeLabel)}</span>
          </div>
        `;
      })
      .join('');
    return `
      <div class="chat-conversation-group">
        <p class="chat-conversation-group-title">${label}</p>
        ${itemsHtml}
      </div>
    `;
  }).join('');

  list.innerHTML = html;
  list.scrollTop = 0;
}

function updateConversationPreview(conversationId, previewText, titleHint) {
  const index = state.conversations.findIndex((item) => item.id === conversationId);
  if (index === -1) {
    return false;
  }
  if (typeof previewText === 'string') {
    state.conversations[index].lastMessage = previewText;
  }
  if (titleHint && (!state.conversations[index].title || state.conversations[index].title === '')) {
    state.conversations[index].title = formatPreview(titleHint);
  }
  state.conversations[index].updatedAt = new Date().toISOString();
  state.conversations = [
    state.conversations[index],
    ...state.conversations.filter((item, idx) => idx !== index),
  ];
  renderConversations();
  return true;
}

function renderMessages() {
  const container = $('#chatMessages');
  if (!container) return;

  if (!state.messages.length) {
    container.innerHTML = `
      <div class="chat-placeholder">
        <h3>Hi，我是您的智能助手！</h3>
        <p>在左侧创建或选择对话，开始与钟台和交流。</p>
      </div>
    `;
    container.scrollTop = container.scrollHeight;
    return;
  }

  container.innerHTML = state.messages.map((message, index) => {
    const isUser = message.role === 'user';
    const bubbleClass = ['chat-bubble'];
    if (message.error) {
      bubbleClass.push('error');
    }
    if (message.loading) {
      bubbleClass.push('loading');
    }
    let bubbleContent = '';
    if (message.loading) {
      bubbleContent = `
        <div class="chat-loading">
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="chat-loading-text">正在生成回答...</span>
        </div>
      `;
    } else {
      const content = escapeHtml(message.content || '');
      bubbleContent = content.replace(/\n/g, '<br>');
    }

    let retryButton = '';
    if (message.error && message.canRetry) {
      retryButton = `<button class="chat-retry-btn" data-retry-index="${index}">重试</button>`;
    }

    return `
      <div class="chat-message ${isUser ? 'user' : 'assistant'}">
        <div class="chat-avatar">${escapeHtml(isUser ? '我' : '钟')}</div>
        <div class="${bubbleClass.join(' ')}">
          <div class="chat-bubble-content">${bubbleContent}</div>
          ${retryButton}
        </div>
      </div>
    `;
  }).join('');

  container.scrollTop = container.scrollHeight;
}

async function fetchConversations() {
  try {
    const response = await get('/chat/conversations', {
      headers: {
        ...getAuthHeaders(),
      },
    });
    if (response.success && Array.isArray(response.data)) {
      state.conversations = response.data.map((item) => ({
        ...item,
        updatedAt: item.updatedAt,
        createdAt: item.createdAt,
      }));
      renderConversations();
    }
  } catch (error) {
    console.warn('获取对话列表失败:', error);
  }
}

async function fetchMessages(conversationId) {
  try {
    const response = await get(`/chat/conversations/${conversationId}/messages`, {
      headers: {
        ...getAuthHeaders(),
      },
    });

    if (response.success && response.data) {
      state.activeConversationId = response.data.conversation.id;
      state.messages = (response.data.messages || []).map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        createdAt: message.createdAt,
      }));
      const conversationIndex = state.conversations.findIndex((item) => item.id === conversationId);
      if (conversationIndex >= 0) {
        const lastAssistant = [...state.messages].reverse().find((msg) => msg.role === 'assistant');
        state.conversations[conversationIndex].lastMessage = lastAssistant?.content || state.messages.slice(-1)[0]?.content || '';
        state.conversations[conversationIndex].updatedAt = response.data.conversation.updatedAt;
      }
      renderConversations();
      renderMessages();
    }
  } catch (error) {
    console.error('获取对话消息失败:', error);
  }
}

async function handleCreateConversation() {
  try {
    const response = await post('/chat/conversations', {}, {
      headers: {
        ...getAuthHeaders(),
      },
    });
    if (response.success && response.data?.id) {
      state.activeConversationId = response.data.id;
      state.messages = [];
      const nowIso = response.data.updatedAt || new Date().toISOString();
      state.conversations = [
        {
          id: response.data.id,
          title: response.data.title,
          lastMessage: '',
          createdAt: response.data.createdAt,
          updatedAt: nowIso,
        },
        ...state.conversations,
      ];
      renderConversations();
      renderMessages();
    }
  } catch (error) {
    console.error('创建对话失败:', error);
  }
}

async function resendLastMessage() {
  if (!state.pendingRetry) {
    return;
  }
  const { conversationId, content } = state.pendingRetry;
  state.pendingRetry = null;
  state.messages = state.messages.filter((msg) => msg.role !== 'assistant' || !msg.error);
  renderMessages();
  await handleSendMessageInternal(conversationId, content, true);
}

async function handleSendMessageInternal(explicitConversationId, explicitContent, isRetry = false) {
  if (state.sending) return;
  if (!ensureAuth()) return;

  const textarea = $('#chatInput');
  const status = $('#chatStatus');
  const sendBtn = $('.chat-send-btn');
  const content = typeof explicitContent === 'string'
    ? explicitContent
    : (textarea?.value?.trim() || '');

  if (!content) {
    if (!isRetry) {
      textarea?.focus();
    }
    return;
  }

  const conversationIdPreset = explicitConversationId ?? state.activeConversationId;

  const tempUserMessage = {
    id: `temp-user-${Date.now()}`,
    role: 'user',
    content,
  };

  const tempAssistantMessage = {
    id: `temp-assistant-${Date.now()}`,
    role: 'assistant',
    content: '正在生成回答...',
    loading: true,
  };

  if (!isRetry) {
    state.messages = [...state.messages, tempUserMessage, tempAssistantMessage];
  } else {
    state.messages = [...state.messages, tempAssistantMessage];
  }
  renderMessages();

  if (state.activeConversationId) {
    updateConversationPreview(state.activeConversationId, tempAssistantMessage.content, content);
  }

  state.sending = true;
  if (!isRetry && sendBtn) sendBtn.disabled = true;
  if (status) status.textContent = '正在生成回答，请稍候...';

  try {
    const response = await post('/chat/messages', {
      conversationId: conversationIdPreset,
      content,
    }, {
      headers: {
        ...getAuthHeaders(),
      },
    });

    if (response.success) {
      const conversationId = response.data?.conversationId || state.activeConversationId;
      if (conversationId) {
        state.activeConversationId = conversationId;
      }

      const newMessages = response.data?.messages || [];
      const baseMessages = state.messages.slice(0, Math.max(0, state.messages.length - (isRetry ? 1 : 2)));
      state.messages = baseMessages.concat(newMessages.map((msg) => ({ ...msg })));
      renderMessages();
      if (!isRetry && textarea) textarea.value = '';
      if (status) status.textContent = '';
      if (state.activeConversationId) {
        const assistantMessage = newMessages.find((msg) => msg.role === 'assistant');
        const previewText = assistantMessage?.content || newMessages.slice(-1)[0]?.content || content;
        updateConversationPreview(state.activeConversationId, previewText, content);
        await fetchConversations();
        updateConversationPreview(state.activeConversationId, previewText, content);
      } else {
        await fetchConversations();
      }
      state.pendingRetry = null;
    } else {
      handleSendError(content, response.message, response.data?.messages, response.data?.conversationId || conversationIdPreset);
    }
  } catch (error) {
    handleSendError(content, error.message, null, conversationIdPreset);
    if (status) {
      status.textContent = error.message || '发送失败，请检查网络后重试';
    }
  } finally {
    state.sending = false;
    if (!isRetry && sendBtn) sendBtn.disabled = false;
    if (status && status.textContent === '正在生成回答，请稍候...') {
      status.textContent = '';
    }
  }
}

function handleSendError(content, message, serverMessages, conversationId) {
  const messagesCopy = [...state.messages];
  if (messagesCopy.length && messagesCopy[messagesCopy.length - 1].loading) {
    messagesCopy.pop();
  }
  if (messagesCopy.length && messagesCopy[messagesCopy.length - 1].id?.startsWith('temp-user')) {
    messagesCopy.pop();
  }
  const appliedMessages = serverMessages && serverMessages.length
    ? serverMessages.map((msg) => ({ ...msg }))
    : [{ id: `user-${Date.now()}`, role: 'user', content }];
  const errorAssistant = {
    id: `error-assistant-${Date.now()}`,
    role: 'assistant',
    content: message || 'AI回复失败，请稍后重试',
    error: true,
    canRetry: true,
  };
  state.messages = messagesCopy.concat(appliedMessages, errorAssistant);
  renderMessages();
  state.pendingRetry = {
    conversationId,
    content,
  };
  if (state.activeConversationId) {
    updateConversationPreview(state.activeConversationId, errorAssistant.content, content);
  }
}

async function handleSendMessage(event) {
  event.preventDefault();
  await handleSendMessageInternal(undefined, undefined, false);
}

function bindEvents() {
  const list = $('#chatConversationList');
  if (list) {
    list.addEventListener('click', (event) => {
      const target = event.target.closest('[data-id]');
      if (!target) return;
      const conversationId = Number.parseInt(target.dataset.id, 10);
      if (!Number.isInteger(conversationId)) return;
      if (conversationId === state.activeConversationId) return;
      list.scrollTop = 0;
      fetchMessages(conversationId);
    });
  }

  const container = $('#chatMessages');
  container?.addEventListener('click', (event) => {
    const retryBtn = event.target.closest('[data-retry-index]');
    if (!retryBtn) return;
    const index = Number.parseInt(retryBtn.dataset.retryIndex, 10);
    if (!Number.isInteger(index)) return;
    if (!state.pendingRetry) return;
    resendLastMessage();
  });

  const form = $('#chatForm');
  form?.addEventListener('submit', handleSendMessage);

  const newBtn = $('#chatNewConversation');
  newBtn?.addEventListener('click', () => {
    if (!ensureAuth()) return;
    handleCreateConversation();
  });

  const logoutBtn = $('#chatLogoutBtn');
  logoutBtn?.addEventListener('click', () => {
    clearAuth();
    state.conversations = [];
    state.messages = [];
    state.activeConversationId = null;
    applyUserInfo();
    renderConversations();
    renderMessages();
    ensureAuth();
  });
}

async function init() {
  if (!ensureAuth()) {
    bindEvents();
    return;
  }

  applyUserInfo();
  bindEvents();
  await fetchConversations();
  if (state.conversations.length) {
    const firstId = state.conversations[0].id;
    await fetchMessages(firstId);
  } else {
    renderConversations();
    renderMessages();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}


