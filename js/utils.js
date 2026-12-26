/* CapitalBook utilities: timezone-safe dates, formatting, escaping */
(function (global) {
  'use strict';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseISO(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return { y, m: mo, d };
  }

  function formatISO(y, m, d) {
    return `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
  }

  function daysInMonth(y, m) {
    return new Date(y, m, 0).getDate();
  }

  /**
   * Adds months to an anchor date while preserving anchorDay (e.g., Jan 31 + 1m -> Feb 28/29, +2m -> Mar 31)
   */
  function addMonthsAnchored(anchorY, anchorM, anchorDay, monthsToAdd) {
    const totalMonths = (anchorY * 12 + (anchorM - 1)) + monthsToAdd;
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;
    const d = Math.min(anchorDay, daysInMonth(y, m));
    return formatISO(y, m, d);
  }

  function toUtcDayNumber(iso) {
    const p = parseISO(iso);
    if (!p) return 0;
    return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 86400000);
  }

  function diffDays(startISO, endISO) {
    return toUtcDayNumber(endISO) - toUtcDayNumber(startISO);
  }

  function compareISO(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatDateDisplay(iso) {
    const p = parseISO(iso);
    if (!p) return iso || '—';
    return `${pad2(p.d)} ${MONTH_SHORT[p.m - 1]} ${p.y}`;
  }

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function roundMoney(n) {
    const num = Number(n) || 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  function formatMoney(amount, symbol = '₹', locale = 'en-IN', decimals = 2) {
    const num = roundMoney(amount);
    const neg = num < 0;
    const abs = Math.abs(num);
    // Show whole numbers cleanly when decimals === 'auto'
    const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
    const frac = decimals === 'auto' ? (isWhole ? 0 : 2) : decimals;
    const formatted = abs.toLocaleString(locale, {
      minimumFractionDigits: frac,
      maximumFractionDigits: frac,
    });
    return `${neg ? '-' : ''}${symbol}${formatted}`;
  }

  function formatMoneyCompact(amount, symbol = '₹') {
    const num = roundMoney(amount);
    const neg = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    if (abs >= 10000000) return `${neg}${symbol}${(abs / 10000000).toFixed(2).replace(/\.00$/, '')}Cr`;
    if (abs >= 100000) return `${neg}${symbol}${(abs / 100000).toFixed(2).replace(/\.00$/, '')}L`;
    return formatMoney(num, symbol, 'en-IN', 'auto');
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function yearRange(year, yearType) {
    const y = Number(year);
    if (yearType === 'fy') {
      return {
        start: `${y}-04-01`,
        end: `${y + 1}-03-31`,
        label: `FY ${y}-${String(y + 1).slice(-2)}`,
        fileTag: `FY${y}-${String(y + 1).slice(-2)}`,
      };
    }
    return {
      start: `${y}-01-01`,
      end: `${y}-12-31`,
      label: `Year ${y}`,
      fileTag: `${y}`,
    };
  }

  function slugify(str) {
    return String(str || 'all')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'data';
  }

  function modeLabel(mode) {
    if (mode === 'gpay') return 'GPay';
    if (mode === 'bank') return 'Bank Transfer';
    if (mode === 'cash') return 'Cash';
    return mode || '—';
  }

  global.CB_UTILS = {
    todayISO,
    parseISO,
    formatISO,
    daysInMonth,
    addMonthsAnchored,
    diffDays,
    compareISO,
    formatDateDisplay,
    ordinal,
    roundMoney,
    formatMoney,
    formatMoneyCompact,
    uid,
    escapeHTML,
    yearRange,
    slugify,
    modeLabel,
  };
})(window);
