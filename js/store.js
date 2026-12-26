/* CapitalBook localStorage store, backup/restore & sample dataset */
(function (global) {
  'use strict';

  const U = global.CB_UTILS;
  const STORAGE_KEY = 'capitalbook_ledger_v1';

  function defaultAccounts() {
    return [
      { id: 'acc_cash', name: 'Cash in Hand', type: 'cash', holder: 'Self', details: '' },
      { id: 'acc_gpay_self', name: 'GPay - Personal', type: 'gpay', holder: 'Self', details: '' },
      { id: 'acc_bank_self', name: 'Primary Bank A/c', type: 'bank', holder: 'Self', details: '' },
    ];
  }

  function defaultState() {
    return {
      version: 1,
      settings: {
        businessName: 'CapitalBook',
        currencySymbol: '₹',
        calcMethod: 'posting_date_balance', // 'posting_date_balance' | 'daily_prorata'
        roundInterest: 'nearest_rupee', // 'nearest_rupee' | 'paise'
        defaultYearType: 'fy', // 'fy' | 'cy'
      },
      accounts: defaultAccounts(),
      clients: [],
      transactions: [],
      updatedAt: new Date().toISOString(),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return normalizeState(parsed);
    } catch (err) {
      console.warn('Could not load saved CapitalBook data:', err);
      return defaultState();
    }
  }

  function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    return {
      version: 1,
      settings: {
        ...base.settings,
        ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
      },
      accounts: Array.isArray(raw.accounts) && raw.accounts.length > 0
        ? raw.accounts
        : base.accounts,
      clients: Array.isArray(raw.clients) ? raw.clients : [],
      transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
      updatedAt: raw.updatedAt || new Date().toISOString(),
    };
  }

  function saveState(state) {
    try {
      state.updatedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error('Failed to save to localStorage:', err);
      return false;
    }
  }

  function exportJSONBackup(state) {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const filename = `CapitalBook_Backup_${U.todayISO()}.json`;
    global.CB_XLSX.downloadBlob(blob, filename);
  }

  function parseJSONBackup(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.clients) || !Array.isArray(parsed.transactions)) {
      throw new Error('Invalid CapitalBook backup file.');
    }
    return normalizeState(parsed);
  }

  function createSampleData() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;

    // Build realistic dates across the past 6 months using safe anchored helper
    const dAgo = (monthsBack, day) => {
      const total = y * 12 + (m - 1) - monthsBack;
      const ty = Math.floor(total / 12);
      const tm = (total % 12) + 1;
      const td = Math.min(day, U.daysInMonth(ty, tm));
      return U.formatISO(ty, tm, td);
    };

    const accounts = [
      { id: 'acc_cash', name: 'Cash in Hand', type: 'cash', holder: 'Self', details: 'Home safe' },
      { id: 'acc_gpay_self', name: 'GPay - Personal', type: 'gpay', holder: 'Self', details: 'ravi@okhdfcbank' },
      { id: 'acc_bank_hdfc', name: 'HDFC Savings', type: 'bank', holder: 'Self', details: 'A/c ••4821' },
      { id: 'acc_bank_spouse', name: 'SBI Savings', type: 'bank', holder: 'Lakshmi (Spouse)', details: 'A/c ••9014' },
    ];

    const clients = [
      {
        id: 'cl_ramesh',
        name: 'Ramesh Traders',
        phone: '98401 23456',
        address: 'Market Road',
        notes: 'Monthly payment usually via GPay',
        interestRate: 2.0,
        status: 'active',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'cl_kavitha',
        name: 'Kavitha Boutique',
        phone: '97910 88412',
        address: 'Anna Nagar',
        notes: 'Prefers bank transfer',
        interestRate: 1.5,
        status: 'active',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'cl_suresh',
        name: 'Suresh Hardware',
        phone: '94440 77109',
        address: 'Main Bazaar',
        notes: 'Cash collections',
        interestRate: 2.5,
        status: 'active',
        createdAt: new Date().toISOString(),
      },
    ];

    const transactions = [
      // Ramesh: ₹1,00,000 given 5 months ago on 10th @ 2%, additional ₹50,000 given 2 months ago on 22nd @ 2%
      {
        id: 'tx_r1', type: 'capital', clientId: 'cl_ramesh',
        date: dAgo(5, 10), amount: 100000, interestRate: 2.0,
        mode: 'bank', accountId: 'acc_bank_hdfc',
        notes: 'Initial capital transfer', createdAt: '2026-01-01T10:00:00Z',
      },
      {
        id: 'tx_r2', type: 'collection', clientId: 'cl_ramesh',
        date: dAgo(4, 12), interestAmount: 2000, principalAmount: 0,
        mode: 'gpay', accountId: 'acc_gpay_self', reference: 'GP410293',
        notes: 'Month 1 interest', createdAt: '2026-01-02T10:00:00Z',
      },
      {
        id: 'tx_r3', type: 'collection', clientId: 'cl_ramesh',
        date: dAgo(3, 14), interestAmount: 2000, principalAmount: 0,
        mode: 'bank', accountId: 'acc_bank_spouse', reference: 'NEFT8812',
        notes: 'Sent to spouse SBI', createdAt: '2026-01-03T10:00:00Z',
      },
      {
        id: 'tx_r4', type: 'capital', clientId: 'cl_ramesh',
        date: dAgo(2, 22), amount: 50000, interestRate: 2.0,
        mode: 'bank', accountId: 'acc_bank_spouse',
        notes: 'Additional stock capital', createdAt: '2026-01-04T10:00:00Z',
      },
      {
        id: 'tx_r5', type: 'collection', clientId: 'cl_ramesh',
        date: dAgo(1, 15), interestAmount: 2000, principalAmount: 20000,
        mode: 'bank', accountId: 'acc_bank_hdfc', reference: 'IMPS5521',
        notes: 'Partial principal return + interest', createdAt: '2026-01-05T10:00:00Z',
      },

      // Kavitha: ₹2,00,000 given 4 months ago on 5th @ 1.5%
      {
        id: 'tx_k1', type: 'capital', clientId: 'cl_kavitha',
        date: dAgo(4, 5), amount: 200000, interestRate: 1.5,
        mode: 'bank', accountId: 'acc_bank_hdfc',
        notes: 'Shop expansion capital', createdAt: '2026-01-01T11:00:00Z',
      },
      {
        id: 'tx_k2', type: 'collection', clientId: 'cl_kavitha',
        date: dAgo(3, 6), interestAmount: 3000, principalAmount: 0,
        mode: 'gpay', accountId: 'acc_gpay_self', reference: 'GP512004',
        notes: 'Interest collected', createdAt: '2026-01-02T11:00:00Z',
      },
      {
        id: 'tx_k3', type: 'collection', clientId: 'cl_kavitha',
        date: dAgo(2, 7), interestAmount: 3000, principalAmount: 50000,
        mode: 'bank', accountId: 'acc_bank_hdfc', reference: 'RTGS0091',
        notes: 'Part return received', createdAt: '2026-01-03T11:00:00Z',
      },
      {
        id: 'tx_k4', type: 'collection', clientId: 'cl_kavitha',
        date: dAgo(1, 8), interestAmount: 2250, principalAmount: 0,
        mode: 'gpay', accountId: 'acc_gpay_self', reference: 'GP600118',
        notes: 'Monthly interest on ₹1.5L', createdAt: '2026-01-04T11:00:00Z',
      },

      // Suresh: ₹75,000 given 3 months ago on 18th @ 2.5% in Cash
      {
        id: 'tx_s1', type: 'capital', clientId: 'cl_suresh',
        date: dAgo(3, 18), amount: 75000, interestRate: 2.5,
        mode: 'cash', accountId: 'acc_cash',
        notes: 'Handed cash at shop', createdAt: '2026-01-01T12:00:00Z',
      },
      {
        id: 'tx_s2', type: 'collection', clientId: 'cl_suresh',
        date: dAgo(2, 20), interestAmount: 1875, principalAmount: 0,
        mode: 'cash', accountId: 'acc_cash',
        notes: 'Cash received', createdAt: '2026-01-02T12:00:00Z',
      },
    ];

    return {
      version: 1,
      settings: defaultState().settings,
      accounts,
      clients,
      transactions,
      updatedAt: new Date().toISOString(),
    };
  }

  global.CB_STORE = {
    STORAGE_KEY,
    defaultState,
    defaultAccounts,
    loadState,
    saveState,
    exportJSONBackup,
    parseJSONBackup,
    createSampleData,
  };
})(window);
