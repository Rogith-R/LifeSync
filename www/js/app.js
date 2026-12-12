/**
 * LifeSync - App Core
 * Handles: storage, state, seed data, utilities, routing, notifications, modals, global events.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'lifesync_v1';
  const APP = window.LifeSync = window.LifeSync || {};

  /* -------------------- Utilities -------------------- */
  const Utils = {
    uid(prefix = 'id') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    },
    todayISO() {
      const d = new Date();
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      return d.toISOString().slice(0, 10);
    },
    isoDate(date) {
      const d = new Date(date);
      if (Number.isNaN(d.getTime())) return '';
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      return d.toISOString().slice(0, 10);
    },
    formatDate(dateStr, opts) {
      if (!dateStr) return 'No date';
      const d = new Date(dateStr + 'T00:00:00');
      if (Number.isNaN(d.getTime())) return 'No date';
      return d.toLocaleDateString(undefined, opts || { month: 'short', day: 'numeric', year: 'numeric' });
    },
    formatDateTime(ts) {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    },
    relativeDay(dateStr) {
      if (!dateStr) return '';
      const today = new Date(Utils.todayISO() + 'T00:00:00');
      const d = new Date(dateStr + 'T00:00:00');
      const diff = Math.round((d - today) / 86400000);
      if (diff === 0) return 'Today';
      if (diff === 1) return 'Tomorrow';
      if (diff === -1) return 'Yesterday';
      if (diff < -1) return `${Math.abs(diff)} days overdue`;
      if (diff <= 7) return `In ${diff} days`;
      return Utils.formatDate(dateStr, { month: 'short', day: 'numeric' });
    },
    formatTime(date = new Date()) {
      return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    },
    formatLongDate(date = new Date()) {
      return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    },
    greeting(name) {
      const h = new Date().getHours();
      const base = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
      return `${base}, ${name || 'there'}`;
    },
    escapeHTML(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },
    clamp(n, min, max) { return Math.min(max, Math.max(min, n)); },
    capitalize(str) { return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''; },
    debounce(fn, delay = 250) {
      let t;
      return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
    },
    isOverdue(task) {
      if (!task || task.completed || !task.dueDate) return false;
      return task.dueDate < Utils.todayISO();
    },
    daysBetween(a, b) {
      const da = new Date(a + 'T00:00:00');
      const db = new Date(b + 'T00:00:00');
      return Math.round((db - da) / 86400000);
    },
    getLast7Days() {
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        const iso = d.toISOString().slice(0, 10);
        days.push({
          iso,
          label: d.toLocaleDateString(undefined, { weekday: 'short' }),
          short: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        });
      }
      return days;
    },
    monthKey(dateStr) {
      return (dateStr || '').slice(0, 7);
    },
    formatCurrency(amount) {
      const n = Number(amount) || 0;
      return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
    }
  };

  /* -------------------- Store -------------------- */
  const Store = {
    state: null,

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
      } catch (e) {
        console.warn('LifeSync: failed to load state, using defaults.', e);
        return null;
      }
    },

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (e) {
        console.warn('LifeSync: failed to save state.', e);
      }
    },

    ensure() {
      const loaded = this.load();
      this.state = loaded && loaded.tasks && loaded.profile ? this.normalize(loaded) : this.empty();
      this.save();
      return this.state;
    },

    normalize(s) {
      const base = this.empty();
      const iconMap = { '💧':'water','🏃':'fitness','📚':'read','🧘':'mind','💤':'sleep','🥗':'nutrition','✍️':'journal','💊':'health','🎯':'focus','🧹':'home','✅':'focus' };
      const colorMap = { '#22d3ee':'#22d3ee','#34d399':'#34d399','#a78bfa':'#7c5cff','#f472b6':'#f472b6','#60a5fa':'#60a5fa','#7c5cff':'#7c5cff','#2ab8a8':'#6366f1','#5eead4':'#a78bfa','#fbbf24':'#fbbf24','#7dd3fc':'#60a5fa','#4ade80':'#34d399' };
      const habits = (Array.isArray(s.habits) ? s.habits : []).map(h => ({
        ...h,
        icon: iconMap[h.icon] || h.icon || 'focus',
        color: colorMap[h.color] || h.color || '#7c5cff',
        completions: h.completions && typeof h.completions === 'object' ? h.completions : {}
      }));
      const settings = { ...base.settings, ...(s.settings || {}) };
      settings.dismissedRecommendations = Array.isArray(settings.dismissedRecommendations)
        ? settings.dismissedRecommendations.slice(0, 200)
        : [];
      return {
        profile: { ...base.profile, ...(s.profile || {}) },
        tasks: Array.isArray(s.tasks) ? s.tasks : [],
        habits,
        focus: {
          settings: { ...base.focus.settings, ...((s.focus && s.focus.settings) || {}) },
          sessions: Array.isArray(s.focus && s.focus.sessions) ? s.focus.sessions : []
        },
        expenses: Array.isArray(s.expenses) ? s.expenses : [],
        moods: Array.isArray(s.moods) ? s.moods : [],
        goals: Array.isArray(s.goals) ? s.goals : [],
        notifications: Array.isArray(s.notifications) ? s.notifications : [],
        settings
      };
    },

    reset() {
      this.state = this.sample();
      this.save();
      return this.state;
    },

    clear() {
      this.state = this.empty();
      this.save();
      return this.state;
    },

    // Explicit sample data — only loaded when the user asks for it.
    sample() {
      const today = Utils.todayISO();
      const d = (offset) => {
        const dt = new Date();
        dt.setDate(dt.getDate() + offset);
        dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
        return dt.toISOString().slice(0, 10);
      };
      const past = (offset) => d(-offset);

      const habits = [
        { id: Utils.uid('habit'), name: 'Drink 8 glasses of water', icon: 'water', color: '#22d3ee', createdAt: past(20), completions: {} },
        { id: Utils.uid('habit'), name: 'Exercise 30 minutes', icon: 'fitness', color: '#4ade80', createdAt: past(20), completions: {} },
        { id: Utils.uid('habit'), name: 'Read 20 minutes', icon: 'read', color: '#7c5cff', createdAt: past(20), completions: {} },
        { id: Utils.uid('habit'), name: 'Meditate 10 minutes', icon: 'mind', color: '#fbbf24', createdAt: past(20), completions: {} },
        { id: Utils.uid('habit'), name: 'Sleep before 11 PM', icon: 'sleep', color: '#7dd3fc', createdAt: past(20), completions: {} }
      ];
      // Seed habit completions for the last 7 days (realistic pattern)
      const completionPatterns = [
        [1,1,1,1,0,1,1],
        [1,0,1,1,1,0,1],
        [1,1,0,1,1,1,0],
        [0,1,1,0,1,1,0],
        [1,1,1,0,1,0,1]
      ];
      habits.forEach((h, idx) => {
        const pattern = completionPatterns[idx] || [1,0,1,0,1,0,1];
        for (let i = 6; i >= 0; i--) {
          const day = d(-i);
          if (pattern[6 - i]) h.completions[day] = true;
        }
        // some older history for streaks
        for (let i = 14; i >= 7; i--) {
          if (Math.random() > 0.3) h.completions[d(-i)] = true;
        }
      });

      return {
        profile: { name: 'Alex', focusGoalMinutes: 120 },
        tasks: [
          { id: Utils.uid('task'), title: 'Prepare project presentation', description: 'Create slides and talking points for the LifeSync demo.', priority: 'high', category: 'Work', dueDate: today, completed: false, createdAt: past(2) },
          { id: Utils.uid('task'), title: 'Review monthly budget', description: 'Check subscriptions and categorize last month\'s spending.', priority: 'medium', category: 'Finance', dueDate: d(1), completed: false, createdAt: past(1) },
          { id: Utils.uid('task'), title: 'Go for a 30-minute run', description: 'Easy pace, focus on consistency.', priority: 'medium', category: 'Health', dueDate: today, completed: true, createdAt: past(1) },
          { id: Utils.uid('task'), title: 'Read 20 pages of a book', description: 'Continue the current productivity book.', priority: 'low', category: 'Learning', dueDate: d(2), completed: false, createdAt: past(3) },
          { id: Utils.uid('task'), title: 'Reply to important emails', description: 'Clear inbox and follow up on pending messages.', priority: 'high', category: 'Work', dueDate: past(1), completed: false, createdAt: past(3) },
          { id: Utils.uid('task'), title: 'Plan weekend errands', description: 'Groceries, laundry, and household supplies.', priority: 'low', category: 'Personal', dueDate: d(3), completed: false, createdAt: past(1) }
        ],
        habits,
        focus: {
          settings: { focusMin: 25, breakMin: 5 },
          sessions: [
            { id: Utils.uid('sess'), date: today, minutes: 25, type: 'focus', completedAt: new Date().toISOString() },
            { id: Utils.uid('sess'), date: today, minutes: 25, type: 'focus', completedAt: new Date(Date.now() - 3600000).toISOString() },
            { id: Utils.uid('sess'), date: past(1), minutes: 25, type: 'focus', completedAt: new Date(Date.now() - 86400000).toISOString() },
            { id: Utils.uid('sess'), date: past(2), minutes: 25, type: 'focus', completedAt: new Date(Date.now() - 172800000).toISOString() },
            { id: Utils.uid('sess'), date: past(3), minutes: 25, type: 'focus', completedAt: new Date(Date.now() - 259200000).toISOString() },
            { id: Utils.uid('sess'), date: past(4), minutes: 25, type: 'focus', completedAt: new Date(Date.now() - 345600000).toISOString() }
          ]
        },
        expenses: [
          { id: Utils.uid('tx'), type: 'income', amount: 45000, category: 'Salary', note: 'Monthly salary', date: d(-5), createdAt: past(5) },
          { id: Utils.uid('tx'), type: 'expense', amount: 1200, category: 'Food', note: 'Groceries', date: d(-2), createdAt: past(2) },
          { id: Utils.uid('tx'), type: 'expense', amount: 2500, category: 'Bills', note: 'Electricity bill', date: d(-3), createdAt: past(3) },
          { id: Utils.uid('tx'), type: 'expense', amount: 800, category: 'Transport', note: 'Fuel', date: d(-1), createdAt: past(1) },
          { id: Utils.uid('tx'), type: 'expense', amount: 1500, category: 'Shopping', note: 'Clothes', date: today, createdAt: today },
          { id: Utils.uid('tx'), type: 'income', amount: 5000, category: 'Freelance', note: 'Side project', date: d(-7), createdAt: past(7) },
          { id: Utils.uid('tx'), type: 'expense', amount: 600, category: 'Entertainment', note: 'Movie and snacks', date: d(-4), createdAt: past(4) }
        ],
        moods: [
          { id: Utils.uid('mood'), date: past(5), mood: 'good', note: 'Productive day at work.', createdAt: past(5) },
          { id: Utils.uid('mood'), date: past(4), mood: 'okay', note: 'A bit tired but managed to finish tasks.', createdAt: past(4) },
          { id: Utils.uid('mood'), date: past(3), mood: 'great', note: 'Great workout and good focus.', createdAt: past(3) },
          { id: Utils.uid('mood'), date: past(2), mood: 'low', note: 'Felt stressed about deadlines.', createdAt: past(2) },
          { id: Utils.uid('mood'), date: past(1), mood: 'good', note: 'Better day, made solid progress.', createdAt: past(1) },
          { id: Utils.uid('mood'), date: today, mood: 'great', note: 'Feeling motivated and clear-headed.', createdAt: today }
        ],
        goals: [
          { id: Utils.uid('goal'), title: 'Build a consistent morning routine', description: 'Wake up early, hydrate, and plan the day.', targetDate: d(30), progress: 65, status: 'active', createdAt: past(10) },
          { id: Utils.uid('goal'), title: 'Save ₹20,000 this month', description: 'Reduce unnecessary spending and track expenses daily.', targetDate: d(20), progress: 40, status: 'active', createdAt: past(8) },
          { id: Utils.uid('goal'), title: 'Read 2 books', description: 'Finish two personal development books.', targetDate: d(45), progress: 50, status: 'active', createdAt: past(15) },
          { id: Utils.uid('goal'), title: 'Complete LifeSync UI', description: 'Finish the dashboard and all modules.', targetDate: past(1), progress: 100, status: 'completed', createdAt: past(12) }
        ],
        notifications: [],
        settings: { seeded: true }
      };
    },

    empty() {
      return {
        profile: { name: '', focusGoalMinutes: 120 },
        tasks: [],
        habits: [],
        focus: { settings: { focusMin: 25, breakMin: 5 }, sessions: [] },
        expenses: [],
        moods: [],
        goals: [],
        notifications: [],
        settings: { seeded: false }
      };
    }
  };

  /* -------------------- Notifications & Toasts -------------------- */
  const Notify = {
    toastsEl: null,

    init() {
      this.toastsEl = document.getElementById('toastContainer');
    },

    toast({ title, message = '', icon = 'i', duration = 3400 }) {
      if (!this.toastsEl) this.toastsEl = document.getElementById('toastContainer');
      const el = document.createElement('div');
      el.className = 'toast';
      el.innerHTML = `
        <div class="toast-icon">${icon}</div>
        <div class="toast-content">
          <div class="toast-title">${Utils.escapeHTML(title)}</div>
          ${message ? `<div class="toast-msg">${Utils.escapeHTML(message)}</div>` : ''}
        </div>
      `;
      this.toastsEl.appendChild(el);
      setTimeout(() => { el.remove(); }, duration);
    },

    push({ type = 'info', title, message, icon = 'i', dedupeKey = null }) {
      const state = Store.state;
      state.notifications = state.notifications || [];
      if (dedupeKey) {
        const exists = state.notifications.some(n => n.dedupeKey === dedupeKey);
        if (exists) return;
      }
      state.notifications.unshift({
        id: Utils.uid('notif'),
        type,
        title,
        message,
        icon,
        dedupeKey,
        read: false,
        createdAt: new Date().toISOString()
      });
      // cap
      state.notifications = state.notifications.slice(0, 30);
      Store.save();
      this.render();
    },

    markAllRead() {
      const state = Store.state;
      (state.notifications || []).forEach(n => n.read = true);
      Store.save();
      this.render();
    },

    unreadCount() {
      return (Store.state.notifications || []).filter(n => !n.read).length;
    },

    generateSmart() {
      const s = Store.state;
      const today = Utils.todayISO();
      // Overdue tasks
      s.tasks.forEach(t => {
        if (Utils.isOverdue(t)) {
          this.push({
            type: 'warning',
            icon: '!',
            title: 'Overdue task',
            icon: '!',
            message: `"${t.title}" is overdue. Consider tackling it next.`,
            dedupeKey: `overdue_${t.id}_${today}`
          });
        }
      });
      // Due today tasks (incomplete)
      s.tasks.forEach(t => {
        if (!t.completed && t.dueDate === today) {
          this.push({
            type: 'info',
            icon: '•',
            title: 'Due today',
            icon: '•',
            message: `"${t.title}" is due today.`,
            dedupeKey: `duetoday_${t.id}_${today}`
          });
        }
      });
      // Incomplete habits (only if some exist and it's later in day)
      const hour = new Date().getHours();
      if (hour >= 12 && s.habits.length) {
        const remaining = s.habits.filter(h => !h.completions || !h.completions[today]).length;
        if (remaining > 0) {
          this.push({
            type: 'info',
            icon: '◌',
            title: 'Habits waiting',
            icon: '◌',
            message: `You have ${remaining} habit${remaining > 1 ? 's' : ''} left to complete today.`,
            dedupeKey: `habits_remaining_${today}_${remaining}`
          });
        }
      }
      // Goal completed celebration (only when progress 100 and status completed)
      s.goals.forEach(g => {
        if (g.status === 'completed') {
          this.push({
            type: 'success',
            icon: '◎',
            title: 'Goal completed',
            icon: '◎',
            message: `You completed "${g.title}". Great work!`,
            dedupeKey: `goal_done_${g.id}`
          });
        }
      });
    },

    render() {
      const list = document.getElementById('notificationList');
      const dot = document.getElementById('notificationDot');
      const sub = document.getElementById('notificationSub');
      if (!list) return;
      const items = (Store.state.notifications || []).slice(0, 15);
      const unread = this.unreadCount();

      if (dot) dot.classList.toggle('show', unread > 0);
      if (sub) sub.textContent = unread > 0 ? `${unread} unread notification${unread > 1 ? 's' : ''}` : "You're all caught up";

      if (!items.length) {
        list.innerHTML = `
          <div class="notification-empty">
            <span class="empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 4a4 4 0 0 0-4 4v2.5l-1.5 2.5v1h11v-1L16 10.5V8a4 4 0 0 0-4-4Z"/><path d="M9 14a3 3 0 0 0 6 0"/></svg></span>
            <p>No notifications yet. When something needs your attention, it will show up here.</p>
          </div>`;
        return;
      }

      list.innerHTML = items.map(n => `
        <div class="notification-item ${n.read ? '' : 'unread'}">
          <div class="notif-icon ${this.iconClass(n.type)}">${n.icon || 'i'}</div>
          <div class="notif-content">
            <p class="notif-title"><strong>${Utils.escapeHTML(n.title || 'Notification')}</strong> — ${Utils.escapeHTML(n.message || '')}</p>
            <p class="notif-time">${Utils.formatDateTime(n.createdAt)}</p>
          </div>
        </div>
      `).join('');
    },

    iconClass(type) {
      switch (type) {
        case 'success': return 'green';
        case 'warning': return 'amber';
        case 'danger': return 'red';
        case 'info': return 'cyan';
        default: return 'purple';
      }
    }
  };

  /* -------------------- Small haptic helper -------------------- */
  function haptic(ms = 8) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch (_) { /* ignore */ }
  }

  /* -------------------- Modal / Confirm -------------------- */
  const Modal = {
    open(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.add('show');
      document.body.style.overflow = 'hidden';
      // focus first input
      const focusable = el.querySelector('input:not([type="hidden"]), select, textarea, button');
      if (focusable) setTimeout(() => focusable.focus(), 50);
    },
    close(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('show');
      // restore scroll if no other modals open
      if (!document.querySelector('.modal-overlay.show')) document.body.style.overflow = '';
    },
    closeAll() {
      document.querySelectorAll('.modal-overlay.show').forEach(m => m.classList.remove('show'));
      document.body.style.overflow = '';
    }
  };

  function confirmDialog({ title, message, okText = 'Delete', okClass = 'btn-danger' }) {
    return new Promise((resolve) => {
      const modal = document.getElementById('confirmModal');
      document.getElementById('confirmModalTitle').textContent = title;
      document.getElementById('confirmModalMessage').textContent = message;
      const okBtn = document.getElementById('confirmOkBtn');
      const cancelBtn = document.getElementById('confirmCancelBtn');
      okBtn.textContent = okText;
      okBtn.className = `btn ${okClass}`;

      const cleanup = (result) => {
        okBtn.onclick = null;
        cancelBtn.onclick = null;
        modal.onclick = null;
        Modal.close('confirmModal');
        resolve(result);
      };
      okBtn.onclick = () => cleanup(true);
      cancelBtn.onclick = () => cleanup(false);
      modal.onclick = (e) => { if (e.target === modal) cleanup(false); };
      Modal.open('confirmModal');
    });
  }

  /* -------------------- Router / Navigation -------------------- */
  const Router = {
    current: 'dashboard',
    titles: {
      dashboard: 'Dashboard',
      tasks: 'Tasks',
      habits: 'Habits',
      focus: 'Focus Mode',
      expenses: 'Expenses',
      mood: 'Mood Tracker',
      goals: 'Goals',
      settings: 'Settings'
    },
    // The Goals page is the app's objectives area. Accept friendly aliases so
    // links like #objectives still land on the right page.
    aliases: {
      objectives: 'goals',
      objective: 'goals',
      goal: 'goals'
    },
    canonical(page) {
      return this.aliases[page] || page;
    },
    init() {
      this.bind();
      // Restore the tab from the URL hash (e.g. reopened installed app)
      let initial = 'dashboard';
      const fromHash = this.canonical((window.location.hash || '').replace(/^#/, ''));
      if (fromHash && this.titles[fromHash]) initial = fromHash;
      this.go(initial, false, false);
      try { history.replaceState({ page: initial }, '', `#${initial}`); } catch (_) { /* file:// */ }
      window.addEventListener('popstate', (e) => {
        const statePage = this.canonical((e.state && e.state.page) || '');
        const page = this.titles[statePage] ? statePage : 'dashboard';
        if (page === this.current) return;
        this.go(page, false, false);
      });
      // Direct hash edits / deep links in the same document (e.g. #objectives).
      window.addEventListener('hashchange', () => {
        const raw = (window.location.hash || '').replace(/^#/, '');
        const page = this.canonical(raw);
        if (!this.titles[page]) return;
        if (page !== this.current) this.go(page, false, false);
        if (raw !== page) {
          try { history.replaceState({ page }, '', `#${page}`); } catch (_) { /* file:// */ }
        }
      });
    },
    bind() {
      const nav = document.getElementById('mainNav');
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('.nav-item[data-page]');
        if (!btn) return;
        this.go(btn.dataset.page);
      });

      // Mobile bottom tab bar
      const tabbar = document.getElementById('mobileTabbar');
      if (tabbar) {
        tabbar.addEventListener('click', (e) => {
          const btn = e.target.closest('.tabbar-item[data-page]');
          if (!btn) return;
          haptic(8);
          this.go(btn.dataset.page);
        });
      }

      // Brand goes home
      const brand = document.getElementById('brandHome');
      brand.addEventListener('click', () => this.go('dashboard'));
      brand.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.go('dashboard'); } });

      // Mobile menu
      const mobileBtn = document.getElementById('mobileMenuBtn');
      const closeBtn = document.getElementById('sidebarCloseMobile');
      const overlay = document.getElementById('sidebarOverlay');
      mobileBtn.addEventListener('click', () => this.openSidebar());
      closeBtn.addEventListener('click', () => this.closeSidebar());
      overlay.addEventListener('click', () => this.closeSidebar());

      // Topbar profile
      document.getElementById('topbarProfile').addEventListener('click', () => this.go('settings'));
      document.getElementById('sidebarProfileBtn').addEventListener('click', () => this.go('settings'));
      document.getElementById('sidebarProfileBtn').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.go('settings'); });
    },
    go(page, animate = true, push = true) {
      page = this.canonical(page);
      if (!this.titles[page]) page = 'dashboard';
      const previous = this.current;
      this.current = page;

      // Let the hardware/browser back button walk through visited tabs
      if (push && page !== previous) {
        try { history.pushState({ page }, '', `#${page}`); } catch (_) { /* file:// */ }
      }

      document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.page === page);
      });
      document.querySelectorAll('.tabbar-item[data-page]').forEach(btn => {
        const isActive = btn.dataset.page === page;
        btn.classList.toggle('active', isActive);
        if (isActive) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      });
      document.querySelectorAll('.page').forEach(sec => {
        sec.classList.toggle('active', sec.id === `page-${page}`);
      });
      document.getElementById('pageTitle').textContent = this.titles[page];

      // The focus timer may own the tab title; otherwise keep the app name
      if (page !== 'focus') {
        const focusRunning = APP.focus && typeof APP.focus.isRunning === 'function' && APP.focus.isRunning();
        if (!focusRunning) document.title = 'LifeSync – Smart Personal Life Assistant';
      }

      // Keep the active bottom tab visible on narrow screens
      const activeTab = document.querySelector('.tabbar-item.active');
      const tabbar = document.getElementById('mobileTabbar');
      if (activeTab && tabbar && tabbar.scrollWidth > tabbar.clientWidth + 4) {
        activeTab.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      }

      // Quick-add is context aware: name its action for screen readers
      const quickAdd = document.getElementById('quickAddFab');
      if (quickAdd) {
        const labels = {
          dashboard: 'Add task',
          tasks: 'Add task',
          habits: 'Add habit',
          focus: 'Add task',
          expenses: 'Add transaction',
          mood: 'Add task',
          goals: 'Add goal',
          settings: 'Add task'
        };
        quickAdd.setAttribute('aria-label', labels[page] || 'Add task');
        quickAdd.dataset.context = page;
      }

      this.closeSidebar();
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Render page
      if (typeof APP.renderPage === 'function') APP.renderPage(page);

      // subtle GSAP page transition
      if (animate && window.gsap) {
        const el = document.getElementById(`page-${page}`);
        if (el) {
          gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', clearProps: 'transform' });
        }
      }
    },
    openSidebar() {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('show');
    },
    closeSidebar() {
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebarOverlay').classList.remove('show');
    }
  };

  /* -------------------- Global Topbar / Profile -------------------- */
  function updateProfileUI() {
    const name = (Store.state.profile.name || '').trim() || 'there';
    const initial = (name.trim()[0] || 'L').toUpperCase();
    document.getElementById('greetingText').textContent = Utils.greeting(name);
    document.getElementById('sidebarProfileName').textContent = name;
    document.getElementById('topbarProfileName').textContent = name;
    document.getElementById('sidebarAvatarText').textContent = initial;
    document.getElementById('topbarAvatarText').textContent = initial;
  }

  function updateDateTime() {
    const now = new Date();
    document.getElementById('topbarDate').textContent = Utils.formatLongDate(now);
    document.getElementById('topbarTime').textContent = Utils.formatTime(now);
    // greeting may change across day
    const name = (Store.state && Store.state.profile && Store.state.profile.name) || 'there';
    document.getElementById('greetingText').textContent = Utils.greeting(name);
  }

  function updateNavBadges() {
    const pending = Store.state.tasks.filter(t => !t.completed).length;
    const badge = document.getElementById('navTaskBadge');
    badge.textContent = pending;
    badge.dataset.count = String(pending);
    if (pending === 0) badge.style.display = 'none';
    else badge.style.display = '';

    const tabBadge = document.getElementById('tabTaskBadge');
    if (tabBadge) {
      tabBadge.textContent = pending > 99 ? '99+' : String(pending);
      tabBadge.classList.toggle('show', pending > 0);
    }
  }

  /* -------------------- Mobile quick add -------------------- */
  function initQuickAdd() {
    const fab = document.getElementById('quickAddFab');
    if (!fab) return;
    fab.addEventListener('click', () => {
      haptic(10);
      // Re-use the "Add" button that each module already listens to
      const map = {
        habits: 'addHabitBtn',
        expenses: 'addExpenseBtn',
        goals: 'addGoalBtn'
      };
      const targetId = map[Router.current] || 'addTaskBtn';
      const target = document.getElementById(targetId);
      if (target) target.click();
    });
  }

  /* -------------------- PWA shortcuts (?action=...) -------------------- */
  let pendingAction = '';

  function runAppShortcut() {
    const action = pendingAction;
    if (!action) return;
    if (document.body.classList.contains('landing-open')) return;
    pendingAction = '';

    if (action === 'focus') {
      Router.go('focus');
    } else if (action === 'add-expense') {
      Router.go('expenses');
      const btn = document.getElementById('addExpenseBtn');
      if (btn) btn.click();
    } else if (action === 'add-habit') {
      Router.go('habits');
      const btn = document.getElementById('addHabitBtn');
      if (btn) btn.click();
    } else {
      Router.go('tasks');
      const btn = document.getElementById('addTaskBtn');
      if (btn) btn.click();
    }
    try { history.replaceState({ page: Router.current }, '', `${window.location.pathname}#${Router.current}`); } catch (_) { /* ignore */ }
  }

  function initAppShortcuts() {
    let action = '';
    try {
      action = new URLSearchParams(window.location.search).get('action') || '';
    } catch (_) { return; }
    if (!action) return;
    pendingAction = action;
    setTimeout(runAppShortcut, 900);
  }

  /* -------------------- Global Search -------------------- */
  function initGlobalSearch() {
    const input = document.getElementById('globalSearch');
    input.addEventListener('input', Utils.debounce((e) => {
      const q = e.target.value.trim().toLowerCase();
      if (!q) return;
      // Simple global search: prioritize tasks, then goals
      const task = Store.state.tasks.find(t => t.title.toLowerCase().includes(q));
      if (task) {
        Router.go('tasks');
        const taskSearch = document.getElementById('taskSearch');
        taskSearch.value = e.target.value.trim();
        if (APP.tasks && typeof APP.tasks.render === 'function') APP.tasks.render();
        return;
      }
      const goal = Store.state.goals.find(g => g.title.toLowerCase().includes(q));
      if (goal) {
        Router.go('goals');
        return;
      }
      // fallback: go to tasks and apply filter
      Router.go('tasks');
      const taskSearch = document.getElementById('taskSearch');
      taskSearch.value = e.target.value.trim();
      if (APP.tasks && typeof APP.tasks.render === 'function') APP.tasks.render();
    }, 350));

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { input.value = ''; input.blur(); }
    });

    // keyboard shortcut "/"
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !isTypingContext(document.activeElement)) {
        e.preventDefault();
        input.focus();
      }
    });
  }

  function isTypingContext(el) {
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  /* -------------------- Notifications panel -------------------- */
  function initNotificationsUI() {
    const btn = document.getElementById('notificationBtn');
    const panel = document.getElementById('notificationPanel');
    const markAll = document.getElementById('markAllReadBtn');

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = panel.classList.toggle('show');
      btn.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) Notify.render();
    });
    markAll.addEventListener('click', () => {
      Notify.markAllRead();
      Notify.toast({ title: 'Notifications cleared', message: 'All notifications marked as read.', icon: '✓' });
    });
    document.addEventListener('click', (e) => {
      if (!panel.contains(e.target) && !btn.contains(e.target)) {
        panel.classList.remove('show');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* -------------------- Modal close bindings -------------------- */
  function initModalSystem() {
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          // Don't close confirm by outside click unless it's confirm's own handler; but safe to close others
          if (overlay.id === 'confirmModal') return;
          Modal.close(overlay.id);
        }
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        // close topmost modal
        const open = Array.from(document.querySelectorAll('.modal-overlay.show'));
        const last = open[open.length - 1];
        if (last) {
          if (last.id === 'confirmModal') {
            document.getElementById('confirmCancelBtn').click();
          } else {
            Modal.close(last.id);
          }
        }
        // also close assistant/notifications
        document.getElementById('notificationPanel').classList.remove('show');
        document.getElementById('assistantPanel').classList.remove('show');
        document.getElementById('assistantFab').setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* -------------------- Settings -------------------- */
  function exportData() {
    const data = JSON.stringify(Store.state, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lifesync-backup-' + Utils.todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    Notify.toast({ title: 'Backup exported', message: 'Your LifeSync data was downloaded as a JSON file.', icon: '✓' });
  }

  function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function() {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.tasks)) {
          throw new Error('Invalid backup file');
        }
        Store.state = Store.normalize(parsed);
        Store.save();
        updateProfileUI();
        APP.refreshAll();
        Notify.toast({ title: 'Backup imported', message: 'Your data was restored successfully.', icon: '✓' });
      } catch (err) {
        console.error(err);
        Notify.toast({ title: 'Import failed', message: 'Please select a valid LifeSync backup JSON file.', icon: '!' });
      }
    };
    reader.readAsText(file);
  }

  function initSettings() {
    const nameInput = document.getElementById('settingsName');
    const goalInput = document.getElementById('settingsFocusGoal');
    const saveBtn = document.getElementById('saveSettingsBtn');
    const resetBtn = document.getElementById('resetDemoBtn');
    const clearBtn = document.getElementById('clearDataBtn');
    const exportBtn = document.getElementById('exportDataBtn');
    const importBtn = document.getElementById('importDataBtn');
    const importInput = document.getElementById('importDataInput');

    saveBtn.addEventListener('click', () => {
      const name = nameInput.value.trim();
      const goal = Number(goalInput.value);
      if (!name) {
        Notify.toast({ title: 'Name required', message: 'Please enter a display name.', icon: '!' });
        nameInput.focus();
        return;
      }
      if (!Number.isFinite(goal) || goal < 15 || goal > 600) {
        Notify.toast({ title: 'Invalid focus goal', message: 'Enter a focus goal between 15 and 600 minutes.', icon: '!' });
        goalInput.focus();
        return;
      }
      Store.state.profile.name = name.slice(0, 40);
      Store.state.profile.focusGoalMinutes = Math.round(goal);
      Store.save();
      updateProfileUI();
      APP.refreshAll();
      Notify.toast({ title: 'Settings saved', message: 'Your preferences were updated.', icon: '✓' });
    });

    resetBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Load sample data?',
        message: 'This will replace your current LifeSync data with the sample dataset so you can explore the app.',
        okText: 'Load sample data',
        okClass: 'btn-primary'
      });
      if (!ok) return;
      Store.reset();
      Notify.toast({ title: 'Sample data loaded', message: 'You can now explore LifeSync with example data.', icon: '↻' });
      syncSettingsForm();
      updateProfileUI();
      APP.refreshAll();
      Router.go('dashboard');
    });

    if (exportBtn) exportBtn.addEventListener('click', exportData);
    if (importBtn && importInput) {
      importBtn.addEventListener('click', () => importInput.click());
      importInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        importData(file);
        importInput.value = '';
      });
    }

    clearBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Clear all data?',
        message: 'This will remove all tasks, habits, expenses, moods, goals, and sessions from this browser.',
        okText: 'Clear everything',
        okClass: 'btn-danger'
      });
      if (!ok) return;
      Store.clear();
      Notify.toast({ title: 'Data cleared', message: 'Your LifeSync data was removed from this device.', icon: '×' });
      syncSettingsForm();
      updateProfileUI();
      APP.refreshAll();
      Router.go('dashboard');
    });
  }

  function syncSettingsForm() {
    const s = Store.state;
    const nameInput = document.getElementById('settingsName');
    const goalInput = document.getElementById('settingsFocusGoal');
    if (nameInput) nameInput.value = s.profile.name || '';
    if (goalInput) goalInput.value = s.profile.focusGoalMinutes || 120;
    document.getElementById('settingsTaskCount').textContent = s.tasks.length;
    document.getElementById('settingsHabitCount').textContent = s.habits.length;
    document.getElementById('settingsExpenseCount').textContent = s.expenses.length;
  }

  /* -------------------- App-level actions -------------------- */
  function refreshAll() {
    updateProfileUI();
    updateNavBadges();
    syncSettingsForm();
    Notify.generateSmart();
    Notify.render();

    // Render active page and also keep dashboard data fresh
    if (APP.dashboard && typeof APP.dashboard.render === 'function') APP.dashboard.render();
    const page = Router.current;
    if (page !== 'dashboard' && typeof APP.renderPage === 'function') {
      // ensure current page is updated too
      if (page === 'tasks' && APP.tasks) APP.tasks.render();
      if (page === 'habits' && APP.habits) APP.habits.render();
      if (page === 'focus' && APP.focus) APP.focus.render();
      if (page === 'expenses' && APP.expenses) APP.expenses.render();
      if (page === 'mood' && APP.mood) APP.mood.render();
      if (page === 'goals' && APP.goals) APP.goals.render();
    }
  }

  /* -------------------- AI data context -------------------- */
  // Builds a compact, factual snapshot of the user's real LifeSync data for
  // the assistant. Nothing here is invented: empty sections are reported as
  // empty so the model can ask for what it needs instead of guessing.
  function buildAIContext() {
    const s = Store.state || {};
    const today = Utils.todayISO();
    const month = today.slice(0, 7);
    const tasks = Array.isArray(s.tasks) ? s.tasks : [];
    const habits = Array.isArray(s.habits) ? s.habits : [];
    const expenses = Array.isArray(s.expenses) ? s.expenses : [];
    const moods = Array.isArray(s.moods) ? s.moods : [];
    const goals = Array.isArray(s.goals) ? s.goals : [];
    const sessions = s.focus && Array.isArray(s.focus.sessions) ? s.focus.sessions : [];
    const focusGoal = Number(s.profile && s.profile.focusGoalMinutes) || 120;
    const clean = (value, max) => String(value == null ? '' : value).slice(0, max);
    const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

    const pendingTasks = tasks.filter(t => !t.completed);
    const doneTasks = tasks.filter(t => t.completed);
    const overdueTasks = tasks.filter(t => Utils.isOverdue(t));
    const dueToday = pendingTasks.filter(t => t.dueDate === today);

    const days = Utils.getLast7Days();
    const focusTodayMin = sessions
      .filter(x => x.date === today && x.type === 'focus')
      .reduce((sum, x) => sum + (Number(x.minutes) || 0), 0);
    const last7Focus = days.map(day => ({
      date: day.iso,
      minutes: sessions
        .filter(x => x.date === day.iso && x.type === 'focus')
        .reduce((sum, x) => sum + (Number(x.minutes) || 0), 0)
    }));

    const monthTx = expenses.filter(t => Utils.monthKey(t.date) === month);
    const income = monthTx.filter(t => t.type === 'income').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const spend = monthTx.filter(t => t.type === 'expense').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const spendByCategory = {};
    monthTx.filter(t => t.type === 'expense').forEach(t => {
      const key = clean(t.category || 'Other', 40) || 'Other';
      spendByCategory[key] = (spendByCategory[key] || 0) + (Number(t.amount) || 0);
    });

    const recentMoods = moods
      .slice()
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 10)
      .map(m => ({ date: m.date || '', mood: clean(m.mood, 20), note: clean(m.note, 140) }));

    const context = {
      generatedAt: new Date().toISOString(),
      today,
      localTime: Utils.formatTime(new Date()),
      profile: {
        name: clean(s.profile && s.profile.name, 60) || 'there',
        focusGoalMinutes: focusGoal
      },
      hasAnyData: tasks.length + habits.length + expenses.length + moods.length + goals.length + sessions.length > 0,
      tasks: {
        total: tasks.length,
        pending: pendingTasks.length,
        completed: doneTasks.length,
        overdue: overdueTasks.length,
        dueToday: dueToday.length,
        pendingItems: pendingTasks.slice(0, 40).map(t => ({
          id: clean(t.id, 80),
          title: clean(t.title, 120),
          priority: clean(t.priority, 10),
          category: clean(t.category, 30),
          dueDate: clean(t.dueDate, 10),
          overdue: Utils.isOverdue(t)
        }))
      },
      habits: {
        total: habits.length,
        doneToday: habits.filter(h => h.completions && h.completions[today]).length,
        items: habits.slice(0, 30).map(h => ({
          id: clean(h.id, 80),
          name: clean(h.name, 80),
          doneToday: !!(h.completions && h.completions[today]),
          streak: APP.habits && typeof APP.habits.getStreak === 'function' ? APP.habits.getStreak(h) : 0,
          last7: days.map(day => ({ date: day.iso, done: !!(h.completions && h.completions[day.iso]) }))
        }))
      },
      focus: {
        goalMinutes: focusGoal,
        todayMinutes: Math.round(focusTodayMin),
        sessionsToday: sessions.filter(x => x.date === today && x.type === 'focus').length,
        last7Days: last7Focus,
        totalSessions: sessions.length
      },
      expenses: {
        month,
        income: money(income),
        spent: money(spend),
        balance: money(income - spend),
        transactionsThisMonth: monthTx.length,
        spentByCategory: Object.keys(spendByCategory)
          .sort((a, b) => spendByCategory[b] - spendByCategory[a])
          .slice(0, 8)
          .map(category => ({ category, amount: money(spendByCategory[category]) })),
        recentTransactions: expenses
          .slice()
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
          .slice(0, 20)
          .map(t => ({
            date: clean(t.date, 10),
            type: t.type === 'income' ? 'income' : 'expense',
            amount: money(t.amount),
            category: clean(t.category, 40),
            note: clean(t.note, 80)
          }))
      },
      moods: {
        today: recentMoods.find(m => m.date === today) || null,
        recent: recentMoods
      },
      goals: {
        active: goals.filter(g => g.status !== 'completed').length,
        completed: goals.filter(g => g.status === 'completed').length,
        items: goals.slice(0, 30).map(g => ({
          id: clean(g.id, 80),
          title: clean(g.title, 120),
          description: clean(g.description, 160),
          progress: Utils.clamp(Math.round(Number(g.progress) || 0), 0, 100),
          targetDate: clean(g.targetDate, 10),
          status: g.status === 'completed' ? 'completed' : 'active'
        }))
      }
    };

    return context;
  }

  function renderPage(page) {
    switch (page) {
      case 'dashboard': APP.dashboard && APP.dashboard.render(); break;
      case 'tasks': APP.tasks && APP.tasks.render(); break;
      case 'habits': APP.habits && APP.habits.render(); break;
      case 'focus': APP.focus && APP.focus.render(); break;
      case 'expenses': APP.expenses && APP.expenses.render(); break;
      case 'mood': APP.mood && APP.mood.render(); break;
      case 'goals': APP.goals && APP.goals.render(); break;
      case 'settings': syncSettingsForm(); break;
    }
  }

  /* -------------------- Landing / PWA / Effects -------------------- */
  function initLanding() {
    const landing = document.getElementById('landingPage');
    const getStarted = document.getElementById('getStartedBtn');
    const skip = document.getElementById('landingSkipBtn');
    if (!landing) return;
    const seen = localStorage.getItem('lifesync_landing_seen') === '1';
    if (seen) {
      landing.classList.add('hidden');
      document.body.classList.remove('landing-open');
    } else {
      document.body.classList.add('landing-open');
      // subtle entrance animation
      if (window.gsap && !prefersReducedMotion()) {
        gsap.from('.landing-eyebrow, .landing-title, .landing-sub, .landing-cta, .landing-feature, .preview-card-main, .preview-float', {
          opacity: 0, y: 24, duration: 0.8, stagger: 0.08, ease: 'power2.out', delay: 0.15
        });
      }
    }
    function enterApp() {
      localStorage.setItem('lifesync_landing_seen', '1');
      const finish = () => {
        landing.classList.add('hidden'); landing.style.opacity = ''; document.body.classList.remove('landing-open');
        // A home-screen shortcut may be waiting for the landing to close
        setTimeout(runAppShortcut, 120);
      };
      if (window.gsap && !prefersReducedMotion()) {
        gsap.to(landing, { opacity: 0, duration: 0.35, ease: 'power2.inOut', onComplete: finish });
      } else {
        finish();
      }
    }
    if (getStarted) getStarted.addEventListener('click', enterApp);
    if (skip) skip.addEventListener('click', enterApp);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function hideLoadingScreen() {
    const el = document.getElementById('loadingScreen');
    if (!el) return;
    const hide = () => el.classList.add('hidden');
    // let it paint briefly for the brand moment
    setTimeout(hide, 650);
  }

  function initPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW registration failed', err));
      });
    }
    // Already launched as an installed app: nothing to advertise
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
    if (standalone) return;

    // Install prompt
    let deferredPrompt = null;
    const banner = document.createElement('div');
    banner.className = 'install-banner';
    banner.innerHTML = '<p>Install LifeSync for a full app experience.</p><button class="btn btn-primary" id="installAppBtn" style="height:38px;padding:0 14px;">Install</button><button class="btn-ghost-sm" id="installDismissBtn">Not now</button>';
    document.body.appendChild(banner);
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      // show only after landing is seen
      if (localStorage.getItem('lifesync_landing_seen') === '1') banner.classList.add('show');
    });
    banner.querySelector('#installAppBtn').addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (_) {}
      deferredPrompt = null;
      banner.classList.remove('show');
    });
    banner.querySelector('#installDismissBtn').addEventListener('click', () => banner.classList.remove('show'));
    window.addEventListener('appinstalled', () => { banner.classList.remove('show'); deferredPrompt = null; });
  }

  function celebrate() {
    if (prefersReducedMotion()) return;
    const colors = ['#a78bfa','#22d3ee','#34d399','#f472b6','#fbbf24','#60a5fa'];
    for (let i = 0; i < 36; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-piece';
      p.style.left = (Math.random() * 100) + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.8 + Math.random() * 1.8) + 's';
      p.style.animationDelay = (Math.random() * 0.25) + 's';
      p.style.transform = 'rotate(' + (Math.random()*360) + 'deg)';
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 4000);
    }
  }

  /* -------------------- Init -------------------- */
  function init() {
    Store.ensure();
    initLanding();
    Notify.init();
    initModalSystem();
    initNotificationsUI();
    initSettings();
    initGlobalSearch();
    initQuickAdd();
    Router.init();
    initAppShortcuts();
    updateProfileUI();
    updateDateTime();
    setInterval(updateDateTime, 1000);

    // Init modules
    if (APP.dashboard && APP.dashboard.init) APP.dashboard.init();
    if (APP.tasks && APP.tasks.init) APP.tasks.init();
    if (APP.habits && APP.habits.init) APP.habits.init();
    if (APP.focus && APP.focus.init) APP.focus.init();
    if (APP.expenses && APP.expenses.init) APP.expenses.init();
    if (APP.mood && APP.mood.init) APP.mood.init();
    if (APP.goals && APP.goals.init) APP.goals.init();
    if (APP.assistant && APP.assistant.init) APP.assistant.init();

    refreshAll();
    hideLoadingScreen();
    initPWA();
  }

  // Expose
  APP.Utils = Utils;
  APP.Store = Store;
  APP.Notify = Notify;
  APP.Modal = Modal;
  APP.Router = Router;
  APP.confirm = confirmDialog;
  APP.refreshAll = refreshAll;
  APP.renderPage = renderPage;
  APP.buildAIContext = buildAIContext;
  APP.celebrate = celebrate;
  APP.haptic = haptic;

  // Boot
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
