// app.js
document.addEventListener('DOMContentLoaded', () => {
  const store = Store;
  const sms = SMS;
  const monthInput = document.getElementById('month');
  const currencyInput = document.getElementById('currency');
  const txForm = document.getElementById('tx-form');
  const txList = document.getElementById('tx-list');
  const catList = document.getElementById('cat-list');
  const exportCsv = document.getElementById('export-csv');
  const smsText = document.getElementById('sms-text');
  const smsAdd = document.getElementById('sms-add');
  const toastEl = document.getElementById('toast');

  // Set current month and date
  const today = new Date();
  const pad = n => String(n).padStart(2, '0');
  const currentMonth = today.getFullYear() + '-' + pad(today.getMonth() + 1);  // local time
  monthInput.value = currentMonth;
  const todayDate = currentMonth + '-' + pad(today.getDate());
  document.getElementById('date').value = todayDate;

  // Load settings
  const settings = store.getSettings();
  currencyInput.value = settings.currency;

  // Render the UI
  function render() {
    const month = monthInput.value;
    const summary = store.monthSummary(month);
    document.getElementById('sum-income').textContent = formatMoney(summary.income);
    document.getElementById('sum-expense').textContent = formatMoney(summary.expense);
    document.getElementById('sum-balance').textContent = formatMoney(summary.balance);

    // Render transactions
    txList.innerHTML = '';
    const transactions = store.all().filter(tx => tx.date.startsWith(month));
    if (transactions.length === 0) {
      txList.innerHTML = '<li>No transactions</li>';
    } else {
      transactions.forEach(tx => {
        const li = document.createElement('li');
        li.className = tx.type;
        [['date', tx.date], ['category', tx.category], ['note', tx.note],
         ['amount ' + tx.type, (tx.type === 'income' ? '+' : '-') + formatMoney(tx.amount)]].forEach(([cls, text]) => {
          const span = document.createElement('span');
          span.className = cls;
          span.textContent = text;
          li.appendChild(span);
        });
        const del = document.createElement('button');
        del.className = 'delete';
        del.textContent = 'Delete';
        li.appendChild(del);
        const deleteBtn = li.querySelector('.delete');
        deleteBtn.addEventListener('click', () => {
          if (confirm('Are you sure you want to delete this transaction?')) {
            store.remove(tx.id);
            render();
          }
        });
        txList.appendChild(li);
      });
    }

    // Render categories
    catList.innerHTML = '';
    const categories = store.byCategory(month, 'expense');
    if (categories.length === 0) {
      catList.innerHTML = '<li>No expense categories</li>';
    } else {
      categories.forEach(cat => {
        const li = document.createElement('li');
        [['category', cat.category], ['total', formatMoney(cat.total)],
         ['percent', Math.round((cat.total / summary.expense) * 100) + '%']].forEach(([cls, text]) => {
          const span = document.createElement('span');
          span.className = cls;
          span.textContent = text;
          li.appendChild(span);
        });
        catList.appendChild(li);
      });
    }
  }

  // Format money with currency and two decimals
  function formatMoney(amount) {
    const settings = store.getSettings();
    const currency = settings.currency;
    const text = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (amount < 0 ? '-' : '') + currency + ' ' + text;
  }

  // Handle form submission
  txForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const type = document.querySelector('input[name="type"]:checked').value;
    try {
      store.add({
        type,
        amount: parseFloat(document.getElementById('amount').value),
        category: document.getElementById('category').value,
        note: document.getElementById('note').value.trim(),
        date: document.getElementById('date').value,
      });
      toast('Added');
      document.getElementById('amount').value = '';
      document.getElementById('note').value = '';
      render();
    } catch (error) {
      alert(error.message);
    }
  });

  // Category list follows the income/expense choice
  function fillCategories() {
    const type = document.querySelector('input[name="type"]:checked').value;
    const select = document.getElementById('category');
    select.innerHTML = '';
    store.categories(type).forEach(c => select.add(new Option(c, c)));
  }
  document.querySelectorAll('input[name="type"]').forEach(r => r.addEventListener('change', fillCategories));
  fillCategories();

  // Handle month change
  monthInput.addEventListener('change', render);

  // Export to CSV
  exportCsv.addEventListener('click', () => {
    const csv = store.toCSV();
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'money-tracker.csv';
    a.click();
    URL.revokeObjectURL(url);
  });

  // Handle currency change
  currencyInput.addEventListener('input', () => {
    store.saveSettings({ currency: currencyInput.value });
  });

  // Handle SMS add
  smsAdd.addEventListener('click', () => {
    const text = smsText.value;
    if (text.trim()) {
      addFromSms(text);
      smsText.value = '';
    }
  });

  // Handle SMS from URL hash
  if (location.hash.startsWith('#sms=')) {
    const text = decodeURIComponent(location.hash.substring(5));
    addFromSms(text);
    history.replaceState(null, '', location.pathname + location.search);
  }

  // Handle SMS parsing and adding
  function addFromSms(text) {
    const result = sms.parse(text);
    if (!result) {
      toast('Not a purchase or payment SMS');
      return;
    }

    const settings = store.getSettings();
    const tx = {
      type: result.type,
      amount: parseFloat(result.amount),
      category: sms.guessCategory(result.merchant, result.type),
      note: result.merchant + (result.currency !== 'LKR' ? ' (' + result.currency + ')' : ''),
      date: result.date,
      ref: sms.ref(text)
    };

    try {
      store.add(tx);
      monthInput.value = tx.date.slice(0, 7);
      render();
      toast('Added ' + formatMoney(tx.amount) + ' ' + result.merchant);
    } catch (error) {
      toast(error.message === 'duplicate' ? 'Already added' : error.message);
    }
  }

  // Show toast message
  function toast(message) {
    toastEl.textContent = message;
    toastEl.style.display = 'block';
    setTimeout(() => {
      toastEl.style.display = 'none';
    }, 2000);
  }

  // Register service worker for offline support (if supported)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then(registration => {
        console.log('Service Worker registered with scope: ', registration.scope);
      }).catch(error => {
        console.error('Service Worker registration failed:', error);
      });
    });
  }

  // Initial render
  render();
});
