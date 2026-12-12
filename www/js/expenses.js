/**
 * LifeSync - Expenses Module
 */
(function () {
  'use strict';
  const APP = window.LifeSync;
  const { Utils, Store, Modal, Notify } = APP;

  let chart = null;
  let filterType = 'all';
  let selectedType = 'expense';

  const CATEGORY_COLORS = {
    Food: '#fbbf24',
    Transport: '#60a5fa',
    Shopping: '#f472b6',
    Bills: '#fb7185',
    Health: '#34d399',
    Entertainment: '#a78bfa',
    Education: '#22d3ee',
    Salary: '#34d399',
    Freelance: '#22d3ee',
    Other: '#94a3b8'
  };

  function getCategoryColor(cat) {
    return CATEGORY_COLORS[cat] || '#94a3b8';
  }

  function getTotals() {
    const txs = Store.state.expenses;
    const income = txs.filter(t => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const expense = txs.filter(t => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    return { income, expense, balance: income - expense };
  }

  function renderSummary() {
    const { income, expense, balance } = getTotals();
    document.getElementById('expenseIncome').textContent = Utils.formatCurrency(income);
    document.getElementById('expenseTotal').textContent = Utils.formatCurrency(expense);
    document.getElementById('expenseBalance').textContent = Utils.formatCurrency(balance);
    const pill = document.getElementById('expenseBalancePill');
    pill.textContent = balance >= 0 ? 'Positive' : 'Negative';
    pill.className = 'stat-pill ' + (balance >= 0 ? 'positive' : 'negative');
  }

  function renderChart() {
    const ctx = document.getElementById('expenseChart');
    if (!ctx || typeof Chart === 'undefined') return;

    // Breakdown by expense category
    const expenses = Store.state.expenses.filter(t => t.type === 'expense');
    const totals = {};
    expenses.forEach(t => {
      const cat = t.category || 'Other';
      totals[cat] = (totals[cat] || 0) + (Number(t.amount) || 0);
    });
    const labels = Object.keys(totals);
    const data = Object.values(totals);
    const colors = labels.map(getCategoryColor);

    const hasData = labels.length > 0;
    const chartLabels = hasData ? labels : ['No expenses yet'];
    const chartData = hasData ? data : [1];
    const chartColors = hasData ? colors : ['rgba(255,255,255,0.08)'];

    const config = {
      type: 'doughnut',
      data: {
        labels: chartLabels,
        datasets: [{
          data: chartData,
          backgroundColor: chartColors,
          borderColor: 'rgba(20, 28, 50, 0.9)',
          borderWidth: 3,
          hoverOffset: 6,
          spacing: 2,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: hasData,
            backgroundColor: 'rgba(20, 28, 50, 0.95)',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 10,
            callbacks: {
              label: (c) => ` ₹${Utils.formatCurrency(c.parsed)}`
            }
          }
        }
      }
    };

    if (chart) {
      chart.data.labels = chartLabels;
      chart.data.datasets[0].data = chartData;
      chart.data.datasets[0].backgroundColor = chartColors;
      chart.options.plugins.tooltip.enabled = hasData;
      chart.update();
    } else {
      chart = new Chart(ctx, config);
    }

    renderLegend(labels, totals);
  }

  function renderLegend(labels, totals) {
    const el = document.getElementById('expenseLegend');
    if (!labels.length) {
      el.innerHTML = '<span class="muted" style="font-size:12px;">Add expenses to see your spending breakdown.</span>';
      return;
    }
    const total = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
    el.innerHTML = labels.map(label => {
      const val = totals[label];
      const pct = Math.round((val / total) * 100);
      return `
        <span class="expense-legend-item">
          <span class="expense-legend-dot" style="background:${getCategoryColor(label)}"></span>
          ${Utils.escapeHTML(label)} <span style="color:var(--text-dim)">${pct}%</span>
        </span>`;
    }).join('');
  }

  function getFiltered() {
    let list = [...Store.state.expenses];
    if (filterType !== 'all') list = list.filter(t => t.type === filterType);
    list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    return list;
  }

  function renderList() {
    const container = document.getElementById('transactionList');
    const list = getFiltered();

    if (!list.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true"><svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9Z\"/><path d=\"M3 9h18\"/></svg></div>
          <p class="empty-title">No transactions found</p>
          <p class="empty-text">${filterType === 'all' ? 'Add your first income or expense to start tracking.' : 'No transactions match this filter.'}</p>
        </div>`;
      return;
    }

    container.innerHTML = list.map(t => {
      const isIncome = t.type === 'income';
      const icon = isIncome ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 19V5M7 10l5-5 5 5\"/></svg>' : (t.category === 'Food' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M7 3v7a2 2 0 0 0 4 0V3M9 10v11M16 3v8M16 11v10M16 3a2 2 0 0 1 2 2v3a2 2 0 1 1-4 0V5a2 2 0 0 1 2-2Z\"/></svg>' : t.category === 'Transport' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M5 16l1-5h12l1 5M7 16h10M8 16v2M16 16v2\"/><circle cx=\"8.5\" cy=\"13.5\" r=\"1\"/><circle cx=\"15.5\" cy=\"13.5\" r=\"1\"/></svg>' : t.category === 'Shopping' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M6 8h12l-1 11H7L6 8Z\"/><path d=\"M9 8a3 3 0 1 1 6 0\"/></svg>' : t.category === 'Bills' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M7 3h8l4 4v14H7z\"/><path d=\"M15 3v4h4M9 13h6M9 17h6\"/></svg>' : t.category === 'Health' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 5v14M5 12h14\"/></svg>' : t.category === 'Entertainment' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M10 9l5 3-5 3V9Z\"/></svg>' : t.category === 'Education' ? '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M4 6.5A2.5 2.5 0 0 1 6.5 4H20v13H6.5A2.5 2.5 0 0 0 4 19.5v-13Z\"/></svg>' : '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M12 5v14M7 14l5 5 5-5\"/></svg>');
      return `
        <div class="transaction-item" data-tx-id="${t.id}">
          <div class="tx-icon ${isIncome ? 'income' : 'expense'}">${icon}</div>
          <div class="tx-info">
            <p class="tx-title">${Utils.escapeHTML(t.note || t.category || (isIncome ? 'Income' : 'Expense'))}</p>
            <p class="tx-meta">${Utils.escapeHTML(t.category || 'Other')} · ${Utils.formatDate(t.date, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
          </div>
          <div class="tx-amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '-'}₹${Utils.formatCurrency(t.amount)}</div>
          <div class="tx-actions">
            <button class="action-btn" data-action="edit" aria-label="Edit transaction" title="Edit">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4l10.2-10.2a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L4 16v4Z"/></svg>
            </button>
            <button class="action-btn delete" data-action="delete" aria-label="Delete transaction" title="Delete">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
            </button>
          </div>
        </div>`;
    }).join('');
  }

  function openAddModal() {
    document.getElementById('expenseModalTitle').textContent = 'Add Transaction';
    document.getElementById('expenseSaveBtn').textContent = 'Save Transaction';
    document.getElementById('expenseForm').reset();
    document.getElementById('expenseId').value = '';
    document.getElementById('expenseDate').value = Utils.todayISO();
    document.getElementById('expenseFormError').textContent = '';
    setType('expense');
    Modal.open('expenseModal');
  }

  function openEditModal(id) {
    const t = Store.state.expenses.find(x => x.id === id);
    if (!t) return;
    document.getElementById('expenseModalTitle').textContent = 'Edit Transaction';
    document.getElementById('expenseSaveBtn').textContent = 'Update Transaction';
    document.getElementById('expenseId').value = t.id;
    document.getElementById('expenseAmount').value = t.amount;
    document.getElementById('expenseDate').value = t.date || '';
    document.getElementById('expenseCategory').value = t.category || 'Other';
    document.getElementById('expenseNote').value = t.note || '';
    document.getElementById('expenseFormError').textContent = '';
    setType(t.type || 'expense');
    Modal.open('expenseModal');
  }

  function setType(type) {
    selectedType = type;
    document.querySelectorAll('#expenseTypeSeg .segmented-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.type === type);
    });
  }

  function saveFromForm(e) {
    e.preventDefault();
    const id = document.getElementById('expenseId').value.trim();
    const amount = Number(document.getElementById('expenseAmount').value);
    const date = document.getElementById('expenseDate').value || Utils.todayISO();
    const category = document.getElementById('expenseCategory').value;
    const note = document.getElementById('expenseNote').value.trim();
    const err = document.getElementById('expenseFormError');

    if (!Number.isFinite(amount) || amount <= 0) { err.textContent = 'Please enter a valid amount greater than 0.'; return; }
    if (amount > 100000000) { err.textContent = 'Amount is too large.'; return; }
    err.textContent = '';

    if (id) {
      const t = Store.state.expenses.find(x => x.id === id);
      if (t) {
        t.type = selectedType;
        t.amount = Math.round(amount * 100) / 100;
        t.date = date;
        t.category = category;
        t.note = note;
        Notify.toast({ title: 'Transaction updated', message: 'Your changes were saved.', icon: '✓' });
      }
    } else {
      Store.state.expenses.unshift({
        id: Utils.uid('tx'),
        type: selectedType,
        amount: Math.round(amount * 100) / 100,
        date,
        category,
        note,
        createdAt: new Date().toISOString()
      });
      Notify.toast({ title: 'Transaction added', message: `${selectedType === 'income' ? 'Income' : 'Expense'} recorded successfully.`, icon: selectedType === 'income' ? '↑' : '↓' });
    }

    Store.save();
    Modal.close('expenseModal');
    APP.refreshAll();
  }

  async function handleListClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const card = btn.closest('[data-tx-id]');
    if (!card) return;
    const id = card.getAttribute('data-tx-id');
    const action = btn.getAttribute('data-action');
    const tx = Store.state.expenses.find(t => t.id === id);
    if (!tx) return;

    if (action === 'edit') { openEditModal(id); return; }
    if (action === 'delete') {
      const ok = await APP.confirm({
        title: 'Delete transaction?',
        message: `This ${tx.type} of ₹${Utils.formatCurrency(tx.amount)} will be removed.`,
        okText: 'Delete',
        okClass: 'btn-danger'
      });
      if (!ok) return;
      Store.state.expenses = Store.state.expenses.filter(t => t.id !== id);
      Store.save();
      Notify.toast({ title: 'Transaction deleted', message: 'The transaction was removed.', icon: '×' });
      APP.refreshAll();
    }
  }

  function bind() {
    document.getElementById('addExpenseBtn').addEventListener('click', openAddModal);
    document.getElementById('expenseModalClose').addEventListener('click', () => Modal.close('expenseModal'));
    document.getElementById('expenseCancelBtn').addEventListener('click', () => Modal.close('expenseModal'));
    document.getElementById('expenseForm').addEventListener('submit', saveFromForm);
    document.getElementById('transactionList').addEventListener('click', handleListClick);
    document.getElementById('expenseFilterType').addEventListener('change', (e) => { filterType = e.target.value; renderList(); });
    document.getElementById('expenseTypeSeg').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-type]');
      if (!btn) return;
      setType(btn.dataset.type);
    });
  }

  function render() {
    renderSummary();
    renderChart();
    renderList();
  }

  function init() { bind(); }

  APP.expenses = { init, render };
})();
