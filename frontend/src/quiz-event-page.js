import './style.css';
import './styles/quiz-event.css';

const EVENTS_API_PREFIX = '/api/quiz/events';
const SCOREBOARD_KEY = 'heritage-quiz-scoreboard';

const params = new URLSearchParams(window.location.search);
const eventId = params.get('eventId');
const username = (params.get('username') || '').trim();

if (!eventId || !username) {
  window.location.replace('/quiz.html');
}

const root = document.getElementById('quizEventApp');

const readScoreboard = () => {
  try {
    const raw = window.localStorage.getItem(SCOREBOARD_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_error) {
    return {};
  }
};

const writeScoreboard = (data) => {
  try {
    window.localStorage.setItem(SCOREBOARD_KEY, JSON.stringify(data));
  } catch (_error) {
    // ignore
  }
};

const formatDateTime = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
};

const renderScoreboard = (container, eventData) => {
  const scoreboard = readScoreboard()[eventData.id] || [];
  if (!scoreboard.length) {
    container.innerHTML = `<p class="quiz-empty-placeholder">还没有成绩，先去答题刷新榜单吧！</p>`;
    return;
  }

  const rows = scoreboard
    .slice(0, 10)
    .map(
      (item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${item.username}</td>
        <td>${item.score}</td>
        <td>${item.correct}/${item.total}</td>
        <td>${item.duration} 秒</td>
        <td>${item.date}</td>
      </tr>`,
    )
    .join('');

  container.innerHTML = `
    <h3 class="quiz-scoreboard-title">「${eventData.title}」排行榜</h3>
    <p class="quiz-scoreboard-desc">依据得分优先、耗时较少优先显示前十名成绩。</p>
    <table class="quiz-scoreboard-table">
      <thead>
        <tr>
          <th>名次</th>
          <th>昵称</th>
          <th>得分</th>
          <th>正确率</th>
          <th>耗时</th>
          <th>完成时间</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
};

const renderContact = (container, contact) => {
  if (!contact) {
    container.innerHTML = `<div class="quiz-contact-card">未提供赛事负责人的联系方式。如需帮助请联系平台管理员。</div>`;
    return;
  }
  container.innerHTML = `
    <div class="quiz-contact-card">
      <p>赛事负责人：${contact.name || '赛事组'}</p>
      <p>邮箱：${contact.email || '未提供'}</p>
      <p>联系电话：${contact.phone || '未提供'}</p>
      <p>如需申诉或反馈，请通过以上方式联系赛事负责人。</p>
    </div>
  `;
};

if (root) {
  root.innerHTML = `
    <div class="quiz-event-app">
      <div class="quiz-event-container">
        <header class="quiz-event-header">
          <div class="quiz-event-title-row">
            <h1 class="quiz-event-title" id="quizEventTitle">赛事加载中...</h1>
            <a class="quiz-event-back" href="/quiz.html">← 返回赛事中心</a>
          </div>
          <div class="quiz-event-meta" id="quizEventMeta">
            <span>参赛昵称：${username}</span>
          </div>
          <nav class="quiz-tabs">
            <button class="quiz-tab-button active" data-tab="answer">答题界面</button>
            <button class="quiz-tab-button" data-tab="score">排行榜</button>
            <button class="quiz-tab-button" data-tab="contact">联系赛事负责人</button>
          </nav>
        </header>
        <section class="quiz-tab-content active" data-content="answer" id="quizTabAnswer">
          <p class="quiz-empty-placeholder">题目加载中，请稍候...</p>
        </section>
        <section class="quiz-tab-content" data-content="score" id="quizTabScore">
          <p class="quiz-empty-placeholder">请选择“答题界面”完成答题后查看排行榜。</p>
        </section>
        <section class="quiz-tab-content" data-content="contact" id="quizTabContact">
          <p class="quiz-empty-placeholder">载入赛事信息中...</p>
        </section>
      </div>
    </div>
  `;

  const tabButtons = Array.from(document.querySelectorAll('.quiz-tab-button'));
  const tabContents = Array.from(document.querySelectorAll('.quiz-tab-content'));
  const answerTab = document.getElementById('quizTabAnswer');
  const scoreTab = document.getElementById('quizTabScore');
  const contactTab = document.getElementById('quizTabContact');
  const titleEl = document.getElementById('quizEventTitle');
  const metaEl = document.getElementById('quizEventMeta');

  let eventData = null;
  let questions = [];
  let answers = {};
  let startTime = null;
  let timerHandle = null;
  let currentIndex = 0;

  const setActiveTab = (tab) => {
    tabButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.tab === tab);
    });
    tabContents.forEach((section) => {
      section.classList.toggle('active', section.dataset.content === tab);
    });

    if (tab === 'score' && eventData) {
      renderScoreboard(scoreTab, eventData);
    } else if (tab === 'contact' && eventData) {
      renderContact(contactTab, eventData.contact);
    }
  };

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => {
      setActiveTab(button.dataset.tab);
    });
  });

  const updateMeta = (elapsed = 0) => {
    if (!eventData) return;
    metaEl.innerHTML = `
      <span>参赛昵称：${username}</span>
      <span>建议用时：${eventData.duration} 分钟</span>
      <span>达标分数线：${eventData.passingScore} 分</span>
      <span id="quizTimerDisplay">已用时：${elapsed} 秒</span>
    `;
  };

  const startTimer = () => {
    if (timerHandle) window.clearInterval(timerHandle);
    startTime = Date.now();
    updateMeta(0);
    timerHandle = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const timerEl = document.getElementById('quizTimerDisplay');
      if (timerEl) {
        timerEl.textContent = `已用时：${elapsed} 秒`;
      }
    }, 1000);
  };

  const stopTimer = () => {
    if (timerHandle) {
      window.clearInterval(timerHandle);
      timerHandle = null;
    }
  };

  const renderQuestion = (index) => {
    if (!questions.length) {
      answerTab.innerHTML = `<p class="quiz-empty-placeholder">该赛事暂无题目，请稍后再试。</p>`;
      return;
    }

    if (index >= questions.length) {
      renderSummary();
      return;
    }

    currentIndex = index;
    const question = questions[index];
    const userAnswer = answers[question.id] || [];

    const optionsHtml = question.options
      .map(
        (option) => `
        <label class="quiz-option">
          <input
            type="${question.type === 'multiple' ? 'checkbox' : 'radio'}"
            name="quizOption"
            value="${option.id}"
            ${userAnswer.includes(option.id) ? 'checked' : ''}
          />
          <span>${option.id}. ${option.label}</span>
        </label>
      `,
      )
      .join('');

    answerTab.innerHTML = `
      <div class="quiz-question-container">
        <div class="quiz-question-header">
          <span>第 ${index + 1} / ${questions.length} 题</span>
          <span id="quizTimerDisplay">已用时：0 秒</span>
        </div>
        <h3 class="quiz-question-title">${question.title}</h3>
        <div class="quiz-options">${optionsHtml}</div>
        <div class="quiz-action-row">
          <button class="quiz-btn" id="quizNextBtn">${index === questions.length - 1 ? '提交答卷' : '下一题'}</button>
        </div>
      </div>
    `;

    const optionsContainer = answerTab.querySelector('.quiz-options');
    optionsContainer.addEventListener('change', (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement)) return;
      const value = input.value;
      if (question.type === 'multiple') {
        const current = new Set(answers[question.id] || []);
        if (input.checked) {
          current.add(value);
        } else {
          current.delete(value);
        }
        answers[question.id] = Array.from(current);
      } else {
        answers[question.id] = [value];
      }
    });

    const nextBtn = document.getElementById('quizNextBtn');
    nextBtn.addEventListener('click', () => {
      renderQuestion(index + 1);
    });
  };

  const calculateScore = () =>
    questions.reduce((score, question) => {
      const user = answers[question.id] || [];
      const correct = Array.isArray(question.answer) ? question.answer : [question.answer];
      if (user.length === correct.length && user.every((value) => correct.includes(value))) {
        return score + 20;
      }
      return score;
    }, 0);

  const renderSummary = () => {
    stopTimer();
    const elapsed = startTime ? Math.floor((Date.now() - startTime) / 1000) : 0;
    const score = calculateScore();
    const correctCount = questions.filter((question) => {
      const user = answers[question.id] || [];
      const correct = Array.isArray(question.answer) ? question.answer : [question.answer];
      return user.length === correct.length && user.every((value) => correct.includes(value));
    }).length;

    answerTab.innerHTML = `
      <div class="quiz-result-summary">
        <h3>恭喜你，${username}，答题结束！</h3>
        <p>本次成绩：${score} 分，正确题数 ${correctCount} / ${questions.length}，耗时 ${elapsed} 秒。</p>
        <p>${score >= eventData.passingScore ? '成绩达标，继续保持！' : '还差一点点，建议多多复习后再战。'}</p>
        <div class="quiz-action-row">
          <button class="quiz-btn" id="quizRetryBtn">再答一次</button>
          <button class="quiz-btn secondary" id="quizBackBtn">返回赛事列表</button>
        </div>
      </div>
    `;

    const record = {
      username,
      score,
      correct: correctCount,
      total: questions.length,
      duration: elapsed,
      date: formatDateTime(new Date()),
    };

    const board = readScoreboard();
    const list = board[eventData.id] || [];
    list.push(record);
    list.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.duration - b.duration;
    });
    board[eventData.id] = list.slice(0, 20);
    writeScoreboard(board);

    const retryBtn = document.getElementById('quizRetryBtn');
    const backBtn = document.getElementById('quizBackBtn');
    retryBtn.addEventListener('click', () => {
      answers = {};
      startTimer();
      renderQuestion(0);
    });
    backBtn.addEventListener('click', () => {
      window.location.href = '/quiz.html';
    });
  };

  const init = async () => {
    try {
      const response = await fetch(`${EVENTS_API_PREFIX}/${eventId}`, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`赛事详情加载失败 ${response.status}`);
      }
      const payload = await response.json();
      eventData = payload?.data;
      if (!eventData) {
        throw new Error('赛事数据格式不正确');
      }
      questions = Array.isArray(eventData.questions) ? eventData.questions : [];
      document.title = `赛事答题 · ${eventData.title}`;
      titleEl.textContent = eventData.title;
      updateMeta(0);
      renderContact(contactTab, eventData.contact);
      startTimer();
      renderQuestion(0);
    } catch (error) {
      console.warn(error);
      answerTab.innerHTML = `<p class="quiz-empty-placeholder">赛事信息加载失败，请返回赛事中心重试。</p>`;
    }
  };

  init();
}

