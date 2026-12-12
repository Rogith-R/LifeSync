/**
 * LifeSync - AI Assistant
 * Talks to the real backend AI endpoint (/api/assistant). There is no
 * rule-based fallback: if the service is unavailable the user sees an error.
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Notify } = APP;

  const API = 'api/assistant';
  const API_STATUS = 'api/assistant/status';
  const MAX_HISTORY = 20;
  const REQUEST_TIMEOUT_MS = 45000;

  const TASK_PRIORITIES = ['high', 'medium', 'low'];
  const TASK_CATEGORIES = ['Work', 'Personal', 'Health', 'Learning', 'Finance'];
  const HABIT_ICONS = ['water', 'fitness', 'read', 'mind', 'sleep', 'nutrition', 'journal', 'health', 'focus', 'home'];
  const HABIT_COLORS = {
    water: '#22d3ee', fitness: '#34d399', read: '#7c5cff', mind: '#fbbf24',
    sleep: '#7dd3fc', nutrition: '#4ade80', journal: '#a78bfa',
    health: '#f472b6', focus: '#60a5fa', home: '#5eead4'
  };
  const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment', 'Education', 'Salary', 'Freelance', 'Other'];

  let messages = [];
  let pending = false;
  let openedOnce = false;
  let statusState = 'checking';
  let statusChecked = false;
  let statusModel = '';
  let requestToken = 0;
  let abortController = null;

  function $(id) { return document.getElementById(id); }

  function init() {
    const fab = $('assistantFab');
    const panel = $('assistantPanel');
    const close = $('assistantClose');
    const reset = $('assistantReset');
    const form = $('assistantForm');
    const input = $('assistantInput');
    const suggestions = $('assistantSuggestions');
    const messagesEl = $('assistantMessages');
    const statusEl = $('assistantStatusText');
    if (!fab || !panel || !form || !input) return;

    fab.addEventListener('click', () => {
      const isOpen = panel.classList.toggle('show');
      fab.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) {
        if (!openedOnce) {
          openedOnce = true;
          ensureGreeting();
        }
        renderMessages();
        if (!statusChecked) checkStatus();
        setTimeout(() => input.focus(), 100);
      }
    });

    close.addEventListener('click', () => {
      panel.classList.remove('show');
      fab.setAttribute('aria-expanded', 'false');
    });

    reset.addEventListener('click', () => {
      if (pending) {
        requestToken += 1;
        if (abortController) abortController.abort();
        pending = false;
        abortController = null;
        setSendingUI(false);
      }
      messages = [];
      seedGreeting();
      renderMessages();
      input.value = '';
      autoGrow();
      input.focus();
      Notify.toast({ title: 'New conversation', message: 'The assistant conversation was cleared.', icon: '↻' });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      handleSend();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!pending) handleSend();
      }
    });
    input.addEventListener('input', autoGrow);

    suggestions.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-prompt]');
      if (!chip || pending) return;
      input.value = chip.getAttribute('data-prompt') || '';
      handleSend();
    });

    if (messagesEl) {
      messagesEl.addEventListener('click', (e) => {
        const retry = e.target.closest('[data-assistant-retry]');
        if (retry) {
          retryLast();
          return;
        }
        const btn = e.target.closest('[data-action-do]');
        if (!btn) return;
        handleActionButton(btn);
      });
      messagesEl.addEventListener('submit', (e) => {
        const formEl = e.target.closest('.assistant-action-form');
        if (!formEl) return;
        e.preventDefault();
        const card = formEl.closest('[data-msg-index]');
        if (!card) return;
        saveActionEdits(card, formEl);
      });
    }

    if (statusEl) {
      statusEl.addEventListener('click', () => {
        if (pending) return;
        statusChecked = false;
        checkStatus();
      });
    }

    document.addEventListener('click', (e) => {
      if (!panel.classList.contains('show')) return;
      if (panel.contains(e.target) || fab.contains(e.target)) return;
      if (document.querySelector('.modal-overlay.show')) return;
      panel.classList.remove('show');
      fab.setAttribute('aria-expanded', 'false');
    });

    setStatus('checking');
    checkStatus();
  }

  /* -------------------- Status -------------------- */
  function setStatus(state, detail) {
    statusState = state;
    if (detail !== undefined) statusModel = detail || '';
    const dot = $('assistantStatusDot');
    const text = $('assistantStatusText');
    if (dot) dot.className = 'status-dot ' + state;
    if (!text) return;
    if (state === 'ready') text.textContent = 'AI ready' + (statusModel ? ' · ' + statusModel : '');
    else if (state === 'unconfigured') text.textContent = 'AI not configured — add AI_API_KEY';
    else if (state === 'offline') text.textContent = 'AI server unavailable — click to retry';
    else text.textContent = 'Checking AI connection…';
  }

  async function checkStatus() {
    setStatus('checking');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(API_STATUS, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Status request failed');
      if (data.configured) setStatus('ready', data.model || '');
      else setStatus('unconfigured');
      statusChecked = true;
      refreshGreeting();
    } catch (_) {
      setStatus('offline');
      statusChecked = true;
      refreshGreeting();
    } finally {
      clearTimeout(timer);
    }
  }

  // Keep the first-run greeting accurate if the connection check resolves after
  // the panel was opened (it may start as "checking").
  function refreshGreeting() {
    if (messages.length === 1 && messages[0].local && messages[0].role === 'assistant' && !messages[0].loading) {
      messages[0].text = greetingText();
      const panel = $('assistantPanel');
      if (panel && panel.classList.contains('show')) renderMessages();
    }
  }

  function greetingText() {
    const name = (Store.state.profile && Store.state.profile.name) || 'there';
    if (statusState === 'ready') {
      return `Hi ${name}. I'm connected to your live LifeSync data. Ask me what to do next, how your day is going, or about your spending, habits and goals. I can also prepare a task, habit, goal or transaction — you confirm before anything is saved.`;
    }
    if (statusState === 'unconfigured') {
      return `Hi ${name}. The assistant needs an AI key on the server before it can answer. Add AI_API_KEY to the .env file next to server.js, restart the server, then click the status line above to reconnect. Messages are never simulated.`;
    }
    if (statusState === 'offline') {
      return `Hi ${name}. I can't reach the LifeSync server right now. Start it with "npm start", then click the status line above to retry.`;
    }
    return `Hi ${name}. I'm checking the AI connection. Your messages are only sent to a real AI service — if it's unavailable you'll see an error rather than a simulated reply.`;
  }

  function seedGreeting() {
    messages.push({
      role: 'assistant',
      text: greetingText(),
      time: new Date().toISOString(),
      local: true
    });
  }

  function ensureGreeting() {
    if (!messages.length) seedGreeting();
  }

  /* -------------------- Sending -------------------- */
  function autoGrow() {
    const input = $('assistantInput');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(120, Math.max(44, input.scrollHeight)) + 'px';
  }

  function handleSend() {
    if (pending) return;
    const input = $('assistantInput');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;

    const previousUser = messages.slice().reverse().find(m => m.role === 'user');
    if (previousUser && previousUser.text === text && Date.now() - (previousUser.sentAt || 0) < 1500) {
      return;
    }

    messages.push({
      role: 'user',
      text: text.slice(0, 4000),
      time: new Date().toISOString(),
      sentAt: Date.now()
    });
    input.value = '';
    input.style.height = '';
    renderMessages();
    requestAI();
  }

  function retryLast() {
    if (pending) return;
    const lastUser = messages.slice().reverse().find(m => m.role === 'user');
    if (!lastUser) return;
    messages = messages.filter(m => m.role !== 'error');
    renderMessages();
    requestAI();
  }

  async function requestAI() {
    const history = messages
      .filter(m => !m.local && (m.role === 'user' || m.role === 'assistant') && m.text)
      .slice(-MAX_HISTORY)
      .map(m => ({ role: m.role, text: m.text }));

    if (!history.length || history[history.length - 1].role !== 'user') return;

    const token = ++requestToken;
    pending = true;
    setSendingUI(true);
    const loading = { role: 'assistant', loading: true, local: true, time: new Date().toISOString() };
    messages.push(loading);
    renderMessages();

    const controller = new AbortController();
    abortController = controller;
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          messages: history,
          context: APP.buildAIContext ? APP.buildAIContext() : {}
        }),
        signal: controller.signal
      });

      let data = {};
      try { data = await response.json(); } catch (_) { data = {}; }
      if (token !== requestToken) return;

      if (!response.ok) {
        const err = new Error(data.error || `The AI service returned HTTP ${response.status}.`);
        err.code = data.code || '';
        throw err;
      }

      removeLoading();
      messages.push({
        role: 'assistant',
        text: String(data.message || '').trim() || 'I prepared that action. Review it below and confirm if you want to apply it.',
        time: new Date().toISOString(),
        actions: Array.isArray(data.actions) ? data.actions.map(normalizeAction).filter(Boolean) : []
      });
      if (statusState !== 'ready') setStatus('ready', data.model || statusModel);
    } catch (err) {
      if (token !== requestToken) return;
      removeLoading();
      const friendly = friendlyError(err);
      if (friendly.code === 'AI_NOT_CONFIGURED') setStatus('unconfigured');
      if (friendly.code === 'AI_OFFLINE') setStatus('offline');
      messages.push({
        role: 'error',
        text: friendly.text,
        code: friendly.code,
        time: new Date().toISOString(),
        retryable: true
      });
    } finally {
      clearTimeout(timer);
      if (token === requestToken) {
        removeLoading();
        pending = false;
        abortController = null;
        setSendingUI(false);
        renderMessages();
      }
    }
  }

  function friendlyError(err) {
    const code = (err && err.code) || '';
    if (code === 'AI_NOT_CONFIGURED') {
      return {
        code,
        text: 'The AI assistant is not configured yet. Add AI_API_KEY to the .env file next to server.js and restart the server. The app will never fake a reply.'
      };
    }
    if (code === 'AI_TIMEOUT') {
      return { code, text: 'The AI request timed out. Try a shorter question, or ask again in a moment.' };
    }
    if (code === 'AI_AUTH_ERROR') {
      return { code, text: 'The AI provider rejected the API key. Check AI_API_KEY in .env and restart the server.' };
    }
    if (code === 'AI_RATE_LIMIT') {
      return { code, text: 'The AI provider is rate-limiting requests. Wait a moment, then try again.' };
    }
    if (code === 'AI_UNAVAILABLE') {
      return {
        code,
        text: 'The AI provider is unreachable. The LifeSync server is running, but it cannot connect to the AI service. Check AI_BASE_URL and your network, then retry.'
      };
    }
    if (code === 'AI_PROVIDER_ERROR' || code === 'AI_BAD_RESPONSE') {
      return { code, text: (err && err.message) || 'The AI service returned an error. Check AI_MODEL and AI_BASE_URL.' };
    }
    if (err && err.name === 'AbortError') {
      return { code: 'AI_TIMEOUT', text: 'The AI request was cancelled or timed out. Try again.' };
    }
    if (err instanceof TypeError) {
      return {
        code: 'AI_OFFLINE',
        text: 'I can\u2019t reach the LifeSync server. Make sure it is running with "npm start" and that you opened the app from that server, then retry.'
      };
    }
    return { code: code || 'AI_ERROR', text: (err && err.message) || 'The AI request failed. Please try again.' };
  }

  function removeLoading() {
    if (messages.length && messages[messages.length - 1].loading) messages.pop();
  }

  function setSendingUI(sending) {
    const panel = $('assistantPanel');
    const send = $('assistantSend');
    const input = $('assistantInput');
    if (panel) panel.classList.toggle('is-sending', sending);
    if (send) {
      send.disabled = sending;
      send.classList.toggle('loading', sending);
    }
    if (input) input.setAttribute('aria-busy', String(sending));
  }

  /* -------------------- Rendering -------------------- */
  function renderMessages() {
    const el = $('assistantMessages');
    if (!el) return;

    el.innerHTML = messages.map((m, mi) => {
      if (m.loading) {
        return `
          <div class="assistant-msg" aria-live="polite">
            <div class="assistant-msg-avatar">LS</div>
            <div>
              <div class="assistant-bubble assistant-typing"><span></span><span></span><span></span></div>
              <div class="assistant-time">Thinking…</div>
            </div>
          </div>`;
      }

      if (m.role === 'error') {
        return `
          <div class="assistant-msg assistant-msg-error" role="alert">
            <div class="assistant-msg-avatar">!</div>
            <div>
              <div class="assistant-bubble">${formatMessage(m.text)}</div>
              <div class="assistant-time">
                ${m.retryable ? '<button class="assistant-retry" data-assistant-retry>Retry</button>' : ''}
                ${formatTime(m.time)}
              </div>
            </div>
          </div>`;
      }

      const isUser = m.role === 'user';
      const actions = !isUser && Array.isArray(m.actions) && m.actions.length
        ? `<div class="assistant-actions">${m.actions.map((action, ai) => renderAction(action, mi, ai)).join('')}</div>`
        : '';
      return `
        <div class="assistant-msg ${isUser ? 'user' : ''}">
          <div class="assistant-msg-avatar">${isUser ? 'U' : 'LS'}</div>
          <div class="assistant-msg-body">
            <div class="assistant-bubble">${formatMessage(m.text)}</div>
            ${actions}
            <div class="assistant-time">${formatTime(m.time)}</div>
          </div>
        </div>`;
    }).join('');

    el.scrollTop = el.scrollHeight;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  function formatMessage(text) {
    const escaped = inlineFormat(Utils.escapeHTML(text || ''));
    const lines = escaped.split('\n');
    let html = '';
    let inList = false;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (/^[-*]\s+/.test(trimmed)) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + trimmed.replace(/^[-*]\s+/, '') + '</li>';
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        if (trimmed !== '') html += '<p>' + trimmed + '</p>';
      }
    }
    if (inList) html += '</ul>';
    return html || '<p>…</p>';
  }

  function inlineFormat(text) {
    return text
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function actionLabel(action) {
    switch (action.type) {
      case 'create_task': return 'New task';
      case 'create_habit': return 'New habit';
      case 'create_goal': return 'New goal';
      case 'create_expense': return action.entryType === 'income' ? 'New income' : 'New expense';
      case 'complete_task': return 'Complete task';
      case 'update_goal': return 'Update goal';
      default: return 'Action';
    }
  }

  function actionTitle(action) {
    return action.title || action.name || 'Untitled';
  }

  function actionMeta(action) {
    switch (action.type) {
      case 'create_task':
        return [action.priority ? Utils.capitalize(action.priority) + ' priority' : '', action.category || '', action.dueDate ? 'Due ' + Utils.formatDate(action.dueDate, { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ');
      case 'create_habit':
        return 'Daily habit';
      case 'create_goal':
        return [action.targetDate ? 'Target ' + Utils.formatDate(action.targetDate, { month: 'short', day: 'numeric' }) : 'No target date', (Number(action.progress) || 0) + '% progress'].join(' · ');
      case 'create_expense':
        return [action.entryType === 'income' ? 'Income' : 'Expense', Utils.formatCurrency(action.amount), action.category || 'Other', action.date ? Utils.formatDate(action.date, { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ');
      case 'complete_task':
        return 'Mark as completed';
      case 'update_goal':
        return 'Set progress to ' + (Number(action.progress) || 0) + '%';
      default:
        return '';
    }
  }

  function renderAction(action, msgIndex, actionIndex) {
    const state = action._state || 'pending';
    const type = action.type;
    const canEdit = type === 'create_task' || type === 'create_habit' || type === 'create_goal' || type === 'create_expense';
    const badge = state === 'applied' ? 'Applied' : state === 'rejected' ? 'Dismissed' : state === 'editing' ? 'Editing' : 'Needs confirmation';
    const body = state === 'editing'
      ? renderActionForm(action, msgIndex, actionIndex)
      : `<p class="assistant-action-title">${Utils.escapeHTML(actionTitle(action))}</p>
         <p class="assistant-action-meta">${Utils.escapeHTML(actionMeta(action))}</p>`;
    const footer = state === 'applied'
      ? '<span class="assistant-action-done">Added to LifeSync</span>'
      : state === 'rejected'
        ? '<span class="assistant-action-done muted">Dismissed — nothing was saved</span>'
        : state === 'editing'
          ? `<div class="assistant-action-buttons">
              <button class="assistant-action-btn primary" type="submit" form="action-form-${msgIndex}-${actionIndex}">Save draft</button>
              <button class="assistant-action-btn" data-action-do="cancel" data-msg="${msgIndex}" data-action="${actionIndex}">Cancel</button>
            </div>`
          : `<div class="assistant-action-buttons">
              <button class="assistant-action-btn primary" data-action-do="apply" data-msg="${msgIndex}" data-action="${actionIndex}">Confirm</button>
              ${canEdit ? `<button class="assistant-action-btn" data-action-do="edit" data-msg="${msgIndex}" data-action="${actionIndex}">Edit</button>` : ''}
              <button class="assistant-action-btn ghost" data-action-do="reject" data-msg="${msgIndex}" data-action="${actionIndex}">Reject</button>
            </div>`;

    return `
      <div class="assistant-action ${state}" data-msg-index="${msgIndex}" data-action-index="${actionIndex}">
        <div class="assistant-action-head">
          <span class="assistant-action-type">${Utils.escapeHTML(actionLabel(action))}</span>
          <span class="assistant-action-badge">${badge}</span>
        </div>
        ${body}
        ${action._error ? `<p class="assistant-action-error">${Utils.escapeHTML(action._error)}</p>` : ''}
        ${footer}
      </div>`;
  }

  function renderActionForm(action, msgIndex, actionIndex) {
    const formId = 'action-form-' + msgIndex + '-' + actionIndex;
    if (action.type === 'create_task') {
      return `<form class="assistant-action-form" id="${formId}">
        ${textField('title', 'Title', action.title || '', true)}
        ${textareaField('description', 'Description', action.description || '')}
        <div class="assistant-action-row">
          ${selectField('priority', 'Priority', action.priority || 'medium', TASK_PRIORITIES, true)}
          ${selectField('category', 'Category', action.category || 'Personal', TASK_CATEGORIES, true)}
        </div>
        ${dateField('dueDate', 'Due date', action.dueDate || '')}
      </form>`;
    }
    if (action.type === 'create_habit') {
      return `<form class="assistant-action-form" id="${formId}">
        ${textField('name', 'Habit name', action.name || '', true)}
        ${iconField(action.icon || 'focus')}
      </form>`;
    }
    if (action.type === 'create_goal') {
      return `<form class="assistant-action-form" id="${formId}">
        ${textField('title', 'Goal title', action.title || '', true)}
        ${textareaField('description', 'Description', action.description || '')}
        ${dateField('targetDate', 'Target date', action.targetDate || '')}
        ${numberField('progress', 'Progress %', action.progress || 0, 0, 100)}
      </form>`;
    }
    return `<form class="assistant-action-form" id="${formId}">
      <div class="assistant-action-row">
        ${selectField('entryType', 'Type', action.entryType || 'expense', ['expense', 'income'], true)}
        ${numberField('amount', 'Amount', action.amount || 0, 0.01, 100000000)}
      </div>
      <div class="assistant-action-row">
        ${selectField('category', 'Category', action.category || 'Other', EXPENSE_CATEGORIES, true)}
        ${dateField('date', 'Date', action.date || Utils.todayISO())}
      </div>
      ${textField('note', 'Note', action.note || '')}
    </form>`;
  }

  function textField(name, label, value, required) {
    return `<label class="assistant-action-field"><span>${label}</span><input type="text" name="${name}" value="${Utils.escapeHTML(value)}" ${required ? 'required' : ''} maxlength="300"></label>`;
  }
  function textareaField(name, label, value) {
    return `<label class="assistant-action-field"><span>${label}</span><textarea name="${name}" rows="2" maxlength="300">${Utils.escapeHTML(value)}</textarea></label>`;
  }
  function numberField(name, label, value, min, max) {
    return `<label class="assistant-action-field"><span>${label}</span><input type="number" name="${name}" value="${Utils.escapeHTML(value)}" min="${min}" max="${max}" step="any" required></label>`;
  }
  function dateField(name, label, value) {
    return `<label class="assistant-action-field"><span>${label}</span><input type="date" name="${name}" value="${Utils.escapeHTML(value)}"></label>`;
  }
  function selectField(name, label, value, options, required) {
    return `<label class="assistant-action-field"><span>${label}</span><select name="${name}" ${required ? 'required' : ''}>${options.map(option => `<option value="${Utils.escapeHTML(option)}" ${option === value ? 'selected' : ''}>${Utils.escapeHTML(Utils.capitalize(option))}</option>`).join('')}</select></label>`;
  }
  function iconField(value) {
    return `<label class="assistant-action-field"><span>Icon</span><select name="icon">${HABIT_ICONS.map(icon => `<option value="${icon}" ${icon === value ? 'selected' : ''}>${Utils.capitalize(icon)}</option>`).join('')}</select></label>`;
  }

  /* -------------------- Action handling -------------------- */
  function normalizeAction(raw) {
    if (!raw || typeof raw.type !== 'string') return null;
    const action = Object.assign({}, raw, { _state: 'pending', _error: '' });
    if (action.type === 'create_task') {
      if (!action.title) return null;
      action.priority = TASK_PRIORITIES.includes(action.priority) ? action.priority : 'medium';
      action.category = TASK_CATEGORIES.includes(action.category) ? action.category : 'Personal';
      action.dueDate = validDate(action.dueDate) ? action.dueDate : '';
    } else if (action.type === 'create_habit') {
      if (!action.name) return null;
      action.icon = HABIT_ICONS.includes(action.icon) ? action.icon : 'focus';
    } else if (action.type === 'create_goal') {
      if (!action.title) return null;
      action.progress = Utils.clamp(Math.round(Number(action.progress) || 0), 0, 100);
      action.targetDate = validDate(action.targetDate) ? action.targetDate : '';
    } else if (action.type === 'create_expense') {
      action.entryType = action.entryType === 'income' ? 'income' : 'expense';
      action.amount = Math.round((Number(action.amount) || 0) * 100) / 100;
      action.category = EXPENSE_CATEGORIES.includes(action.category) ? action.category : 'Other';
      action.date = validDate(action.date) ? action.date : Utils.todayISO();
      if (!action.amount || action.amount <= 0) return null;
    } else if (action.type === 'complete_task' || action.type === 'update_goal') {
      if (!action.taskId && !action.title && !action.goalId) return null;
      if (action.type === 'update_goal') action.progress = Utils.clamp(Math.round(Number(action.progress) || 0), 0, 100);
    } else {
      return null;
    }
    return action;
  }

  function validDate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function getAction(card) {
    const mi = Number(card.getAttribute('data-msg-index'));
    const ai = Number(card.getAttribute('data-action-index'));
    const message = messages[mi];
    if (!message || !Array.isArray(message.actions) || !message.actions[ai]) return null;
    return { action: message.actions[ai], mi, ai };
  }

  function handleActionButton(btn) {
    const card = btn.closest('[data-msg-index]');
    if (!card) return;
    const found = getAction(card);
    if (!found) return;
    const { action } = found;
    const doWhat = btn.getAttribute('data-action-do');

    if (doWhat === 'edit') {
      action._state = 'editing';
      action._error = '';
      renderMessages();
      return;
    }
    if (doWhat === 'cancel') {
      action._state = 'pending';
      action._error = '';
      renderMessages();
      return;
    }
    if (doWhat === 'reject') {
      action._state = 'rejected';
      action._error = '';
      renderMessages();
      return;
    }
    if (doWhat === 'apply') {
      const result = applyAction(action);
      if (!result.ok) {
        action._state = 'pending';
        action._error = result.error || 'That action could not be applied.';
        renderMessages();
        return;
      }
      action._state = 'applied';
      action._error = '';
      renderMessages();
      Notify.toast({ title: result.title || 'Saved', message: result.message || 'Your LifeSync data was updated.', icon: '✓' });
    }
  }

  function saveActionEdits(card, formEl) {
    const found = getAction(card);
    if (!found) return;
    const action = found.action;
    const data = new FormData(formEl);
    const value = (key) => String(data.get(key) == null ? '' : data.get(key)).trim();

    if (action.type === 'create_task') {
      action.title = value('title');
      action.description = value('description');
      action.priority = value('priority');
      action.category = value('category');
      action.dueDate = value('dueDate');
    } else if (action.type === 'create_habit') {
      action.name = value('name');
      action.icon = value('icon');
      action.color = HABIT_COLORS[action.icon] || '#7c5cff';
    } else if (action.type === 'create_goal') {
      action.title = value('title');
      action.description = value('description');
      action.targetDate = value('targetDate');
      action.progress = Number(value('progress')) || 0;
    } else if (action.type === 'create_expense') {
      action.entryType = value('entryType') === 'income' ? 'income' : 'expense';
      action.amount = Number(value('amount')) || 0;
      action.category = value('category');
      action.date = value('date');
      action.note = value('note');
    }

    action._state = 'pending';
    action._error = '';
    renderMessages();
  }

  function applyAction(action) {
    const s = Store.state;
    const today = Utils.todayISO();

    try {
      if (action.type === 'create_task') {
        const title = String(action.title || '').trim();
        if (!title) return { ok: false, error: 'Please enter a task title.' };
        s.tasks.unshift({
          id: Utils.uid('task'),
          title: title.slice(0, 100),
          description: String(action.description || '').trim().slice(0, 300),
          priority: TASK_PRIORITIES.includes(action.priority) ? action.priority : 'medium',
          category: TASK_CATEGORIES.includes(action.category) ? action.category : 'Personal',
          dueDate: validDate(action.dueDate) ? action.dueDate : '',
          completed: false,
          createdAt: today
        });
        Store.save();
        APP.refreshAll();
        return { ok: true, title: 'Task added', message: `"${title}" is now on your task list.` };
      }

      if (action.type === 'create_habit') {
        const name = String(action.name || '').trim();
        if (!name) return { ok: false, error: 'Please enter a habit name.' };
        if (s.habits.some(h => String(h.name || '').trim().toLowerCase() === name.toLowerCase())) {
          return { ok: false, error: 'A habit with this name already exists.' };
        }
        const icon = HABIT_ICONS.includes(action.icon) ? action.icon : 'focus';
        s.habits.push({
          id: Utils.uid('habit'),
          name: name.slice(0, 60),
          icon,
          color: HABIT_COLORS[icon] || '#7c5cff',
          createdAt: today,
          completions: {}
        });
        Store.save();
        APP.refreshAll();
        return { ok: true, title: 'Habit added', message: `"${name}" is ready for your first check-in.` };
      }

      if (action.type === 'create_goal') {
        const title = String(action.title || '').trim();
        if (!title) return { ok: false, error: 'Please enter a goal title.' };
        const progress = Utils.clamp(Math.round(Number(action.progress) || 0), 0, 100);
        s.goals.unshift({
          id: Utils.uid('goal'),
          title: title.slice(0, 100),
          description: String(action.description || '').trim().slice(0, 300),
          targetDate: validDate(action.targetDate) ? action.targetDate : '',
          progress,
          status: progress >= 100 ? 'completed' : 'active',
          createdAt: today
        });
        Store.save();
        APP.refreshAll();
        if (progress >= 100 && APP.celebrate) APP.celebrate();
        return { ok: true, title: 'Goal added', message: `"${title}" is now tracking at ${progress}%.` };
      }

      if (action.type === 'create_expense') {
        const amount = Math.round((Number(action.amount) || 0) * 100) / 100;
        if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Enter an amount greater than zero.' };
        const entryType = action.entryType === 'income' ? 'income' : 'expense';
        s.expenses.unshift({
          id: Utils.uid('tx'),
          type: entryType,
          amount,
          category: EXPENSE_CATEGORIES.includes(action.category) ? action.category : 'Other',
          note: String(action.note || '').trim().slice(0, 80),
          date: validDate(action.date) ? action.date : today,
          createdAt: today
        });
        Store.save();
        APP.refreshAll();
        return { ok: true, title: entryType === 'income' ? 'Income added' : 'Expense added', message: `${Utils.formatCurrency(amount)} recorded under ${action.category || 'Other'}.` };
      }

      if (action.type === 'complete_task') {
        const task = s.tasks.find(t => t.id && action.taskId && t.id === action.taskId)
          || s.tasks.find(t => String(t.title || '').trim().toLowerCase() === String(action.title || '').trim().toLowerCase());
        if (!task) return { ok: false, error: 'I could not match that task. Edit the action and try again.' };
        if (task.completed) return { ok: false, error: 'That task is already completed.' };
        task.completed = true;
        task.completedAt = today;
        Store.save();
        APP.refreshAll();
        return { ok: true, title: 'Task completed', message: `"${task.title}" was marked complete.` };
      }

      if (action.type === 'update_goal') {
        const goal = s.goals.find(g => g.id && action.goalId && g.id === action.goalId)
          || s.goals.find(g => String(g.title || '').trim().toLowerCase() === String(action.title || '').trim().toLowerCase());
        if (!goal) return { ok: false, error: 'I could not match that goal. Try naming it exactly as it appears in Goals.' };
        const progress = Utils.clamp(Math.round(Number(action.progress) || 0), 0, 100);
        const wasComplete = goal.status === 'completed';
        goal.progress = progress;
        goal.status = progress >= 100 ? 'completed' : 'active';
        Store.save();
        APP.refreshAll();
        if (!wasComplete && goal.status === 'completed' && APP.celebrate) APP.celebrate();
        return { ok: true, title: 'Goal updated', message: `"${goal.title}" is now at ${progress}%.` };
      }

      return { ok: false, error: 'Unsupported action.' };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Could not apply that action.' };
    }
  }

  APP.assistant = { init: init };
})();
