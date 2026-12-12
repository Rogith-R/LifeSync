/**
 * LifeSync - Dashboard Module
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Router } = APP;

  let weeklyChart = null;

  function getTodayStats() {
    const s = Store.state;
    const today = Utils.todayISO();

    const totalTasks = s.tasks.length;
    const doneTasks = s.tasks.filter(t => t.completed).length;
    const pendingTasks = totalTasks - doneTasks;
    const overdueTasks = s.tasks.filter(t => Utils.isOverdue(t)).length;

    const habitsTotal = s.habits.length;
    const habitsDone = s.habits.filter(h => h.completions && h.completions[today]).length;

    const sessions = Array.isArray(s.focus.sessions) ? s.focus.sessions : [];
    const focusTodayMin = sessions
      .filter(sess => sess.date === today && sess.type === 'focus')
      .reduce((sum, sess) => sum + (Number(sess.minutes) || 0), 0);
    const focusSessionsToday = sessions.filter(sess => sess.date === today && sess.type === 'focus').length;
    const focusGoal = Number(s.profile.focusGoalMinutes) || 120;

    // Productivity score: only average the areas that actually have data, so a
    // brand-new account does not look like it is performing at 50%.
    const parts = [];
    if (totalTasks > 0) parts.push({ score: doneTasks / totalTasks, weight: 0.45 });
    if (habitsTotal > 0) parts.push({ score: habitsDone / habitsTotal, weight: 0.35 });
    if (sessions.length > 0) parts.push({ score: focusGoal > 0 ? Math.min(1, focusTodayMin / focusGoal) : 0, weight: 0.20 });

    const weightTotal = parts.reduce((sum, part) => sum + part.weight, 0);
    const weighted = weightTotal
      ? parts.reduce((sum, part) => sum + (part.score * part.weight), 0) / weightTotal
      : 0;
    const overduePenalty = overdueTasks > 0 ? Math.min(0.15, overdueTasks * 0.03) : 0;
    const score = parts.length ? Utils.clamp(Math.round(weighted * 100 - overduePenalty * 100), 0, 100) : 0;

    return {
      totalTasks, doneTasks, pendingTasks, overdueTasks,
      habitsTotal, habitsDone,
      focusTodayMin, focusSessionsToday, focusGoal,
      score,
      hasTasks: totalTasks > 0,
      hasHabits: habitsTotal > 0,
      hasFocusData: sessions.length > 0,
      hasScoreData: parts.length > 0,
      hasAnyData: totalTasks + habitsTotal + sessions.length + s.expenses.length + s.moods.length + s.goals.length > 0
    };
  }

  function renderStats() {
    const s = Store.state;
    const stats = getTodayStats();
    const today = Utils.todayISO();

    const scoreEl = document.getElementById('statProductivity');
    scoreEl.textContent = stats.hasScoreData ? stats.score : '—';
    document.getElementById('statProductivityBar').style.width = (stats.hasScoreData ? stats.score : 0) + '%';
    const scorePill = document.getElementById('statProductivityPill');
    scorePill.textContent = stats.hasScoreData
      ? (stats.score >= 70 ? 'On track' : stats.score >= 40 ? 'Keep going' : 'Needs focus')
      : 'No data';
    scorePill.className = 'stat-pill ' + (stats.hasScoreData && stats.score >= 60 ? 'positive' : '');

    document.getElementById('statTasksDone').textContent = stats.hasTasks ? stats.doneTasks : '—';
    document.getElementById('statTasksTotal').textContent = stats.hasTasks ? '/' + stats.totalTasks : '';
    document.getElementById('statTasksMeta').textContent = stats.hasTasks
      ? `${stats.pendingTasks} pending${stats.overdueTasks ? ` · ${stats.overdueTasks} overdue` : ''}`
      : 'No tasks yet — add your first one';
    const taskPill = document.getElementById('statTasksPill');
    taskPill.textContent = stats.hasTasks ? (stats.overdueTasks ? `${stats.overdueTasks} overdue` : 'Today') : 'No tasks';
    taskPill.className = 'stat-pill ' + (stats.overdueTasks ? 'negative' : '');

    document.getElementById('statFocusMin').textContent = stats.focusSessionsToday ? stats.focusTodayMin : '—';
    document.getElementById('statFocusMeta').textContent = stats.hasFocusData
      ? `${stats.focusSessionsToday} session${stats.focusSessionsToday === 1 ? '' : 's'} completed today`
      : 'No focus sessions yet';
    const focusPill = document.getElementById('statFocusPill');
    focusPill.textContent = stats.hasFocusData
      ? (stats.focusTodayMin >= stats.focusGoal ? 'Goal hit' : 'Focus')
      : 'No sessions';
    focusPill.className = 'stat-pill ' + (stats.hasFocusData && stats.focusTodayMin >= stats.focusGoal ? 'positive' : '');

    // Balance (this month)
    const month = today.slice(0, 7);
    const monthTx = s.expenses.filter(tx => Utils.monthKey(tx.date) === month);
    const income = monthTx.filter(t => t.type === 'income').reduce((a, t) => a + (Number(t.amount) || 0), 0);
    const expense = monthTx.filter(t => t.type === 'expense').reduce((a, t) => a + (Number(t.amount) || 0), 0);
    const balance = income - expense;
    document.getElementById('statBalance').textContent = monthTx.length ? Utils.formatCurrency(balance) : '—';
    document.getElementById('statBalanceMeta').textContent = monthTx.length
      ? `Income ₹${Utils.formatCurrency(income)} · Expenses ₹${Utils.formatCurrency(expense)}`
      : 'No transactions recorded this month';
    const balancePill = document.getElementById('statBalancePill');
    balancePill.textContent = monthTx.length ? 'This month' : 'No data';
    balancePill.className = 'stat-pill ' + (monthTx.length && balance >= 0 ? 'positive' : monthTx.length ? 'negative' : '');
  }

  function renderDailyProgress() {
    const stats = getTodayStats();
    const parts = [];
    if (stats.hasTasks) parts.push(stats.doneTasks / stats.totalTasks);
    if (stats.hasHabits) parts.push(stats.habitsDone / stats.habitsTotal);
    if (stats.hasFocusData) parts.push(Math.min(1, stats.focusTodayMin / (stats.focusGoal || 120)));

    // overall daily progress across the areas the user actually tracks
    const overall = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0;
    const ring = document.getElementById('dailyRing');
    const circumference = 2 * Math.PI * 68; // r=68
    const offset = circumference - (overall / 100) * circumference;
    ring.style.strokeDasharray = circumference.toFixed(2);
    ring.style.strokeDashoffset = offset.toFixed(2);
    document.getElementById('dailyRingValue').textContent = overall + '%';
    const ringLabel = document.getElementById('dailyRingLabel');
    if (ringLabel) ringLabel.textContent = parts.length ? 'Completed' : 'No activity';

    document.getElementById('ringTasks').textContent = `${stats.doneTasks}/${stats.totalTasks}`;
    document.getElementById('ringHabits').textContent = `${stats.habitsDone}/${stats.habitsTotal}`;
    document.getElementById('ringFocus').textContent = `${stats.focusTodayMin}/${stats.focusGoal}m`;
  }

  function renderWeeklyChart() {
    const ctx = document.getElementById('weeklyProductivityChart');
    if (!ctx || typeof Chart === 'undefined') return;
    const s = Store.state;
    const days = Utils.getLast7Days();

    const taskCompletedByDay = days.map(day => {
      return s.tasks.filter(t => t.completed && (t.completedAt === day.iso || (!t.completedAt && t.dueDate === day.iso))).length;
    });
    const focusData = days.map(day => {
      return s.focus.sessions
        .filter(sess => sess.date === day.iso && sess.type === 'focus')
        .reduce((sum, sess) => sum + (Number(sess.minutes) || 0), 0);
    });

    const hasActivity = taskCompletedByDay.some(Boolean) || focusData.some(Boolean);
    const emptyEl = document.getElementById('weeklyChartEmpty');
    if (emptyEl) emptyEl.hidden = hasActivity;

    const labels = days.map(d => d.label);
    const config = {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Tasks completed',
            data: taskCompletedByDay,
            borderColor: '#a78bfa',
            backgroundColor: 'rgba(167, 139, 250, 0.18)',
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: '#a78bfa',
            yAxisID: 'y'
          },
          {
            label: 'Focus (min)',
            data: focusData,
            borderColor: '#22d3ee',
            backgroundColor: 'rgba(34, 211, 238, 0.10)',
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: '#22d3ee',
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(20, 28, 50, 0.95)',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 10,
            titleColor: '#f1f5fb',
            bodyColor: '#cbd5e1',
            displayColors: true
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
            ticks: { color: '#8fa1b3', font: { size: 12 } }
          },
          y: {
            beginAtZero: true,
            suggestedMax: 5,
            grid: { color: 'rgba(255,255,255,0.05)', drawBorder: false },
            ticks: { color: '#8fa1b3', font: { size: 12 }, precision: 0 },
            title: { display: false }
          },
          y1: {
            beginAtZero: true,
            suggestedMax: 120,
            position: 'right',
            grid: { drawOnChartArea: false, drawBorder: false },
            ticks: { color: '#7aa9b8', font: { size: 11 } }
          }
        }
      }
    };

    if (weeklyChart) {
      weeklyChart.data.labels = labels;
      weeklyChart.data.datasets[0].data = taskCompletedByDay;
      weeklyChart.data.datasets[1].data = focusData;
      weeklyChart.update();
    } else {
      weeklyChart = new Chart(ctx, config);
    }
  }

  function renderUpcoming() {
    const s = Store.state;
    const today = Utils.todayISO();
    const container = document.getElementById('upcomingList');

    // combine tasks (not completed) and active goals with targetDate
    const taskItems = s.tasks
      .filter(t => !t.completed)
      .map(t => ({
        type: 'task',
        id: t.id,
        title: t.title,
        date: t.dueDate || '9999-12-31',
        displayDate: t.dueDate,
        priority: t.priority,
        overdue: Utils.isOverdue(t),
        category: t.category
      }));

    const goalItems = s.goals
      .filter(g => g.status !== 'completed')
      .map(g => ({
        type: 'goal',
        id: g.id,
        title: g.title,
        date: g.targetDate || '9999-12-31',
        displayDate: g.targetDate,
        priority: 'goal',
        overdue: g.targetDate && g.targetDate < today,
        progress: g.progress
      }));

    const items = [...taskItems, ...goalItems]
      .sort((a, b) => (a.date > b.date ? 1 : -1))
      .slice(0, 5);

    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true"><svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M9 11l2 2 4-5\"/><circle cx=\"12\" cy=\"12\" r=\"8\"/></svg></div>
          <p class="empty-title">All clear!</p>
          <p class="empty-text">You have no upcoming tasks or goals. Enjoy the calm or plan something new.</p>
        </div>`;
      return;
    }

    container.innerHTML = items.map(item => {
      const icon = item.type === 'goal'
        ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></svg>'
        : (item.category === 'Health'
          ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.5 8.5c0-2-1.5-3.5-3.5-3.5-1.2 0-2.3.6-3 1.5-.7-.9-1.8-1.5-3-1.5-2 0-3.5 1.5-3.5 3.5 0 4 6.5 8 6.5 8s6.5-4 6.5-8Z"/></svg>'
          : item.category === 'Finance'
            ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9Z"/><path d="M3 9h18"/></svg>'
            : item.category === 'Learning'
              ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v13H6.5A2.5 2.5 0 0 0 4 19.5v-13Z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/></svg>'
              : item.category === 'Personal'
                ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.8V21h13V9.8"/></svg>'
                : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>');
      const iconBg = item.type === 'goal' ? 'rgba(45,212,191,0.14)' : (item.overdue ? 'rgba(251,113,133,0.14)' : 'rgba(56,189,248,0.12)');
      const badgeClass = item.type === 'goal' ? 'badge-goal' : (item.overdue ? 'badge-overdue' : item.priority === 'high' ? 'badge-high' : item.priority === 'medium' ? 'badge-medium' : 'badge-low');
      const badgeText = item.type === 'goal' ? `${item.progress || 0}%` : (item.overdue ? 'Overdue' : item.priority);
      const meta = item.displayDate ? `${Utils.relativeDay(item.displayDate)} · ${Utils.formatDate(item.displayDate, { month: 'short', day: 'numeric' })}` : (item.type === 'goal' ? 'No target date' : 'No due date');

      return `
        <div class="upcoming-item">
          <div class="upcoming-icon" style="background:${iconBg}">${icon}</div>
          <div class="upcoming-info">
            <p class="upcoming-title">${Utils.escapeHTML(item.title)}</p>
            <p class="upcoming-meta">${item.type === 'goal' ? 'Goal · ' : ''}${Utils.escapeHTML(meta)}</p>
          </div>
          <span class="upcoming-badge ${badgeClass}">${Utils.escapeHTML(badgeText)}</span>
        </div>`;
    }).join('');
  }

  function renderDashHabits() {
    const s = Store.state;
    const today = Utils.todayISO();
    const container = document.getElementById('dashHabitsList');
    const habits = s.habits.slice(0, 5);

    if (!habits.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true"><svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 20v-8\"/><path d=\"M7 9c2.5 0 4.5-1.8 5-4 2.8.2 5 2.6 5 5.5 0 3-2.5 5.5-5.5 5.5H10c-2.2 0-4-1.8-4-4 0-.7.2-1.4.5-2\"/></svg></div>
          <p class="empty-title">No habits yet</p>
          <p class="empty-text">Add a habit to start building consistency.</p>
        </div>`;
      return;
    }

    container.innerHTML = habits.map(h => {
      const done = !!(h.completions && h.completions[today]);
      const streak = APP.habits ? APP.habits.getStreak(h) : 0;
      return `
        <div class="dash-habit-item">
          <button class="habit-check ${done ? 'checked' : ''}" data-dash-habit-toggle="${h.id}" aria-label="Toggle habit ${Utils.escapeHTML(h.name)}" aria-pressed="${done}">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12l4 4 10-9"/></svg>
          </button>
          <div class="dash-habit-emoji" style="background:${Utils.escapeHTML(h.color || '#7c5cff')}22; color:${Utils.escapeHTML(h.color || '#7c5cff')}">${APP.habits && APP.habits.iconSvg ? APP.habits.iconSvg(h.icon) : '•'}</div>
          <span class="dash-habit-name ${done ? 'done' : ''}">${Utils.escapeHTML(h.name)}</span>
          <span class="dash-habit-streak">${streak}d</span>
        </div>`;
    }).join('');
  }

  function renderLandingPreview() {
    const stats = getTodayStats();
    const s = Store.state;
    const scoreNum = document.getElementById('previewScoreNum');
    if (!scoreNum) return;

    scoreNum.textContent = stats.hasScoreData ? stats.score : '—';
    const ring = document.getElementById('previewRing');
    if (ring) {
      const circumference = 2 * Math.PI * 52;
      const value = stats.hasScoreData ? stats.score : 0;
      ring.style.strokeDasharray = circumference.toFixed(2);
      ring.style.strokeDashoffset = (circumference - (value / 100) * circumference).toFixed(2);
    }

    const tasksEl = document.getElementById('previewTasks');
    if (tasksEl) tasksEl.textContent = stats.hasTasks ? `${stats.doneTasks}/${stats.totalTasks}` : '—';
    const habitsEl = document.getElementById('previewHabits');
    if (habitsEl) habitsEl.textContent = stats.hasHabits ? `${stats.habitsDone}/${stats.habitsTotal}` : '—';
    const focusEl = document.getElementById('previewFocus');
    if (focusEl) focusEl.textContent = stats.hasFocusData ? `${stats.focusTodayMin}m` : '—';

    const firstHabit = s.habits[0];
    const habitTitle = document.getElementById('previewHabitTitle');
    const habitSub = document.getElementById('previewHabitSub');
    if (habitTitle) habitTitle.textContent = firstHabit ? firstHabit.name : 'Habit tracking';
    if (habitSub) {
      habitSub.textContent = firstHabit
        ? (firstHabit.completions && firstHabit.completions[Utils.todayISO()] ? 'Checked in today' : 'Ready for your check-in')
        : 'Add your first habit';
    }

    const focusTitle = document.getElementById('previewFocusTitle');
    const focusSub = document.getElementById('previewFocusSub');
    if (focusTitle) focusTitle.textContent = stats.focusTodayMin > 0 ? 'Focus session' : 'Focus mode';
    if (focusSub) {
      focusSub.textContent = stats.focusTodayMin > 0
        ? `${stats.focusTodayMin} minutes logged today`
        : `Start a ${stats.focusGoal}-minute goal`;
    }
  }

  function bind() {
    document.getElementById('dashQuickAddTask').addEventListener('click', () => {
      Router.go('tasks');
      // open add modal after navigation
      setTimeout(() => { if (APP.tasks && APP.tasks.openAddModal) APP.tasks.openAddModal(); }, 120);
    });
    const goalsBtn = document.getElementById('dashOpenGoals');
    if (goalsBtn) goalsBtn.addEventListener('click', () => Router.go('goals'));
    document.getElementById('dashQuickFocus').addEventListener('click', () => {
      Router.go('focus');
      setTimeout(() => { if (APP.focus && APP.focus.start) APP.focus.start(); }, 150);
    });
    document.getElementById('dashViewAllTasks').addEventListener('click', () => Router.go('tasks'));
    document.getElementById('dashViewHabits').addEventListener('click', () => Router.go('habits'));

    const recList = document.getElementById('recommendationsList');
    if (recList) {
      recList.addEventListener('click', (e) => {
        const dismiss = e.target.closest('[data-rec-dismiss]');
        if (dismiss) {
          dismissRecommendation(dismiss.getAttribute('data-rec-dismiss'));
          return;
        }
        const emptyAction = e.target.closest('[data-empty-action]');
        if (emptyAction) {
          openRecommendationAction(emptyAction.getAttribute('data-empty-action'));
        }
      });
    }

    document.getElementById('dashHabitsList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dash-habit-toggle]');
      if (!btn) return;
      const id = btn.getAttribute('data-dash-habit-toggle');
      if (APP.habits && APP.habits.toggleToday) {
        APP.habits.toggleToday(id);
      }
    });
  }


  function renderRecommendations() {
    const s = Store.state;
    const today = Utils.todayISO();
    const stats = getTodayStats();
    const el = document.getElementById('recommendationsList');
    if (!el) return;

    const settings = s.settings || (s.settings = {});
    const dismissed = Array.isArray(settings.dismissedRecommendations) ? settings.dismissedRecommendations : [];

    if (!stats.hasAnyData) {
      el.innerHTML = `
        <div class="recommendations-empty">
          <span class="recommendations-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5"/><circle cx="12" cy="12" r="4"/></svg></span>
          <p class="empty-title">No recommendations yet</p>
          <p class="empty-text">Add a task, habit or goal and LifeSync will start suggesting what matters most.</p>
          <div class="recommendations-empty-actions">
            <button class="btn btn-secondary" data-empty-action="task">Add task</button>
            <button class="btn btn-secondary" data-empty-action="habit">Add habit</button>
            <button class="btn btn-secondary" data-empty-action="goal">Add goal</button>
          </div>
        </div>`;
      return;
    }

    const recs = [];
    const overdue = s.tasks.filter(t => Utils.isOverdue(t));
    if (overdue.length) recs.push({ key: `overdue_${today}`, tone: 'warn', title: 'Clear an overdue task', text: `You have ${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}. Start with "${overdue[0].title}".` });
    const dueToday = s.tasks.filter(t => !t.completed && t.dueDate === today);
    if (dueToday.length) recs.push({ key: `due_${today}`, tone: 'info', title: "Finish today's priorities", text: `${dueToday.length} task${dueToday.length > 1 ? 's are' : ' is'} due today. A quick win builds momentum.` });
    const habitsLeft = s.habits.filter(h => !h.completions || !h.completions[today]).length;
    if (habitsLeft > 0) recs.push({ key: `habits_${today}`, tone: 'good', title: 'Keep your habit streak alive', text: `${habitsLeft} habit${habitsLeft > 1 ? 's' : ''} still waiting. Small check-ins matter most.` });
    if (stats.focusTodayMin < stats.focusGoal) recs.push({ key: `focus_${today}`, tone: 'purple', title: 'Do a focus sprint', text: `You are at ${stats.focusTodayMin} focus minutes today. A 25-minute session will move the needle.` });
    const moodToday = s.moods.find(m => m.date === today);
    if (!moodToday) recs.push({ key: `mood_${today}`, tone: 'pink', title: 'Check in with your mood', text: 'A 10-second mood check-in helps you spot patterns over time.' });
    const activeGoals = s.goals.filter(g => g.status !== 'completed');
    if (activeGoals.length) {
      const low = activeGoals.slice().sort((a, b) => (a.progress || 0) - (b.progress || 0))[0];
      recs.push({ key: `goal_${low.id}_${today}`, tone: 'cyan', title: 'Nudge a goal forward', text: `"${low.title}" is at ${low.progress || 0}%. A small update keeps it moving.` });
    }
    if (!recs.length) {
      recs.push({ key: `in_sync_${today}`, tone: 'good', title: 'You are in sync', text: 'Everything important is on track. Take a moment to plan tomorrow or enjoy the calm.', locked: true });
    }

    const visible = recs.filter(r => r.locked || !dismissed.includes(r.key)).slice(0, 4);

    const icons = {
      warn: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 8v5M12 16h.01"/><path d="M10.3 4.5l-7.4 12.8A2 2 0 004.6 20h14.8a2 2 0 001.7-2.7l-7.4-12.8a2 2 0 00-3.4 0Z"/></svg>',
      info: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>',
      good: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 7l-8.5 8.5-3.5-3.5L4 16"/><path d="M16 7h4v4"/></svg>',
      purple: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
      pink: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M8.5 14s1.5 2 3.5 2 3.5-2 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.4" stroke-linecap="round"/></svg>',
      cyan: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>'
    };

    if (!visible.length) {
      el.innerHTML = `
        <div class="recommendations-empty">
          <span class="recommendations-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 11l2 2 4-5"/><circle cx="12" cy="12" r="8"/></svg></span>
          <p class="empty-title">You're all caught up</p>
          <p class="empty-text">You dismissed today's suggestions. New ones will appear as your data changes.</p>
        </div>`;
      return;
    }

    el.innerHTML = visible.map(r => `
      <div class="recommendation-item rec-${r.tone}">
        <div class="rec-icon">${icons[r.tone] || icons.info}</div>
        <div class="rec-body">
          <p class="rec-title">${Utils.escapeHTML(r.title)}</p>
          <p class="rec-text">${Utils.escapeHTML(r.text)}</p>
        </div>
        ${r.locked ? '' : `<button class="rec-dismiss" data-rec-dismiss="${Utils.escapeHTML(r.key)}" aria-label="Dismiss recommendation" title="Dismiss"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`}
      </div>`).join('');
  }

  function dismissRecommendation(key) {
    if (!key) return;
    const settings = Store.state.settings || (Store.state.settings = {});
    const list = Array.isArray(settings.dismissedRecommendations) ? settings.dismissedRecommendations : [];
    if (!list.includes(key)) list.push(key);
    settings.dismissedRecommendations = list.slice(-200);
    Store.save();
    renderRecommendations();
  }

  function openRecommendationAction(action) {
    if (action === 'habit') {
      Router.go('habits');
      setTimeout(() => { if (APP.habits && APP.habits.openAddModal) APP.habits.openAddModal(); }, 120);
      return;
    }
    if (action === 'goal') {
      Router.go('goals');
      setTimeout(() => { if (APP.goals && APP.goals.openAddModal) APP.goals.openAddModal(); }, 120);
      return;
    }
    Router.go('tasks');
    setTimeout(() => { if (APP.tasks && APP.tasks.openAddModal) APP.tasks.openAddModal(); }, 120);
  }

  function render() {
    renderStats();
    renderDailyProgress();
    renderWeeklyChart();
    renderUpcoming();
    renderDashHabits();
    renderRecommendations();
    renderLandingPreview();
  }

  function init() {
    bind();
  }

  APP.dashboard = { init, render };
})();
