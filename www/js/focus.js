/**
 * LifeSync - Focus Mode (Pomodoro)
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Notify } = APP;

  let mode = 'focus'; // 'focus' | 'break'
  let durationSec = 25 * 60;
  let remainingSec = 25 * 60;
  let running = false;
  let timerId = null;
  let endTime = null;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 124; // r=124

  function getSettings() {
    const f = Store.state.focus && Store.state.focus.settings ? Store.state.focus.settings : {};
    return {
      focusMin: Math.max(1, Number(f.focusMin) || 25),
      breakMin: Math.max(1, Number(f.breakMin) || 5)
    };
  }

  function setMode(newMode, reset = true) {
    mode = newMode;
    const settings = getSettings();
    durationSec = (mode === 'focus' ? settings.focusMin : settings.breakMin) * 60;
    if (reset) {
      remainingSec = durationSec;
      stopInterval();
      running = false;
      endTime = null;
    }
    syncModeUI();
    renderTimer();
  }

  function syncModeUI() {
    const isFocus = mode === 'focus';
    document.getElementById('focusModeBtn').classList.toggle('active', isFocus);
    document.getElementById('breakModeBtn').classList.toggle('active', !isFocus);
    document.getElementById('focusModeLabel').textContent = isFocus ? 'Focus Session' : 'Short Break';
    document.getElementById('focusSessionLabel').textContent = isFocus ? 'Stay in the zone' : 'Recharge and breathe';
    document.getElementById('focusStartText').textContent = running ? 'Pause' : 'Start';
    updateStartIcon();
  }

  function updateStartIcon() {
    const icon = document.getElementById('focusStartIcon');
    if (!icon) return;
    if (running) {
      icon.innerHTML = '<path d="M8 6h3v12H8V6Zm5 0h3v12h-3V6Z"/>';
    } else {
      icon.innerHTML = '<path d="M8 5l11 7-11 7V5Z"/>';
    }
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function renderTimer() {
    document.getElementById('focusTime').textContent = formatTime(remainingSec);
    const ring = document.getElementById('focusRing');
    if (ring) {
      const progress = durationSec > 0 ? (durationSec - remainingSec) / durationSec : 0;
      const offset = RING_CIRCUMFERENCE * progress;
      ring.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
      ring.style.strokeDashoffset = offset.toFixed(2);
    }
    const onFocusPage = window.LifeSync && LifeSync.Router && LifeSync.Router.current === 'focus';
    if (running || onFocusPage) {
      document.title = `${formatTime(remainingSec)} - ${mode === 'focus' ? 'Focus' : 'Break'} | LifeSync`;
    }
  }

  function start() {
    if (running) return;
    running = true;
    endTime = Date.now() + remainingSec * 1000;
    stopInterval();
    timerId = setInterval(tick, 250);
    syncModeUI();
  }

  function pause() {
    if (!running) return;
    running = false;
    if (endTime) {
      remainingSec = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    }
    stopInterval();
    endTime = null;
    syncModeUI();
    renderTimer();
    document.title = 'LifeSync – Smart Personal Life Assistant';
  }

  function reset() {
    const settings = getSettings();
    durationSec = (mode === 'focus' ? settings.focusMin : settings.breakMin) * 60;
    remainingSec = durationSec;
    running = false;
    endTime = null;
    stopInterval();
    syncModeUI();
    renderTimer();
    document.title = 'LifeSync – Smart Personal Life Assistant';
  }

  function skip() {
    const next = mode === 'focus' ? 'break' : 'focus';
    setMode(next, true);
    Notify.toast({ title: 'Mode switched', message: next === 'focus' ? 'Focus mode ready.' : 'Break mode ready.', icon: '↻' });
  }

  function stopInterval() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function tick() {
    if (!running || !endTime) return;
    const msLeft = endTime - Date.now();
    remainingSec = Math.max(0, Math.round(msLeft / 1000));
    renderTimer();
    if (msLeft <= 0) {
      completeSession();
    }
  }

  function completeSession() {
    stopInterval();
    running = false;
    endTime = null;
    remainingSec = 0;
    renderTimer();

    const settings = getSettings();
    const minutes = mode === 'focus' ? settings.focusMin : settings.breakMin;
    const session = {
      id: Utils.uid('sess'),
      date: Utils.todayISO(),
      minutes,
      type: mode,
      completedAt: new Date().toISOString()
    };
    Store.state.focus.sessions.unshift(session);
    // keep sessions reasonable
    Store.state.focus.sessions = Store.state.focus.sessions.slice(0, 100);
    Store.save();

    if (mode === 'focus') {
      Notify.push({
        type: 'success',
        icon: '◷',
        title: 'Focus session complete',
        message: `You completed a ${minutes}-minute focus session. Great work!`,
        dedupeKey: `focus_done_${session.id}`
      });
      Notify.toast({ title: 'Focus session complete!', message: `You focused for ${minutes} minutes. Take a short break.`, icon: '◎' });
      // auto switch to break
      setMode('break', true);
    } else {
      Notify.toast({ title: 'Break over', message: 'Ready for another focus session?', icon: '•' });
      setMode('focus', true);
    }

    APP.refreshAll();
    document.title = 'LifeSync – Smart Personal Life Assistant';
  }

  function renderStats() {
    const s = Store.state;
    const today = Utils.todayISO();
    const todaySessions = s.focus.sessions.filter(x => x.date === today && x.type === 'focus');
    const todayMin = todaySessions.reduce((sum, x) => sum + (Number(x.minutes) || 0), 0);
    const totalSessions = s.focus.sessions.filter(x => x.type === 'focus').length;
    const goal = s.profile.focusGoalMinutes || 120;
    const pct = Math.min(100, Math.round((todayMin / goal) * 100));

    document.getElementById('focusTodayMinutes').textContent = todayMin;
    document.getElementById('focusTodaySessions').textContent = todaySessions.length;
    document.getElementById('focusTotalSessions').textContent = totalSessions;
    document.getElementById('focusGoalLabel').textContent = `${todayMin} / ${goal} min`;
    document.getElementById('focusGoalBar').style.width = pct + '%';
  }

  function renderSessions() {
    const container = document.getElementById('focusSessionList');
    const sessions = (Store.state.focus.sessions || []).slice(0, 8);
    if (!sessions.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true"><svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 8v4l3 2\"/></svg></div>
          <p class="empty-title">No sessions yet</p>
          <p class="empty-text">Start a focus session to build your deep work streak.</p>
        </div>`;
      return;
    }
    container.innerHTML = sessions.map(sess => {
      const isFocus = sess.type === 'focus';
      return `
        <div class="session-item">
          <div class="session-icon ${isFocus ? 'focus' : 'break'}">${isFocus ? '<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"12\" cy=\"12\" r=\"7\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>' : '<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M7 8h9a3 3 0 1 1 0 6H9a2 2 0 0 1-2-2V8Z\"/><path d=\"M9 17h6\"/></svg>'}</div>
          <div class="session-info">
            <p class="session-title">${isFocus ? 'Focus session' : 'Short break'}</p>
            <p class="session-meta">${Utils.formatDate(sess.date, { month: 'short', day: 'numeric' })}${sess.completedAt ? ' · ' + new Date(sess.completedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}) : ''}</p>
          </div>
          <span class="session-duration">${sess.minutes} min</span>
        </div>`;
    }).join('');
  }

  function bind() {
    document.getElementById('focusStartBtn').addEventListener('click', () => {
      if (running) pause(); else start();
    });
    document.getElementById('focusResetBtn').addEventListener('click', reset);
    document.getElementById('focusSkipBtn').addEventListener('click', skip);
    document.getElementById('focusModeBtn').addEventListener('click', () => { if (mode !== 'focus') setMode('focus', true); });
    document.getElementById('breakModeBtn').addEventListener('click', () => { if (mode !== 'break') setMode('break', true); });

    // keep timer accurate when tab becomes visible
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && running && endTime) {
        tick();
      }
    });
  }

  function render() {
    renderStats();
    renderSessions();
    // ensure timer UI is in sync
    renderTimer();
    syncModeUI();
  }

  function init() {
    const settings = getSettings();
    durationSec = settings.focusMin * 60;
    remainingSec = durationSec;
    bind();
    render();
  }

  APP.focus = { init, render, start, pause, reset, isRunning: () => running };
})();
