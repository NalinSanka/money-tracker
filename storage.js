const Store = {
  all() {
    try {
      const json = localStorage.getItem('money.transactions');
      return json ? JSON.parse(json) : [];
    } catch {
      return [];
    }
  },

  add(tx) {
    const transactions = this.all();
    if (tx.ref) {
      const existing = transactions.find(t => t.ref === tx.ref);
      if (existing) throw new Error("duplicate");
    }

    if (!tx.type || !['income', 'expense'].includes(tx.type)) {
      throw new Error("invalid type");
    }

    if (tx.amount <= 0 || tx.amount % 1 >= 1) {
      throw new Error("invalid amount");
    }

    if (!tx.date) {
      throw new Error("date required");
    }

    tx.id = Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
    tx.amount = Math.round(tx.amount * 100) / 100;

    transactions.push(tx);
    localStorage.setItem('money.transactions', JSON.stringify(transactions));
    return tx;
  },

  remove(id) {
    const transactions = this.all();
    const index = transactions.findIndex(t => t.id === id);
    if (index === -1) return;
    transactions.splice(index, 1);
    localStorage.setItem('money.transactions', JSON.JSON.stringify(transactions));
  },

  monthSummary(month) {
    const transactions = this.all();
    const filtered = transactions.filter(t => {
      const tMonth = t.date.substring(0, 7);
      return tMonth === month;
    });

    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    }

    const balance = income - expense;
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      balance: Math.round(balance * 100) / 100
    };
  },

  byCategory(month, type) {
    const transactions = this.all();
    const filtered = transactions.filter(t => {
      const tMonth = t.date.substring(0, 7);
      return tMonth === month && t.type === type;
    });

    const categories = {};
    for (const t of filtered) {
      categories[t.category] = (categories[t.category] || 0) + t.amount;
    }

    const result = Object.entries(categories).map(([category, total]) => ({
      category,
      total: Math.round(total * 100) / 100
    }));

    result.sort((a, b) => b.total - a.total);
    return result;
  },

  toCSV() {
    const transactions = this.all();
    const csv = [
      '"date","type","category","amount","note"',
      ...transactions.map(t => {
        const date = t.date;
        const type = t.type;
        const category = t.category;
        const amount = Math.round(t.amount * 100) / 100;
        const note = t.note || '';
        return `"${date}","${type}","${category}","${amount}","${note}"`;
      })
    ].join('\n');
    return csv;
  },

  categories(type) {
    if (type === 'expense') {
      return ['Food', 'Transport', 'Shopping', 'Bills', 'Health', 'Entertainment', 'Noorya Gift stock', 'Other'];
    } else if (type === 'income') {
      return ['Salary', 'Noorya Gift sales', 'Freelance', 'Gift', 'Other'];
    }
    return [];
  },

  getSettings() {
    try {
      const json = localStorage.getItem('money.settings');
      return json ? JSON.parse(json) : { currency: 'Rs' };
    } catch {
      return { currency: 'Rs' };
    }
  },

  saveSettings(settings) {
    localStorage.setItem('money.settings', JSON.stringify(settings));
  }
};
