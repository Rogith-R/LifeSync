/**
 * LifeSync - Goals Module
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Modal, Notify } = APP;

  function renderSummary() {
    const goals = Store.state.goals;
    const active = goals.filter(g => g.status !== 'completed');
    const completed = goals.filter(g => g.status === 'completed');
    const avg = goals.length ? Math.round(goals.reduce((s, g) => s + (Number(g.progress) || 0), 0) / goals.length) : 0;

    document.getElementById('goalsActiveCount').textContent = active.length;
    document.getElementById('goalsCompletedCount').textContent = completed.length;
    document.getElementById('goalsAvgProgress').textContent = goals.length ? avg + '%' : '—';
  }

  function renderLists() {
    const activeEl = document.getElementById('goalsActiveList');
    const completedEl = document.getElementById('goalsCompletedList');
    const goals = [...Store.state.goals].sort((a, b) => (a.targetDate || '9999-12-31').localeCompare(b.targetDate || '9999-12-31'));
    const active = goals.filter(g => g.status !== 'completed');
    const completed = goals.filter(g => g.status === 'completed');

    activeEl.innerHTML = active.length ? active.map(goalCard).join('') : emptyState('<svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>', 'No active goals', 'Create a goal to give your efforts a clear direction.');
    completedEl.innerHTML = completed.length ? completed.map(goalCard).join('') : emptyState('<svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M9 11l2 2 4-5\"/><circle cx=\"12\" cy=\"12\" r=\"8\"/></svg>', 'No completed goals yet', 'Finish a goal and it will show up here.');
  }

  function emptyState(icon, title, text) {
    return `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">${icon}</div>
        <p class="empty-title">${Utils.escapeHTML(title)}</p>
        <p class="empty-text">${Utils.escapeHTML(text)}</p>
      </div>`;
  }

  function goalCard(g) {
    const progress = Utils.clamp(Number(g.progress) || 0, 0, 100);
    const isDone = g.status === 'completed' || progress >= 100;
    const today = Utils.todayISO();
    const overdue = g.targetDate && g.targetDate < today && !isDone;
    const daysLeft = g.targetDate ? Utils.daysBetween(today, g.targetDate) : null;
    let dueText = 'No target date';
    if (g.targetDate) {
      if (isDone) dueText = `Target: ${Utils.formatDate(g.targetDate, { month: 'short', day: 'numeric', year: 'numeric' })}`;
      else if (overdue) dueText = `Overdue by ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'}`;
      else if (daysLeft === 0) dueText = 'Due today';
      else dueText = `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`;
    }

    return `
      <div class="goal-card" data-goal-id="${g.id}">
        <div class="goal-card-top">
          <div style="min-width:0;">
            <h3 class="goal-title">${Utils.escapeHTML(g.title)}</h3>
            ${g.description ? `<p class="goal-desc">${Utils.escapeHTML(g.description)}</p>` : ''}
          </div>
          <div class="goal-actions">
            <button class="action-btn" data-action="edit" aria-label="Edit goal" title="Edit">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4l10.2-10.2a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L4 16v4Z"/></svg>
            </button>
            <button class="action-btn delete" data-action="delete" aria-label="Delete goal" title="Delete">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
            </button>
          </div>
        </div>

        <div class="goal-meta">
          <span style="color:${overdue ? '#fda4af' : 'inherit'}">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
            ${Utils.escapeHTML(dueText)}
          </span>
          <span>
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="8"/></svg>
            ${isDone ? 'Completed' : 'In progress'}
          </span>
        </div>

        <div class="goal-progress-header">
          <span>Progress</span>
          <strong>${progress}%</strong>
        </div>
        <div class="goal-progress-track">
          <div class="goal-progress-fill ${isDone ? 'complete' : ''}" style="width:${progress}%"></div>
        </div>

        <div class="goal-card-bottom">
          ${isDone ? `
            <span class="goal-completed-badge">Completed</span>
            <button class="btn-ghost-sm" data-action="reopen">Reopen</button>
          ` : `
            <input type="range" class="goal-slider" min="0" max="100" value="${progress}" data-action="progress" aria-label="Update goal progress" />
            <button class="goal-complete-btn" data-action="complete">Mark complete</button>
          `}
        </div>
      </div>`;
  }

  function openAddModal() {
    document.getElementById('goalModalTitle').textContent = 'Add Goal';
    document.getElementById('goalSaveBtn').textContent = 'Save Goal';
    document.getElementById('goalForm').reset();
    document.getElementById('goalId').value = '';
    document.getElementById('goalProgress').value = 0;
    document.getElementById('goalFormError').textContent = '';
    Modal.open('goalModal');
  }

  function openEditModal(id) {
    const g = Store.state.goals.find(x => x.id === id);
    if (!g) return;
    document.getElementById('goalModalTitle').textContent = 'Edit Goal';
    document.getElementById('goalSaveBtn').textContent = 'Update Goal';
    document.getElementById('goalId').value = g.id;
    document.getElementById('goalTitle').value = g.title;
    document.getElementById('goalDescription').value = g.description || '';
    document.getElementById('goalTargetDate').value = g.targetDate || '';
    document.getElementById('goalProgress').value = Number(g.progress) || 0;
    document.getElementById('goalFormError').textContent = '';
    Modal.open('goalModal');
  }

  function saveFromForm(e) {
    e.preventDefault();
    const id = document.getElementById('goalId').value.trim();
    const title = document.getElementById('goalTitle').value.trim();
    const description = document.getElementById('goalDescription').value.trim();
    const targetDate = document.getElementById('goalTargetDate').value;
    let progress = Number(document.getElementById('goalProgress').value);
    const err = document.getElementById('goalFormError');

    if (!title) { err.textContent = 'Please enter a goal title.'; return; }
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) { err.textContent = 'Progress must be between 0 and 100.'; return; }
    err.textContent = '';
    progress = Math.round(progress);

    if (id) {
      const g = Store.state.goals.find(x => x.id === id);
      if (g) {
        const wasComplete = g.status === 'completed';
        g.title = title;
        g.description = description;
        g.targetDate = targetDate || '';
        g.progress = progress;
        g.status = progress >= 100 ? 'completed' : 'active';
        if (!wasComplete && g.status === 'completed') {
          if (APP.celebrate) APP.celebrate();
          Notify.toast({ title: 'Goal completed!', message: `"${g.title}" reached 100%.`, icon: '✓' });
        } else {
          Notify.toast({ title: 'Goal updated', message: 'Your goal was updated.', icon: '✓' });
        }
      }
    } else {
      const goal = {
        id: Utils.uid('goal'),
        title,
        description,
        targetDate: targetDate || '',
        progress,
        status: progress >= 100 ? 'completed' : 'active',
        createdAt: Utils.todayISO()
      };
      Store.state.goals.unshift(goal);
      Notify.toast({ title: 'Goal added', message: 'New goal created. You got this!', icon: '+' });
      if (goal.status === 'completed') {
        if (APP.celebrate) APP.celebrate();
        Notify.toast({ title: 'Goal completed!', message: `"${goal.title}" is marked as complete.`, icon: '✓' });
      }
    }

    Store.save();
    Modal.close('goalModal');
    APP.refreshAll();
  }

  function updateProgress(id, progress) {
    const g = Store.state.goals.find(x => x.id === id);
    if (!g) return;
    const wasComplete = g.status === 'completed';
    g.progress = Utils.clamp(Math.round(progress), 0, 100);
    g.status = g.progress >= 100 ? 'completed' : 'active';
    Store.save();
    // Don't spam toasts on slider drag; toast only on completion
    if (!wasComplete && g.status === 'completed') {
      if (APP.celebrate) APP.celebrate();
      Notify.toast({ title: 'Goal completed!', message: `"${g.title}" reached 100%. Amazing work!`, icon: '✓' });
    }
    APP.refreshAll();
  }

  async function handleListClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const card = btn.closest('[data-goal-id]');
    if (!card) return;
    const id = card.getAttribute('data-goal-id');
    const action = btn.getAttribute('data-action');
    const goal = Store.state.goals.find(g => g.id === id);
    if (!goal) return;

    if (action === 'edit') { openEditModal(id); return; }
    if (action === 'delete') {
      const ok = await APP.confirm({
        title: 'Delete goal?',
        message: `"${goal.title}" will be permanently deleted.`,
        okText: 'Delete goal',
        okClass: 'btn-danger'
      });
      if (!ok) return;
      Store.state.goals = Store.state.goals.filter(g => g.id !== id);
      Store.save();
      Notify.toast({ title: 'Goal deleted', message: 'Goal removed.', icon: '×' });
      APP.refreshAll();
      return;
    }
    if (action === 'complete') {
      updateProgress(id, 100);
      return;
    }
    if (action === 'reopen') {
      goal.status = 'active';
      if (goal.progress >= 100) goal.progress = 90;
      Store.save();
      Notify.toast({ title: 'Goal reopened', message: `"${goal.title}" is active again.`, icon: '↻' });
      APP.refreshAll();
      return;
    }
  }

  function handleInput(e) {
    const slider = e.target.closest('input[data-action="progress"]');
    if (!slider) return;
    const card = slider.closest('[data-goal-id]');
    if (!card) return;
    const id = card.getAttribute('data-goal-id');
    // live update label and bar without full re-render spam
    const pct = Number(slider.value);
    const label = card.querySelector('.goal-progress-header strong');
    const bar = card.querySelector('.goal-progress-fill');
    if (label) label.textContent = pct + '%';
    if (bar) bar.style.width = pct + '%';
  }

  function handleChange(e) {
    const slider = e.target.closest('input[data-action="progress"]');
    if (!slider) return;
    const card = slider.closest('[data-goal-id]');
    if (!card) return;
    updateProgress(card.getAttribute('data-goal-id'), Number(slider.value));
  }

  function bind() {
    document.getElementById('addGoalBtn').addEventListener('click', openAddModal);
    const backBtn = document.getElementById('goalsBackToDashboard');
    if (backBtn) backBtn.addEventListener('click', () => APP.Router.go('dashboard'));
    document.getElementById('goalModalClose').addEventListener('click', () => Modal.close('goalModal'));
    document.getElementById('goalCancelBtn').addEventListener('click', () => Modal.close('goalModal'));
    document.getElementById('goalForm').addEventListener('submit', saveFromForm);

    const activeList = document.getElementById('goalsActiveList');
    const completedList = document.getElementById('goalsCompletedList');
    [activeList, completedList].forEach(el => {
      el.addEventListener('click', handleListClick);
      el.addEventListener('input', handleInput);
      el.addEventListener('change', handleChange);
    });
  }

  function render() {
    renderSummary();
    renderLists();
  }

  function init() { bind(); }

  APP.goals = { init, render, openAddModal };
})();
