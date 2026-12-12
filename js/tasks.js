/**
 * LifeSync - Tasks Module
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Modal, Notify, Router } = APP;

  let filters = { q: '', status: 'all', priority: 'all', category: 'all' };

  function getFiltered() {
    const today = Utils.todayISO();
    let list = [...Store.state.tasks];

    // search
    if (filters.q) {
      const q = filters.q.toLowerCase();
      list = list.filter(t => (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q) || (t.category || '').toLowerCase().includes(q));
    }
    // status
    if (filters.status === 'completed') list = list.filter(t => t.completed);
    if (filters.status === 'pending') list = list.filter(t => !t.completed);
    if (filters.status === 'overdue') list = list.filter(t => Utils.isOverdue(t));

    // priority
    if (filters.priority !== 'all') list = list.filter(t => t.priority === filters.priority);
    // category
    if (filters.category !== 'all') list = list.filter(t => t.category === filters.category);

    // sort: overdue first, then pending by due date, then completed
    list.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const aOver = Utils.isOverdue(a) ? 1 : 0;
      const bOver = Utils.isOverdue(b) ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      const pRank = { high: 0, medium: 1, low: 2 };
      if (!a.completed && !b.completed) {
        const ad = a.dueDate || '9999-12-31';
        const bd = b.dueDate || '9999-12-31';
        if (ad !== bd) return ad < bd ? -1 : 1;
        return (pRank[a.priority] ?? 9) - (pRank[b.priority] ?? 9);
      }
      return (b.completedAt || '').localeCompare(a.completedAt || '');
    });
    return list;
  }

  function render() {
    const listEl = document.getElementById('taskList');
    const countEl = document.getElementById('taskCountLabel');
    const tasks = getFiltered();
    const total = Store.state.tasks.length;

    countEl.textContent = `${tasks.length} of ${total} task${total === 1 ? '' : 's'}`;

    if (!tasks.length) {
      const hasFilters = filters.q || filters.status !== 'all' || filters.priority !== 'all' || filters.category !== 'all';
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">${hasFilters ? '<svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.5-3.5\"/></svg>' : '<svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M9 11l2 2 4-5\"/><circle cx=\"12\" cy=\"12\" r=\"8\"/></svg>'}</div>
          <p class="empty-title">${hasFilters ? 'No matching tasks' : 'No tasks yet'}</p>
          <p class="empty-text">${hasFilters ? 'Try adjusting your search or filters.' : 'Add your first task and start making progress.'}</p>
          ${!hasFilters ? '<div style="margin-top:14px;"><button class="btn btn-primary" id="taskEmptyAddBtn">Add Task</button></div>' : ''}
        </div>`;
      const emptyBtn = document.getElementById('taskEmptyAddBtn');
      if (emptyBtn) emptyBtn.addEventListener('click', openAddModal);
      return;
    }

    listEl.innerHTML = tasks.map(t => {
      const overdue = Utils.isOverdue(t);
      const dueLabel = t.dueDate ? Utils.formatDate(t.dueDate, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date';
      const dueMeta = t.dueDate ? Utils.relativeDay(t.dueDate) : '';
      return `
        <article class="task-card ${t.completed ? 'completed' : ''} ${overdue ? 'overdue' : ''}" data-task-id="${t.id}">
          <button class="task-check ${t.completed ? 'checked' : ''}" data-action="toggle" aria-label="Mark task as ${t.completed ? 'incomplete' : 'complete'}" aria-pressed="${t.completed}">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12l4 4 10-9"/></svg>
          </button>
          <div class="task-content">
            <div class="task-title-row">
              <h3 class="task-title">${Utils.escapeHTML(t.title)}</h3>
              <span class="priority-badge priority-${t.priority}">${Utils.escapeHTML(t.priority)}</span>
              <span class="category-badge">${Utils.escapeHTML(t.category || 'General')}</span>
            </div>
            ${t.description ? `<p class="task-desc">${Utils.escapeHTML(t.description)}</p>` : ''}
            <div class="task-meta">
              <span class="task-meta-item ${overdue ? 'overdue' : ''}">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
                ${Utils.escapeHTML(dueLabel)}${dueMeta ? ` <span style="opacity:.8">(${Utils.escapeHTML(dueMeta)})</span>` : ''}
              </span>
              ${t.completed && t.completedAt ? `<span class="task-meta-item"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 11l2 2 4-5"/><circle cx="12" cy="12" r="8"/></svg>Completed</span>` : ''}
            </div>
          </div>
          <div class="task-actions">
            <button class="action-btn" data-action="edit" aria-label="Edit task" title="Edit">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4l10.2-10.2a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L4 16v4Z"/></svg>
            </button>
            <button class="action-btn delete" data-action="delete" aria-label="Delete task" title="Delete">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
            </button>
          </div>
        </article>`;
    }).join('');
  }

  function openAddModal() {
    document.getElementById('taskModalTitle').textContent = 'Add Task';
    document.getElementById('taskSaveBtn').textContent = 'Save Task';
    document.getElementById('taskForm').reset();
    document.getElementById('taskId').value = '';
    document.getElementById('taskFormError').textContent = '';
    // default due date today
    document.getElementById('taskDueDate').value = Utils.todayISO();
    document.getElementById('taskPriority').value = 'medium';
    document.getElementById('taskCategory').value = 'Work';
    Modal.open('taskModal');
  }

  function openEditModal(id) {
    const t = Store.state.tasks.find(x => x.id === id);
    if (!t) return;
    document.getElementById('taskModalTitle').textContent = 'Edit Task';
    document.getElementById('taskSaveBtn').textContent = 'Update Task';
    document.getElementById('taskId').value = t.id;
    document.getElementById('taskTitle').value = t.title;
    document.getElementById('taskDescription').value = t.description || '';
    document.getElementById('taskPriority').value = t.priority || 'medium';
    document.getElementById('taskCategory').value = t.category || 'Work';
    document.getElementById('taskDueDate').value = t.dueDate || '';
    document.getElementById('taskFormError').textContent = '';
    Modal.open('taskModal');
  }

  function saveFromForm(e) {
    e.preventDefault();
    const id = document.getElementById('taskId').value.trim();
    const title = document.getElementById('taskTitle').value.trim();
    const description = document.getElementById('taskDescription').value.trim();
    const priority = document.getElementById('taskPriority').value;
    const category = document.getElementById('taskCategory').value;
    const dueDate = document.getElementById('taskDueDate').value;
    const err = document.getElementById('taskFormError');

    if (!title) { err.textContent = 'Please enter a task title.'; document.getElementById('taskTitle').focus(); return; }
    if (title.length > 100) { err.textContent = 'Task title is too long (max 100 characters).'; return; }
    err.textContent = '';

    if (id) {
      const t = Store.state.tasks.find(x => x.id === id);
      if (t) {
        t.title = title;
        t.description = description;
        t.priority = priority;
        t.category = category;
        t.dueDate = dueDate || '';
        t.updatedAt = new Date().toISOString();
        Notify.toast({ title: 'Task updated', message: 'Your changes were saved.', icon: '✓' });
      }
    } else {
      Store.state.tasks.unshift({
        id: Utils.uid('task'),
        title,
        description,
        priority,
        category,
        dueDate: dueDate || '',
        completed: false,
        createdAt: Utils.todayISO()
      });
      Notify.toast({ title: 'Task added', message: 'New task added to your list.', icon: '+' });
    }

    Store.save();
    Modal.close('taskModal');
    APP.refreshAll();
  }

  async function handleListClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const card = btn.closest('[data-task-id]');
    if (!card) return;
    const id = card.getAttribute('data-task-id');
    const action = btn.getAttribute('data-action');
    const task = Store.state.tasks.find(t => t.id === id);
    if (!task) return;

    if (action === 'toggle') {
      task.completed = !task.completed;
      task.completedAt = task.completed ? Utils.todayISO() : null;
      Store.save();
      if (APP.haptic) APP.haptic(12);
      if (task.completed) {
        Notify.toast({ title: 'Task completed', message: `"${task.title}" marked as done.`, icon: '✓' });
      }
      APP.refreshAll();
      return;
    }

    if (action === 'edit') {
      openEditModal(id);
      return;
    }

    if (action === 'delete') {
      const ok = await APP.confirm({
        title: 'Delete task?',
        message: `"${task.title}" will be permanently deleted.`,
        okText: 'Delete task',
        okClass: 'btn-danger'
      });
      if (!ok) return;
      Store.state.tasks = Store.state.tasks.filter(t => t.id !== id);
      Store.save();
      Notify.toast({ title: 'Task deleted', message: 'The task was removed.', icon: '×' });
      APP.refreshAll();
    }
  }

  function bind() {
    document.getElementById('addTaskBtn').addEventListener('click', openAddModal);
    document.getElementById('taskModalClose').addEventListener('click', () => Modal.close('taskModal'));
    document.getElementById('taskCancelBtn').addEventListener('click', () => Modal.close('taskModal'));
    document.getElementById('taskForm').addEventListener('submit', saveFromForm);
    document.getElementById('taskList').addEventListener('click', handleListClick);

    // Filters
    document.getElementById('taskSearch').addEventListener('input', Utils.debounce((e) => {
      filters.q = e.target.value.trim();
      render();
    }, 200));
    document.getElementById('taskFilterStatus').addEventListener('change', (e) => { filters.status = e.target.value; render(); });
    document.getElementById('taskFilterPriority').addEventListener('change', (e) => { filters.priority = e.target.value; render(); });
    document.getElementById('taskFilterCategory').addEventListener('change', (e) => { filters.category = e.target.value; render(); });
  }

  function init() {
    bind();
  }

  APP.tasks = { init, render, openAddModal };
})();
