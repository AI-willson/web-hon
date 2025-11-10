import './style.css';
import './styles/quiz-select.css';

const EVENTS_API = '/api/quiz/events';

const root = document.getElementById('quizSelectApp');
if (root) {
  root.innerHTML = `
    <div class="quiz-select-app">
      <div class="quiz-select-container">
        <header class="quiz-select-header">
          <h1 class="quiz-select-title">知识竞赛 · 赛事中心</h1>
          <a class="quiz-select-back" href="/heritage.html">← 返回传承页</a>
        </header>
        <p class="quiz-select-desc">
          精选多个主题赛事，既有红色文化的深度问答，也有国防科技的时事考题。请选择赛道，输入昵称后即可开启挑战！
        </p>
        <section id="quizSelectGridWrapper">
          <p class="quiz-select-empty">赛事信息加载中，请稍候...</p>
        </section>
        <section class="quiz-select-detail" id="quizSelectDetail">
          <div>
            <h2 id="quizDetailTitle">赛事详情</h2>
            <p id="quizDetailDesc">从上方列表选择一项赛事后即可查看简介和答题要求。</p>
            <p id="quizDetailHint" class="quiz-select-hint"></p>
          </div>
          <div class="quiz-select-form">
            <input id="quizSelectUsername" type="text" placeholder="请输入参赛昵称（必填）" />
            <button id="quizSelectStartBtn" type="button" disabled>开始竞赛</button>
          </div>
        </section>
      </div>
    </div>
  `;

  const gridWrapper = document.getElementById('quizSelectGridWrapper');
  const detailTitle = document.getElementById('quizDetailTitle');
  const detailDesc = document.getElementById('quizDetailDesc');
  const detailHint = document.getElementById('quizDetailHint');
  const usernameInput = document.getElementById('quizSelectUsername');
  const startBtn = document.getElementById('quizSelectStartBtn');

  let events = [];
  let selectedEventId = null;

  const renderEvents = () => {
    if (!events.length) {
      gridWrapper.innerHTML = `<p class="quiz-select-empty">暂未发布赛事，敬请期待。</p>`;
      return;
    }

    const cards = events
      .map(
        (event) => `
        <article class="quiz-select-card ${event.id === selectedEventId ? 'active' : ''}" data-id="${event.id}">
          <h3>${event.title}</h3>
          <p>${event.description}</p>
          <div class="quiz-select-meta">
            <span>建议答题时间约 ${event.duration} 分钟</span>
            <span>达标分数线 ${event.passingScore} 分</span>
          </div>
          ${
            event.contact
              ? `<p class="quiz-select-hint">联系人：${event.contact.name || '赛事组'} ${
                  event.contact.email ? `｜ ${event.contact.email}` : ''
                }</p>`
              : ''
          }
        </article>
      `,
      )
      .join('');

    gridWrapper.innerHTML = `<div class="quiz-select-grid">${cards}</div>`;
  };

  const updateDetail = () => {
    if (!selectedEventId) {
      detailTitle.textContent = '赛事详情';
      detailDesc.textContent = '从上方列表选择一项赛事后即可查看简介和答题要求。';
      detailHint.textContent = '';
      startBtn.disabled = true;
      return;
    }

    const event = events.find((item) => item.id === selectedEventId);
    if (!event) {
      startBtn.disabled = true;
      return;
    }
    detailTitle.textContent = `「${event.title}」`;
    detailDesc.textContent = event.description;
    detailHint.textContent = `建议用时约 ${event.duration} 分钟 ｜ 通过分数线 ${event.passingScore} 分`;
    startBtn.disabled = !usernameInput.value.trim();
  };

  const attachHandlers = () => {
    gridWrapper.addEventListener('click', (event) => {
      const card = event.target.closest('.quiz-select-card');
      if (!card) return;
      selectedEventId = card.dataset.id;
      renderEvents();
      updateDetail();
    });

    usernameInput.addEventListener('input', () => {
      if (!selectedEventId) return;
      startBtn.disabled = !usernameInput.value.trim();
    });

    startBtn.addEventListener('click', () => {
      if (!selectedEventId || !usernameInput.value.trim()) return;
      const params = new URLSearchParams({
        eventId: selectedEventId,
        username: usernameInput.value.trim(),
      });
      window.location.href = `/quiz-event.html?${params.toString()}`;
    });
  };

  const init = async () => {
    try {
      const response = await fetch(EVENTS_API, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`加载赛事失败 ${response.status}`);
      }
      const payload = await response.json();
      events = Array.isArray(payload?.data) ? payload.data : [];
      renderEvents();
      updateDetail();
    } catch (error) {
      console.warn(error);
      gridWrapper.innerHTML = `<p class="quiz-select-empty">赛事数据加载失败，请稍后刷新。</p>`;
    }
  };

  attachHandlers();
  init();
}

