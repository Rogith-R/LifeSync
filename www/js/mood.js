/**
 * LifeSync - Mood Tracker Module
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Notify } = APP;

  let chart = null;
  let selectedMood = null;

  const MOOD_SCORE = { bad: 1, low: 2, okay: 3, good: 4, great: 5 };
  const MOOD_ICON = { bad: '<svg viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M8 16s1.5-2.2 4-2.2 4 2.2 4 2.2\"/><path d=\"M9 9.5h.01M15 9.5h.01\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>', low: '<svg viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M8.5 15.5c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8\"/><path d=\"M9 9.5h.01M15 9.5h.01\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>', okay: '<svg viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M9 14.5h6\"/><path d=\"M9 9.5h.01M15 9.5h.01\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>', good: '<svg viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M8.5 14c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8\"/><path d=\"M9 9.5h.01M15 9.5h.01\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>', great: '<svg viewBox=\"0 0 24 24\" width=\"26\" height=\"26\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M8 14s1.5 2.2 4 2.2 4-2.2 4-2.2\"/><path d=\"M9 9.5h.01M15 9.5h.01\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>' };
  const MOOD_LABEL = { bad: 'Rough', low: 'Low', okay: 'Okay', good: 'Good', great: 'Great' };

  function renderPicker() {
    const today = Utils.todayISO();
    const existing = Store.state.moods.find(m => m.date === today);
    selectedMood = existing ? existing.mood : selectedMood;

    document.querySelectorAll('.mood-option').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.mood === selectedMood);
    });

    const note = document.getElementById('moodNote');
    if (existing && !note.dataset.touched) {
      note.value = existing.note || '';
    }
    document.getElementById('moodTodayLabel').textContent = Utils.formatDate(today, { weekday: 'long', month: 'short', day: 'numeric' });
    updateSelectedLabel();
  }

  function updateSelectedLabel() {
    const el = document.getElementById('moodSelectedLabel');
    if (!selectedMood) {
      el.textContent = 'No mood selected yet';
      return;
    }
    el.textContent = `Selected: ${MOOD_LABEL[selectedMood]}`;
  }

  function selectMood(mood) {
    selectedMood = mood;
    document.querySelectorAll('.mood-option').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.mood === mood);
    });
    updateSelectedLabel();
  }

  function saveMood() {
    if (!selectedMood) {
      Notify.toast({ title: 'Select a mood', message: 'Please choose how you feel before saving.', icon: '!' });
      return;
    }
    const today = Utils.todayISO();
    const note = document.getElementById('moodNote').value.trim();
    const existing = Store.state.moods.find(m => m.date === today);

    if (existing) {
      existing.mood = selectedMood;
      existing.note = note;
      existing.updatedAt = new Date().toISOString();
      Notify.toast({ title: 'Mood updated', message: 'Your mood check-in for today was updated.', icon: '✓' });
    } else {
      Store.state.moods.unshift({
        id: Utils.uid('mood'),
        date: today,
        mood: selectedMood,
        note,
        createdAt: new Date().toISOString()
      });
      Notify.toast({ title: 'Mood saved', message: 'Thanks for checking in today.', icon: '✓' });
    }

    document.getElementById('moodNote').dataset.touched = '';
    Store.save();
    APP.refreshAll();
  }

  function renderChart() {
    const ctx = document.getElementById('moodChart');
    if (!ctx || typeof Chart === 'undefined') return;
    const days = Utils.getLast7Days();
    const data = days.map(day => {
      const entry = Store.state.moods.find(m => m.date === day.iso);
      return entry ? MOOD_SCORE[entry.mood] || 0 : null;
    });

    const config = {
      type: 'line',
      data: {
        labels: days.map(d => d.label),
        datasets: [{
          label: 'Mood',
          data,
          borderColor: '#c084fc',
          backgroundColor: 'rgba(192, 132, 252, 0.12)',
          fill: true,
          tension: 0.4,
          spanGaps: true,
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#c084fc'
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
              label: (c) => {
                const v = c.parsed.y;
                const names = { 1: 'Rough', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Great' };
                return v ? ` ${names[v] || v}` : ' No entry';
              }
            }
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
            ticks: { color: '#8fa1b3', font: { size: 12 } }
          },
          y: {
            min: 1,
            max: 5,
            ticks: {
              stepSize: 1,
              color: '#8fa1b3',
              font: { size: 11 },
              callback: (v) => ({ 1: 'Rough', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Great' }[v] || '')
            },
            grid: { color: 'rgba(255,255,255,0.05)', drawBorder: false }
          }
        }
      }
    };

    if (chart) {
      chart.data.labels = config.data.labels;
      chart.data.datasets[0].data = data;
      chart.update();
    } else {
      chart = new Chart(ctx, config);
    }
  }

  function renderHistory() {
    const container = document.getElementById('moodHistoryList');
    const entries = [...Store.state.moods]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 8);

    if (!entries.length) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon" aria-hidden="true"><svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M8.5 14c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8\"/><path d=\"M9 9.5h.01M15 9.5h.01\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg></div>
          <p class="empty-title">No mood check-ins yet</p>
          <p class="empty-text">Track how you feel each day to spot patterns over time.</p>
        </div>`;
      return;
    }

    container.innerHTML = entries.map(m => `
      <div class="mood-history-card">
        <div class="mood-history-top">
          <div class="mood-history-emoji">${MOOD_ICON[m.mood] || MOOD_ICON.okay}</div>
          <div>
            <p class="mood-history-mood">${Utils.escapeHTML(MOOD_LABEL[m.mood] || m.mood)}</p>
            <p class="mood-history-date">${Utils.formatDate(m.date, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
          </div>
        </div>
        <p class="mood-history-note">${m.note ? Utils.escapeHTML(m.note) : '<span style="color:var(--text-dim)">No note added.</span>'}</p>
      </div>
    `).join('');
  }

  function bind() {
    document.getElementById('moodOptions').addEventListener('click', (e) => {
      const btn = e.target.closest('.mood-option');
      if (!btn) return;
      selectMood(btn.dataset.mood);
    });

    document.getElementById('saveMoodBtn').addEventListener('click', saveMood);
    document.getElementById('moodNote').addEventListener('input', () => {
      document.getElementById('moodNote').dataset.touched = '1';
    });
  }

  function render() {
    renderPicker();
    renderChart();
    renderHistory();
  }

  function init() { bind(); }

  APP.mood = { init, render };
})();
