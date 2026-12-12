/**
 * LifeSync - Habits Module
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Modal, Notify } = APP;

  let chart = null;
  let selectedIcon = 'water';
  let selectedColor = '#7c5cff';


  function iconSvg(key) {
    const icons = {
      water: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3s6 6.2 6 10a6 6 0 1 1-12 0c0-3.8 6-10 6-10Z"/></svg>',
      fitness: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 7v10M17 7v10M4 9v6M20 9v6M7 12h10"/></svg>',
      read: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v13H6.5A2.5 2.5 0 0 0 4 19.5v-13Z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/></svg>',
      mind: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20c-3.5 0-6-2.5-6-6 0-2.4 1.3-4.2 3.2-5.3.2-2.7 2.2-4.7 4.8-4.7 2.7 0 4.7 2 4.9 4.8 1.8 1.1 3.1 2.9 3.1 5.2 0 3.5-2.5 6-6 6Z"/><path d="M9 14c.8.8 1.8 1.2 3 1.2s2.2-.4 3-1.2"/></svg>',
      sleep: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.5 3.5A8 8 0 1 0 20.5 14a7 7 0 0 1-6-10.5Z"/></svg>',
      nutrition: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20V9"/><path d="M7 8c2.5 0 4.5-1.8 5-4 2.8.2 5 2.6 5 5.5 0 3-2.5 5.5-5.5 5.5H10c-2.2 0-4-1.8-4-4 0-.7.2-1.4.5-2"/></svg>',
      journal: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 4h11a2 2 0 0 1 2 2v14H8a2 2 0 0 1-2-2V4Z"/><path d="M8 8h8M8 12h6"/></svg>',
      health: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
      focus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
      home: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.8V21h13V9.8"/></svg>'
    };
    return icons[key] || icons.focus;
  }
  function getStreak(habit) {
    // consecutive days ending today (or yesterday if today not done)
    const completions = habit.completions || {};
    const today = Utils.todayISO();
    let streak = 0;
    let cursor = new Date(today + 'T00:00:00');

    // if not done today, start from yesterday
    if (!completions[today]) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      const iso = cursor.toISOString().slice(0, 10);
      if (completions[iso]) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  function getBestStreak() {
    return Store.state.habits.reduce((max, h) => Math.max(max, getStreak(h)), 0);
  }

  function getWeeklyRate() {
    const habits = Store.state.habits;
    if (!habits.length) return 0;
    const days = Utils.getLast7Days();
    let done = 0;
    let total = habits.length * days.length;
    habits.forEach(h => {
      days.forEach(d => { if (h.completions && h.completions[d.iso]) done++; });
    });
    return total ? Math.round((done / total) * 100) : 0;
  }

  function renderSummary() {
    const today = Utils.todayISO();
    const habits = Store.state.habits;
    const doneToday = habits.filter(h => h.completions && h.completions[today]).length;
    document.getElementById('habitsTodayValue').textContent = `${doneToday}/${habits.length}`;
    document.getElementById('habitsBestStreak').textContent = `${getBestStreak()} day${getBestStreak() === 1 ? '' : 's'}`;
    document.getElementById('habitsWeeklyRate').textContent = `${getWeeklyRate()}%`;
    document.getElementById('habitsDateLabel').textContent = Utils.formatDate(today, { weekday: 'long', month: 'short', day: 'numeric' });
  }

  function renderList() {
    const container = document.getElementById('habitsList');
    const habits = Store.state.habits;
    const today = Utils.todayISO();

    if (!habits.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true"><svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 20v-8\"/><path d=\"M7 9c2.5 0 4.5-1.8 5-4 2.8.2 5 2.6 5 5.5 0 3-2.5 5.5-5.5 5.5H10c-2.2 0-4-1.8-4-4 0-.7.2-1.4.5-2\"/></svg></div>
          <p class="empty-title">No habits yet</p>
          <p class="empty-text">Create a habit you want to build. Small steps every day add up.</p>
          <div style="margin-top:14px;"><button class="btn btn-primary" id="habitEmptyAddBtn">Add Habit</button></div>
        </div>`;
      const b = document.getElementById('habitEmptyAddBtn');
      if (b) b.addEventListener('click', openAddModal);
      return;
    }

    container.innerHTML = habits.map(h => {
      const done = !!(h.completions && h.completions[today]);
      const streak = getStreak(h);
      return `
        <div class="habit-card" data-habit-id="${h.id}">
          <div class="habit-emoji" style="background:${Utils.escapeHTML(h.color || '#7c5cff')}22; color:${Utils.escapeHTML(h.color || '#7c5cff')}">${iconSvg(h.icon)}</div>
          <div class="habit-info">
            <p class="habit-name">${Utils.escapeHTML(h.name)}</p>
            <div class="habit-meta">
              <span class="habit-streak">${streak} day streak</span>
              <span>${done ? 'Completed today' : 'Not done yet'}</span>
            </div>
          </div>
          <div class="habit-actions">
            <button class="habit-toggle ${done ? 'done' : ''}" data-action="toggle">${done ? 'Done' : 'Mark done'}</button>
            <button class="action-btn" data-action="edit" aria-label="Edit habit" title="Edit">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4l10.2-10.2a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L4 16v4Z"/></svg>
            </button>
            <button class="action-btn delete" data-action="delete" aria-label="Delete habit" title="Delete">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
            </button>
          </div>
        </div>`;
    }).join('');
  }

  function renderChart() {
    const ctx = document.getElementById('habitsChart');
    if (!ctx || typeof Chart === 'undefined') return;
    const days = Utils.getLast7Days();
    const habits = Store.state.habits;

    const data = days.map(day => habits.filter(h => h.completions && h.completions[day.iso]).length);
    const max = Math.max(habits.length, 1);

    const config = {
      type: 'bar',
      data: {
        labels: days.map(d => d.label),
        datasets: [{
          label: 'Habits completed',
          data,
          backgroundColor: 'rgba(167, 139, 250, 0.55)',
          hoverBackgroundColor: 'rgba(167, 139, 250, 0.85)',
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: 42
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(20, 28, 50, 0.95)',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 10,
            callbacks: {
              label: (ctx) => `${ctx.parsed.y} of ${habits.length} habits`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false, drawBorder: false },
            ticks: { color: '#8fa1b3', font: { size: 12 } }
          },
          y: {
            beginAtZero: true,
            suggestedMax: max,
            ticks: { color: '#8fa1b3', stepSize: 1, precision: 0 },
            grid: { color: 'rgba(255,255,255,0.05)', drawBorder: false }
          }
        }
      }
    };

    if (chart) {
      chart.data.labels = config.data.labels;
      chart.data.datasets[0].data = data;
      chart.options.scales.y.suggestedMax = max;
      chart.update();
    } else {
      chart = new Chart(ctx, config);
    }
  }

  function openAddModal() {
    document.getElementById('habitModalTitle').textContent = 'Add Habit';
    document.getElementById('habitSaveBtn').textContent = 'Save Habit';
    document.getElementById('habitForm').reset();
    document.getElementById('habitId').value = '';
    document.getElementById('habitFormError').textContent = '';
    selectedIcon = 'water';
    selectedColor = '#7c5cff';
    syncPickers();
    Modal.open('habitModal');
  }

  function openEditModal(id) {
    const h = Store.state.habits.find(x => x.id === id);
    if (!h) return;
    document.getElementById('habitModalTitle').textContent = 'Edit Habit';
    document.getElementById('habitSaveBtn').textContent = 'Update Habit';
    document.getElementById('habitId').value = h.id;
    document.getElementById('habitName').value = h.name;
    document.getElementById('habitFormError').textContent = '';
    selectedIcon = h.icon || 'water';
    selectedColor = h.color || '#7c5cff';
    syncPickers();
    Modal.open('habitModal');
  }

  function syncPickers() {
    document.querySelectorAll('#habitIconPicker .icon-pick').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.icon === selectedIcon);
    });
    document.querySelectorAll('#habitColorPicker .color-pick').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.color === selectedColor);
    });
  }

  function saveFromForm(e) {
    e.preventDefault();
    const id = document.getElementById('habitId').value.trim();
    const name = document.getElementById('habitName').value.trim();
    const err = document.getElementById('habitFormError');
    if (!name) { err.textContent = 'Please enter a habit name.'; return; }
    if (name.length > 60) { err.textContent = 'Habit name is too long (max 60 characters).'; return; }
    err.textContent = '';

    if (id) {
      const h = Store.state.habits.find(x => x.id === id);
      if (h) {
        h.name = name;
        h.icon = selectedIcon;
        h.color = selectedColor;
        Notify.toast({ title: 'Habit updated', message: 'Your habit was updated.', icon: '✓' });
      }
    } else {
      Store.state.habits.push({
        id: Utils.uid('habit'),
        name,
        icon: selectedIcon,
        color: selectedColor,
        completions: {},
        createdAt: Utils.todayISO()
      });
      Notify.toast({ title: 'Habit added', message: 'New habit created. Keep it consistent!', icon: '+' });
    }

    Store.save();
    Modal.close('habitModal');
    APP.refreshAll();
  }

  function toggleToday(id) {
    const h = Store.state.habits.find(x => x.id === id);
    if (!h) return;
    if (APP.haptic) APP.haptic(12);
    const today = Utils.todayISO();
    h.completions = h.completions || {};
    if (h.completions[today]) {
      delete h.completions[today];
      Notify.toast({ title: 'Habit unchecked', message: `"${h.name}" marked as not done today.`, icon: '↺' });
    } else {
      h.completions[today] = true;
      Notify.toast({ title: 'Habit completed', message: `"${h.name}" done for today.`, icon: '✓' });
    }
    Store.save();
    APP.refreshAll();
  }

  async function handleListClick(e) {
    const card = e.target.closest('[data-habit-id]');
    if (!card) return;
    const id = card.getAttribute('data-habit-id');

    // On touch screens, tapping anywhere on the habit card checks it off
    if (!e.target.closest('[data-action]')) {
      toggleToday(id);
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    const action = actionEl.getAttribute('data-action');
    const habit = Store.state.habits.find(h => h.id === id);
    if (!habit) return;

    if (action === 'toggle') { toggleToday(id); return; }
    if (action === 'edit') { openEditModal(id); return; }
    if (action === 'delete') {
      const ok = await APP.confirm({
        title: 'Delete habit?',
        message: `"${habit.name}" and its history will be removed.`,
        okText: 'Delete habit',
        okClass: 'btn-danger'
      });
      if (!ok) return;
      Store.state.habits = Store.state.habits.filter(h => h.id !== id);
      Store.save();
      Notify.toast({ title: 'Habit deleted', message: 'Habit removed.', icon: '×' });
      APP.refreshAll();
    }
  }

  function bind() {
    document.getElementById('addHabitBtn').addEventListener('click', openAddModal);
    document.getElementById('habitModalClose').addEventListener('click', () => Modal.close('habitModal'));
    document.getElementById('habitCancelBtn').addEventListener('click', () => Modal.close('habitModal'));
    document.getElementById('habitForm').addEventListener('submit', saveFromForm);
    document.getElementById('habitsList').addEventListener('click', handleListClick);

    document.getElementById('habitIconPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('.icon-pick');
      if (!btn) return;
      selectedIcon = btn.dataset.icon;
      syncPickers();
    });
    document.getElementById('habitColorPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('.color-pick');
      if (!btn) return;
      selectedColor = btn.dataset.color;
      syncPickers();
    });
  }

  function render() {
    renderSummary();
    renderList();
    renderChart();
  }

  function init() { bind(); }

  APP.habits = { init, render, openAddModal, toggleToday, getStreak, iconSvg };
})();
