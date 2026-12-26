/* CapitalBook — Main SPA controller */
(function () {
  'use strict';

  const U = window.CB_UTILS;
  const E = window.CB_ENGINE;
  const S = window.CB_STORE;
  const X = window.CB_XLSX;

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>',
    arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    userPlus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
  };

  let state = S.loadState();

  const ui = {
    view: 'dashboard', // 'dashboard' | 'clients' | 'client_detail' | 'entries' | 'accounts' | 'export'
    selectedClientId: null,
    clientDetailTab: 'ledger', // 'ledger' | 'tranches' | 'postings'
    clientSearch: '',
    clientFilter: 'all', // 'all' | 'pending' | 'active' | 'closed'
    clientSort: 'pending_desc',
    entryFilters: {
      type: 'all',
      clientId: 'all',
      mode: 'all',
      accountId: 'all',
      from: '',
      to: '',
    },
    exportOpts: {
      scope: 'all', // 'all' or clientId
      periodType: 'full', // 'full' | 'year'
      yearType: state.settings.defaultYearType || 'fy',
      year: new Date().getFullYear(),
    },
  };

  // DOM refs
  const mainView = document.getElementById('mainView');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const modalFooter = document.getElementById('modalFooter');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const toastContainer = document.getElementById('toastContainer');

  // Helper formatters bound to current settings
  const sym = () => state.settings.currencySymbol || '₹';
  const fmt = (n, dec = 'auto') => U.formatMoney(n, sym(), 'en-IN', dec);
  const fmt2 = (n) => U.formatMoney(n, sym(), 'en-IN', 2);

  function accountsById() {
    const map = {};
    for (const a of state.accounts) map[a.id] = a;
    return map;
  }

  function accountBadgeText(accId, mode) {
    const a = accountsById()[accId];
    if (!a) return mode ? U.modeLabel(mode) : '—';
    const holder = a.holder ? ` · ${a.holder}` : '';
    return `${a.name}${holder}`;
  }

  function modeBadgeClass(mode) {
    if (mode === 'gpay') return 'badge-blue';
    if (mode === 'bank') return 'badge-teal';
    return 'badge-gray';
  }

  function initials(name) {
    return (String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
  }

  function getPortfolio() {
    return E.computePortfolio(state.clients, state.transactions, U.todayISO(), state.settings);
  }

  function persist() {
    const ok = S.saveState(state);
    if (!ok) showToast('Warning: browser storage is full!', true);
    updateBrandTitles();
  }

  function updateBrandTitles() {
    const name = state.settings.businessName || 'CapitalBook';
    document.getElementById('sidebarBrandName').textContent = name;
    document.getElementById('mobileBrandName').textContent = name;
    document.title = `${name} — Lending & Interest Ledger`;
  }

  function showToast(msg, isError = false) {
    const el = document.createElement('div');
    el.className = `toast${isError ? ' error' : ''}`;
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function navigate(view, opts = {}) {
    ui.view = view;
    if (opts.clientId !== undefined) ui.selectedClientId = opts.clientId;
    if (opts.tab) ui.clientDetailTab = opts.tab;
    if (opts.exportScope) ui.exportOpts.scope = opts.exportScope;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function updateNavHighlight() {
    const activeNav = ui.view === 'client_detail' ? 'clients' : ui.view;
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === activeNav);
    });
  }

  /* =====================================================================
   * MODAL SYSTEM
   * ===================================================================== */
  function openModal({ title, bodyHTML, footerHTML, onMount }) {
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHTML;
    modalFooter.innerHTML = footerHTML || '';
    modalBackdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
    if (typeof onMount === 'function') onMount(modalBody, modalFooter);
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    document.body.style.overflow = '';
    modalBody.innerHTML = '';
    modalFooter.innerHTML = '';
  }

  modalCloseBtn.addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop.classList.contains('open')) closeModal();
  });

  function confirmDialog(title, message, confirmLabel, onConfirm) {
    openModal({
      title,
      bodyHTML: `<p style="margin:0;color:var(--text-secondary);font-size:14.5px;line-height:1.5;">${U.escapeHTML(message)}</p>`,
      footerHTML: `
        <button class="btn btn-secondary" id="cfCancel">Cancel</button>
        <button class="btn btn-danger-solid" id="cfOk">${U.escapeHTML(confirmLabel || 'Confirm')}</button>
      `,
      onMount: (_, foot) => {
        foot.querySelector('#cfCancel').onclick = closeModal;
        foot.querySelector('#cfOk').onclick = () => {
          closeModal();
          onConfirm();
        };
      },
    });
  }

  /* =====================================================================
   * ACCOUNT SELECT + INLINE QUICK ADD HELPER (shared by Capital & Collection modals)
   * ===================================================================== */
  function buildAccountOptionsHTML(selectedId, preferredMode) {
    const sorted = [...state.accounts].sort((a, b) => {
      const am = a.type === preferredMode ? 0 : 1;
      const bm = b.type === preferredMode ? 0 : 1;
      if (am !== bm) return am - bm;
      return a.name.localeCompare(b.name);
    });
    return sorted
      .map((a) => {
        const holder = a.holder ? ` (${a.holder})` : '';
        const typeTag = U.modeLabel(a.type);
        const sel = a.id === selectedId ? ' selected' : '';
        return `<option value="${U.escapeHTML(a.id)}"${sel}>${U.escapeHTML(a.name + holder)} — ${typeTag}</option>`;
      })
      .join('');
  }

  function wireModeAndAccount(root, initialMode, initialAccId) {
    let mode = initialMode || 'bank';
    const selectEl = root.querySelector('#fAccountId');
    const modeInput = root.querySelector('#fMode');
    const toggleAddBtn = root.querySelector('#btnInlineAddAcc');
    const inlineBox = root.querySelector('#inlineAccBox');
    const saveAccBtn = root.querySelector('#btnInlineSaveAcc');

    const pickDefaultForMode = (m) => {
      const match = state.accounts.find((a) => a.type === m);
      return match ? match.id : (state.accounts[0]?.id || '');
    };

    const currentAcc = initialAccId || pickDefaultForMode(mode);
    modeInput.value = mode;
    selectEl.innerHTML = buildAccountOptionsHTML(currentAcc, mode);

    root.querySelectorAll('[data-mode]').forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.mode === mode);
      pill.addEventListener('click', () => {
        mode = pill.dataset.mode;
        modeInput.value = mode;
        root.querySelectorAll('[data-mode]').forEach((p) => p.classList.toggle('active', p.dataset.mode === mode));
        const curId = selectEl.value;
        const curObj = state.accounts.find((a) => a.id === curId);
        const nextId = curObj && curObj.type === mode ? curId : pickDefaultForMode(mode);
        selectEl.innerHTML = buildAccountOptionsHTML(nextId, mode);
        const qType = root.querySelector('#qAccType');
        if (qType) qType.value = mode;
      });
    });

    if (toggleAddBtn && inlineBox) {
      toggleAddBtn.addEventListener('click', () => {
        inlineBox.classList.toggle('hidden');
        const qType = root.querySelector('#qAccType');
        if (qType) qType.value = mode;
      });
    }

    if (saveAccBtn) {
      saveAccBtn.addEventListener('click', () => {
        const name = root.querySelector('#qAccName').value.trim();
        const type = root.querySelector('#qAccType').value;
        const holder = root.querySelector('#qAccHolder').value.trim() || 'Self';
        if (!name) {
          showToast('Enter account or bank name', true);
          return;
        }
        const newAcc = { id: U.uid('acc'), name, type, holder, details: '' };
        state.accounts.push(newAcc);
        persist();
        mode = type;
        modeInput.value = type;
        root.querySelectorAll('[data-mode]').forEach((p) => p.classList.toggle('active', p.dataset.mode === type));
        selectEl.innerHTML = buildAccountOptionsHTML(newAcc.id, type);
        root.querySelector('#qAccName').value = '';
        root.querySelector('#qAccHolder').value = '';
        inlineBox.classList.add('hidden');
        showToast(`Added "${name}"`);
      });
    }
  }

  /* =====================================================================
   * MODALS: QUICK ENTRY, CLIENT, CAPITAL, COLLECTION, ADJUSTMENT, ACCOUNT
   * ===================================================================== */
  function openQuickAddMenu() {
    openModal({
      title: 'Add New Entry',
      bodyHTML: `
        <div class="stack-sm">
          <button class="qa-btn" style="flex-direction:row;justify-content:flex-start;padding:14px;gap:12px;" id="qmCollect">
            <span class="qa-icon qa-green">${ICONS.arrowDown}</span>
            <span style="text-align:left;">
              <div style="font-size:14.5px;font-weight:700;">Record Collection / Return</div>
              <div class="small muted" style="font-weight:500;">Interest received, principal return, or both</div>
            </span>
          </button>
          <button class="qa-btn" style="flex-direction:row;justify-content:flex-start;padding:14px;gap:12px;" id="qmCapital">
            <span class="qa-icon qa-rose">${ICONS.arrowUp}</span>
            <span style="text-align:left;">
              <div style="font-size:14.5px;font-weight:700;">Give Capital (New / Additional)</div>
              <div class="small muted" style="font-weight:500;">Mention Cash / GPay / from which account</div>
            </span>
          </button>
          <button class="qa-btn" style="flex-direction:row;justify-content:flex-start;padding:14px;gap:12px;" id="qmClient">
            <span class="qa-icon qa-teal">${ICONS.userPlus}</span>
            <span style="text-align:left;">
              <div style="font-size:14.5px;font-weight:700;">Add New Client</div>
              <div class="small muted" style="font-weight:500;">Set individual monthly interest rate</div>
            </span>
          </button>
        </div>
      `,
      onMount: (body) => {
        body.querySelector('#qmCollect').onclick = () => openCollectionModal();
        body.querySelector('#qmCapital').onclick = () => openCapitalModal();
        body.querySelector('#qmClient').onclick = () => openClientModal();
      },
    });
  }

  function openClientModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Client' : 'Add New Client',
      bodyHTML: `
        <form id="clientForm" class="form-grid">
          <div class="field">
            <label for="cName">Client Name *</label>
            <input type="text" id="cName" required placeholder="e.g. Ramesh Traders" value="${U.escapeHTML(existing?.name || '')}">
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="cRate">Interest Rate (% per month) *</label>
              <input type="number" id="cRate" required step="0.01" min="0" inputmode="decimal" placeholder="e.g. 2" value="${existing?.interestRate ?? ''}">
              <span class="field-hint" id="cRateHint">Each client can have a different rate</span>
            </div>
            <div class="field">
              <label for="cPhone">Phone Number</label>
              <input type="tel" id="cPhone" inputmode="tel" placeholder="Optional" value="${U.escapeHTML(existing?.phone || '')}">
            </div>
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="cStatus">Status</label>
              <select id="cStatus">
                <option value="active"${!existing || existing.status !== 'closed' ? ' selected' : ''}>Active</option>
                <option value="closed"${existing?.status === 'closed' ? ' selected' : ''}>Closed / Settled</option>
              </select>
            </div>
            <div class="field">
              <label for="cAddress">Location / Address</label>
              <input type="text" id="cAddress" placeholder="Optional" value="${U.escapeHTML(existing?.address || '')}">
            </div>
          </div>
          <div class="field">
            <label for="cNotes">Notes</label>
            <textarea id="cNotes" placeholder="Payment preference, remarks...">${U.escapeHTML(existing?.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHTML: `
        ${isEdit ? `<button class="btn btn-danger" id="btnDelClient" style="margin-right:auto;">Delete</button>` : ''}
        <button class="btn btn-secondary" id="btnCancelClient">Cancel</button>
        <button class="btn btn-primary" id="btnSaveClient">${isEdit ? 'Save Changes' : 'Add Client'}</button>
      `,
      onMount: (body, foot) => {
        const rateInput = body.querySelector('#cRate');
        const rateHint = body.querySelector('#cRateHint');
        const updateHint = () => {
          const r = Number(rateInput.value);
          rateHint.textContent = r > 0 ? `= ${U.roundMoney(r * 12)}% per year` : 'Each client can have a different rate';
        };
        updateHint();
        rateInput.addEventListener('input', updateHint);

        foot.querySelector('#btnCancelClient').onclick = closeModal;
        const delBtn = foot.querySelector('#btnDelClient');
        if (delBtn) {
          delBtn.onclick = () => {
            const count = state.transactions.filter((t) => t.clientId === existing.id).length;
            confirmDialog(
              'Delete Client?',
              `This will remove "${existing.name}" and ${count} associated transaction(s). This cannot be undone.`,
              'Delete Client',
              () => {
                state.clients = state.clients.filter((c) => c.id !== existing.id);
                state.transactions = state.transactions.filter((t) => t.clientId !== existing.id);
                persist();
                showToast('Client deleted');
                navigate('clients');
              }
            );
          };
        }

        foot.querySelector('#btnSaveClient').onclick = () => {
          const name = body.querySelector('#cName').value.trim();
          const rateVal = body.querySelector('#cRate').value;
          const interestRate = Number(rateVal);
          if (!name) return showToast('Please enter client name', true);
          if (rateVal === '' || Number.isNaN(interestRate) || interestRate < 0) {
            return showToast('Enter a valid monthly interest rate', true);
          }

          if (isEdit) {
            Object.assign(existing, {
              name,
              interestRate,
              phone: body.querySelector('#cPhone').value.trim(),
              status: body.querySelector('#cStatus').value,
              address: body.querySelector('#cAddress').value.trim(),
              notes: body.querySelector('#cNotes').value.trim(),
            });
            persist();
            closeModal();
            showToast('Client updated');
            render();
          } else {
            const client = {
              id: U.uid('cl'),
              name,
              interestRate,
              phone: body.querySelector('#cPhone').value.trim(),
              status: body.querySelector('#cStatus').value,
              address: body.querySelector('#cAddress').value.trim(),
              notes: body.querySelector('#cNotes').value.trim(),
              createdAt: new Date().toISOString(),
            };
            state.clients.push(client);
            persist();
            closeModal();
            showToast(`Added "${name}"`);
            navigate('client_detail', { clientId: client.id });
          }
        };
      },
    });
  }

  function openCapitalModal(presetClientId = null, existing = null) {
    if (state.clients.length === 0) {
      closeModal();
      showToast('Add a client first before giving capital');
      openClientModal();
      return;
    }

    const isEdit = Boolean(existing);
    const defaultClientId = existing?.clientId || presetClientId || (ui.selectedClientId && ui.view === 'client_detail' ? ui.selectedClientId : state.clients[0].id);
    const defaultClient = state.clients.find((c) => c.id === defaultClientId) || state.clients[0];

    openModal({
      title: isEdit ? 'Edit Capital Entry' : 'Give Capital (New / Additional)',
      bodyHTML: `
        <form id="capForm" class="form-grid">
          <div class="field">
            <label for="fClientId">Client *</label>
            <select id="fClientId">
              ${state.clients.map((c) => `<option value="${U.escapeHTML(c.id)}"${c.id === defaultClientId ? ' selected' : ''}>${U.escapeHTML(c.name)} (${c.interestRate}%/mo)</option>`).join('')}
            </select>
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="fDate">Date Given *</label>
              <input type="date" id="fDate" required value="${existing?.date || U.todayISO()}">
            </div>
            <div class="field">
              <label for="fAmount">Capital Amount (${sym()}) *</label>
              <input type="number" id="fAmount" required step="0.01" min="0.01" inputmode="decimal" placeholder="e.g. 100000" value="${existing?.amount ?? ''}">
            </div>
          </div>
          <div class="info-strip" id="capScheduleHint"></div>
          <div class="field">
            <label for="fRate">Interest Rate (% per month)</label>
            <input type="number" id="fRate" step="0.01" min="0" inputmode="decimal" value="${existing?.interestRate ?? defaultClient.interestRate}">
            <span class="field-hint">Auto-filled from client rate. Change only if this capital lot has a special rate.</span>
          </div>
          <div class="field">
            <label>Payment Mode *</label>
            <input type="hidden" id="fMode" value="${existing?.mode || 'bank'}">
            <div class="mode-pills">
              <button type="button" class="mode-pill" data-mode="cash">Cash</button>
              <button type="button" class="mode-pill" data-mode="gpay">GPay</button>
              <button type="button" class="mode-pill" data-mode="bank">Bank</button>
            </div>
          </div>
          <div class="field">
            <div class="row-between">
              <label for="fAccountId">Capital Given From Account (Whose Account) *</label>
              <button type="button" class="link-btn" id="btnInlineAddAcc">+ New Account</button>
            </div>
            <select id="fAccountId"></select>
            <div class="inline-add-box hidden" id="inlineAccBox">
              <div class="form-grid cols-2">
                <input type="text" id="qAccName" placeholder="Account name (e.g. ICICI)">
                <select id="qAccType">
                  <option value="bank">Bank</option>
                  <option value="gpay">GPay</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div class="row-gap" style="margin-top:8px;">
                <input type="text" id="qAccHolder" placeholder="Whose bank / holder (e.g. Self, Spouse)" style="flex:1;">
                <button type="button" class="btn btn-soft btn-sm" id="btnInlineSaveAcc">Add</button>
              </div>
            </div>
          </div>
          <div class="field">
            <label for="fNotes">Notes</label>
            <input type="text" id="fNotes" placeholder="e.g. Initial capital / Additional stock funds" value="${U.escapeHTML(existing?.notes || '')}">
          </div>
        </form>
      `,
      footerHTML: `
        ${isEdit ? `<button class="btn btn-danger" id="btnDelCap" style="margin-right:auto;">Delete</button>` : ''}
        <button class="btn btn-secondary" id="btnCancelCap">Cancel</button>
        <button class="btn btn-primary" id="btnSaveCap">${isEdit ? 'Save Changes' : 'Save Capital'}</button>
      `,
      onMount: (body, foot) => {
        wireModeAndAccount(body, existing?.mode || 'bank', existing?.accountId || '');
        const clientSel = body.querySelector('#fClientId');
        const rateInput = body.querySelector('#fRate');
        const dateInput = body.querySelector('#fDate');
        const amtInput = body.querySelector('#fAmount');
        const hintEl = body.querySelector('#capScheduleHint');

        const refreshHint = () => {
          const p = U.parseISO(dateInput.value);
          const amt = Number(amtInput.value) || 0;
          const r = Number(rateInput.value) || 0;
          if (!p) {
            hintEl.textContent = 'Select a date to see monthly interest posting schedule.';
            return;
          }
          const next = U.addMonthsAnchored(p.y, p.m, p.d, 1);
          const est = Math.round((amt * r) / 100);
          hintEl.textContent = amt > 0 && r > 0
            ? `Interest posts every month on the ${U.ordinal(p.d)} (first posting: ${U.formatDateDisplay(next)}, est. ${fmt(est)}/month).`
            : `Interest will post every month on the ${U.ordinal(p.d)} (first posting: ${U.formatDateDisplay(next)}).`;
        };
        refreshHint();
        dateInput.addEventListener('change', refreshHint);
        amtInput.addEventListener('input', refreshHint);
        rateInput.addEventListener('input', refreshHint);
        clientSel.addEventListener('change', () => {
          const c = state.clients.find((x) => x.id === clientSel.value);
          if (c) rateInput.value = c.interestRate;
          refreshHint();
        });

        foot.querySelector('#btnCancelCap').onclick = closeModal;
        const delBtn = foot.querySelector('#btnDelCap');
        if (delBtn) {
          delBtn.onclick = () => confirmDialog(
            'Delete Capital Entry?',
            'All monthly interest auto-posted from this capital entry will be recalculated and removed.',
            'Delete',
            () => {
              state.transactions = state.transactions.filter((t) => t.id !== existing.id);
              persist();
              showToast('Capital entry deleted');
              render();
            }
          );
        }

        foot.querySelector('#btnSaveCap').onclick = () => {
          const clientId = clientSel.value;
          const date = dateInput.value;
          const amount = U.roundMoney(Number(amtInput.value));
          const interestRate = Number(rateInput.value);
          const mode = body.querySelector('#fMode').value;
          const accountId = body.querySelector('#fAccountId').value;
          const notes = body.querySelector('#fNotes').value.trim();

          if (!date || !U.parseISO(date)) return showToast('Enter a valid date', true);
          if (!(amount > 0)) return showToast('Enter capital amount greater than 0', true);
          if (Number.isNaN(interestRate) || interestRate < 0) return showToast('Enter valid interest rate', true);
          if (!accountId) return showToast('Select which account capital was given from', true);

          if (isEdit) {
            Object.assign(existing, { clientId, date, amount, interestRate, mode, accountId, notes });
            persist();
            closeModal();
            showToast('Capital entry updated');
            render();
          } else {
            state.transactions.push({
              id: U.uid('tx'),
              type: 'capital',
              clientId,
              date,
              amount,
              interestRate,
              mode,
              accountId,
              notes,
              createdAt: new Date().toISOString(),
            });
            persist();
            closeModal();
            showToast(`Capital ${fmt(amount)} recorded`);
            render();
          }
        };
      },
    });
  }

  function openCollectionModal(presetClientId = null, existing = null) {
    if (state.clients.length === 0) {
      closeModal();
      showToast('Add a client first before recording a collection');
      openClientModal();
      return;
    }

    const isEdit = Boolean(existing);
    const defaultClientId = existing?.clientId || presetClientId || (ui.selectedClientId && ui.view === 'client_detail' ? ui.selectedClientId : state.clients[0].id);

    openModal({
      title: isEdit ? 'Edit Collection / Return' : 'Record Collection / Return',
      bodyHTML: `
        <form id="collForm" class="form-grid">
          <div class="field">
            <label for="fClientId">Client *</label>
            <select id="fClientId">
              ${state.clients.map((c) => `<option value="${U.escapeHTML(c.id)}"${c.id === defaultClientId ? ' selected' : ''}>${U.escapeHTML(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="warn-strip row-between" id="collStatusStrip"></div>
          <div class="tabs" id="collPresetTabs" role="tablist">
            <button type="button" class="tab-btn active" data-preset="interest">Interest Only</button>
            <button type="button" class="tab-btn" data-preset="principal">Principal Return</button>
            <button type="button" class="tab-btn" data-preset="both">Both</button>
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="fDate">Collection Date *</label>
              <input type="date" id="fDate" required value="${existing?.date || U.todayISO()}">
            </div>
            <div class="field" id="wrapInterestAmt">
              <div class="row-between">
                <label for="fInterestAmt">Interest Received (${sym()})</label>
                <button type="button" class="link-btn" id="btnFillPending">Fill Pending</button>
              </div>
              <input type="number" id="fInterestAmt" step="0.01" min="0" inputmode="decimal" placeholder="0" value="${existing?.interestAmount ?? ''}">
            </div>
          </div>
          <div class="form-grid cols-2 hidden" id="wrapPrincipalAmt">
            <div class="field">
              <div class="row-between">
                <label for="fPrincipalAmt">Principal Returned (${sym()})</label>
                <button type="button" class="link-btn" id="btnFillFullPrin">Full</button>
              </div>
              <input type="number" id="fPrincipalAmt" step="0.01" min="0" inputmode="decimal" placeholder="0" value="${existing?.principalAmount ?? ''}">
            </div>
            <div class="field">
              <label for="fTrancheId">Apply Return To</label>
              <select id="fTrancheId"></select>
            </div>
          </div>
          <div class="field">
            <label>Payment Mode *</label>
            <input type="hidden" id="fMode" value="${existing?.mode || 'gpay'}">
            <div class="mode-pills">
              <button type="button" class="mode-pill" data-mode="cash">Cash</button>
              <button type="button" class="mode-pill" data-mode="gpay">GPay</button>
              <button type="button" class="mode-pill" data-mode="bank">Bank</button>
            </div>
          </div>
          <div class="field">
            <div class="row-between">
              <label for="fAccountId">Received In / Whose Bank Account *</label>
              <button type="button" class="link-btn" id="btnInlineAddAcc">+ New Account</button>
            </div>
            <select id="fAccountId"></select>
            <div class="inline-add-box hidden" id="inlineAccBox">
              <div class="form-grid cols-2">
                <input type="text" id="qAccName" placeholder="Account name (e.g. SBI Savings)">
                <select id="qAccType">
                  <option value="bank">Bank</option>
                  <option value="gpay">GPay</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div class="row-gap" style="margin-top:8px;">
                <input type="text" id="qAccHolder" placeholder="Whose bank / holder (e.g. Spouse, Father)" style="flex:1;">
                <button type="button" class="btn btn-soft btn-sm" id="btnInlineSaveAcc">Add</button>
              </div>
            </div>
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="fRef">Reference / UTR (optional)</label>
              <input type="text" id="fRef" placeholder="e.g. GPay ref / txn ID" value="${U.escapeHTML(existing?.reference || '')}">
            </div>
            <div class="field">
              <label for="fNotes">Notes</label>
              <input type="text" id="fNotes" placeholder="Optional note" value="${U.escapeHTML(existing?.notes || '')}">
            </div>
          </div>
        </form>
      `,
      footerHTML: `
        ${isEdit ? `<button class="btn btn-danger" id="btnDelColl" style="margin-right:auto;">Delete</button>` : ''}
        <button class="btn btn-secondary" id="btnCancelColl">Cancel</button>
        <button class="btn btn-primary" id="btnSaveColl">${isEdit ? 'Save Changes' : 'Save Collection'}</button>
      `,
      onMount: (body, foot) => {
        wireModeAndAccount(body, existing?.mode || 'gpay', existing?.accountId || '');

        const clientSel = body.querySelector('#fClientId');
        const statusStrip = body.querySelector('#collStatusStrip');
        const intInput = body.querySelector('#fInterestAmt');
        const prinInput = body.querySelector('#fPrincipalAmt');
        const wrapInt = body.querySelector('#wrapInterestAmt');
        const wrapPrin = body.querySelector('#wrapPrincipalAmt');
        const trancheSel = body.querySelector('#fTrancheId');

        let preset = 'interest';
        if (existing) {
          const hasI = (Number(existing.interestAmount) || 0) > 0;
          const hasP = (Number(existing.principalAmount) || 0) > 0;
          if (hasI && hasP) preset = 'both';
          else if (hasP) preset = 'principal';
        }

        const setPreset = (p) => {
          preset = p;
          body.querySelectorAll('#collPresetTabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === p));
          wrapInt.classList.toggle('hidden', p === 'principal');
          wrapPrin.classList.toggle('hidden', p === 'interest');
        };
        setPreset(preset);
        body.querySelectorAll('#collPresetTabs .tab-btn').forEach((b) => {
          b.addEventListener('click', () => setPreset(b.dataset.preset));
        });

        let currentSummary = null;
        const refreshClientInfo = () => {
          const client = state.clients.find((c) => c.id === clientSel.value);
          if (!client) return;
          const otherTxns = isEdit ? state.transactions.filter((t) => t.id !== existing.id) : state.transactions;
          const ledger = E.computeClientLedger(client, otherTxns, U.todayISO(), state.settings);
          currentSummary = ledger.summary;
          statusStrip.innerHTML = `
            <span>Active Principal: <strong class="num">${fmt(ledger.summary.activePrincipal)}</strong></span>
            <span>Pending Interest: <strong class="num">${fmt(ledger.summary.pendingInterest)}</strong></span>
          `;
          const openTranches = ledger.tranches.filter((t) => t.remainingAmount > 0);
          trancheSel.innerHTML = `<option value="">Auto (Oldest First / FIFO)</option>` +
            openTranches.map((t) => `<option value="${U.escapeHTML(t.id)}"${existing?.trancheId === t.id ? ' selected' : ''}>${U.formatDateDisplay(t.date)} — bal ${fmt(t.remainingAmount)} (${t.rate}%)</option>`).join('');
        };
        refreshClientInfo();
        clientSel.addEventListener('change', refreshClientInfo);

        body.querySelector('#btnFillPending').onclick = () => {
          if (currentSummary && currentSummary.pendingInterest > 0) {
            intInput.value = currentSummary.pendingInterest;
          } else {
            showToast('No pending interest posted yet');
          }
        };
        body.querySelector('#btnFillFullPrin').onclick = () => {
          if (currentSummary && currentSummary.activePrincipal > 0) {
            prinInput.value = currentSummary.activePrincipal;
          }
        };

        foot.querySelector('#btnCancelColl').onclick = closeModal;
        const delBtn = foot.querySelector('#btnDelColl');
        if (delBtn) {
          delBtn.onclick = () => confirmDialog(
            'Delete Entry?',
            'Pending interest and principal balances will recalculate automatically.',
            'Delete',
            () => {
              state.transactions = state.transactions.filter((t) => t.id !== existing.id);
              persist();
              showToast('Collection entry deleted');
              render();
            }
          );
        }

        foot.querySelector('#btnSaveColl').onclick = () => {
          const clientId = clientSel.value;
          const date = body.querySelector('#fDate').value;
          const interestAmount = preset === 'principal' ? 0 : U.roundMoney(Number(intInput.value) || 0);
          const principalAmount = preset === 'interest' ? 0 : U.roundMoney(Number(prinInput.value) || 0);
          const trancheId = preset === 'interest' ? '' : trancheSel.value;
          const mode = body.querySelector('#fMode').value;
          const accountId = body.querySelector('#fAccountId').value;
          const reference = body.querySelector('#fRef').value.trim();
          const notes = body.querySelector('#fNotes').value.trim();

          if (!date || !U.parseISO(date)) return showToast('Enter a valid date', true);
          if (interestAmount <= 0 && principalAmount <= 0) {
            return showToast('Enter an interest or principal return amount', true);
          }
          if (!accountId) return showToast('Select which account received the payment', true);

          if (isEdit) {
            Object.assign(existing, {
              type: 'collection',
              clientId, date, interestAmount, principalAmount, trancheId, mode, accountId, reference, notes,
            });
            persist();
            closeModal();
            showToast('Collection updated');
            render();
          } else {
            state.transactions.push({
              id: U.uid('tx'),
              type: 'collection',
              clientId,
              date,
              interestAmount,
              principalAmount,
              trancheId,
              mode,
              accountId,
              reference,
              notes,
              createdAt: new Date().toISOString(),
            });
            persist();
            closeModal();
            showToast(`Recorded ${fmt(interestAmount + principalAmount)}`);
            render();
          }
        };
      },
    });
  }

  function openAdjustmentModal(clientId, existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Interest Adjustment' : 'Manual Interest Adjustment',
      bodyHTML: `
        <p class="small muted" style="margin-top:0;">Use this only for rare manual tweaks (e.g., waiving ₹200 interest or adding a one-off adjustment). Monthly interest is already posted automatically.</p>
        <div class="form-grid">
          <div class="form-grid cols-2">
            <div class="field">
              <label for="aDate">Date *</label>
              <input type="date" id="aDate" value="${existing?.date || U.todayISO()}">
            </div>
            <div class="field">
              <label for="aAmount">Amount (${sym()}, negative to waive) *</label>
              <input type="number" id="aAmount" step="0.01" inputmode="decimal" placeholder="-200 or 500" value="${existing?.amount ?? ''}">
            </div>
          </div>
          <div class="field">
            <label for="aNotes">Reason / Notes *</label>
            <input type="text" id="aNotes" placeholder="e.g. Discount / Waiver" value="${U.escapeHTML(existing?.notes || '')}">
          </div>
        </div>
      `,
      footerHTML: `
        ${isEdit ? `<button class="btn btn-danger" id="btnDelAdj" style="margin-right:auto;">Delete</button>` : ''}
        <button class="btn btn-secondary" id="btnCancelAdj">Cancel</button>
        <button class="btn btn-primary" id="btnSaveAdj">${isEdit ? 'Save' : 'Add Adjustment'}</button>
      `,
      onMount: (body, foot) => {
        foot.querySelector('#btnCancelAdj').onclick = closeModal;
        const delBtn = foot.querySelector('#btnDelAdj');
        if (delBtn) {
          delBtn.onclick = () => {
            state.transactions = state.transactions.filter((t) => t.id !== existing.id);
            persist();
            closeModal();
            showToast('Adjustment removed');
            render();
          };
        }
        foot.querySelector('#btnSaveAdj').onclick = () => {
          const date = body.querySelector('#aDate').value;
          const amount = U.roundMoney(Number(body.querySelector('#aAmount').value));
          const notes = body.querySelector('#aNotes').value.trim();
          if (!date || !amount) return showToast('Enter date and non-zero amount', true);
          if (isEdit) {
            Object.assign(existing, { date, amount, notes: notes || 'Interest adjustment' });
          } else {
            state.transactions.push({
              id: U.uid('tx'),
              type: 'adjustment',
              clientId,
              date,
              amount,
              notes: notes || 'Interest adjustment',
              createdAt: new Date().toISOString(),
            });
          }
          persist();
          closeModal();
          showToast('Adjustment saved');
          render();
        };
      },
    });
  }

  function openAccountModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Account' : 'Add Account (Cash / GPay / Bank)',
      bodyHTML: `
        <div class="form-grid">
          <div class="field">
            <label for="acName">Account Label *</label>
            <input type="text" id="acName" placeholder="e.g. HDFC Savings, GPay Personal, Cash Box" value="${U.escapeHTML(existing?.name || '')}">
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="acType">Type *</label>
              <select id="acType">
                <option value="bank"${existing?.type === 'bank' || !existing ? ' selected' : ''}>Bank Account</option>
                <option value="gpay"${existing?.type === 'gpay' ? ' selected' : ''}>GPay / UPI</option>
                <option value="cash"${existing?.type === 'cash' ? ' selected' : ''}>Cash</option>
              </select>
            </div>
            <div class="field">
              <label for="acHolder">Whose Bank / Account Holder *</label>
              <input type="text" id="acHolder" placeholder="e.g. Self, Spouse, Father" value="${U.escapeHTML(existing?.holder || '')}">
            </div>
          </div>
          <div class="field">
            <label for="acDetails">UPI ID / Last 4 Digits / Notes</label>
            <input type="text" id="acDetails" placeholder="Optional" value="${U.escapeHTML(existing?.details || '')}">
          </div>
        </div>
      `,
      footerHTML: `
        ${isEdit && state.accounts.length > 1 ? `<button class="btn btn-danger" id="btnDelAcc" style="margin-right:auto;">Delete</button>` : ''}
        <button class="btn btn-secondary" id="btnCancelAcc">Cancel</button>
        <button class="btn btn-primary" id="btnSaveAcc">${isEdit ? 'Save Account' : 'Add Account'}</button>
      `,
      onMount: (body, foot) => {
        foot.querySelector('#btnCancelAcc').onclick = closeModal;
        const delBtn = foot.querySelector('#btnDelAcc');
        if (delBtn) {
          delBtn.onclick = () => confirmDialog(
            'Delete Account?',
            `Existing entries linked to "${existing.name}" will be kept and shown as "Deleted Account".`,
            'Delete Account',
            () => {
              state.accounts = state.accounts.filter((a) => a.id !== existing.id);
              persist();
              showToast('Account removed');
              render();
            }
          );
        }
        foot.querySelector('#btnSaveAcc').onclick = () => {
          const name = body.querySelector('#acName').value.trim();
          const type = body.querySelector('#acType').value;
          const holder = body.querySelector('#acHolder').value.trim() || 'Self';
          const details = body.querySelector('#acDetails').value.trim();
          if (!name) return showToast('Enter account label', true);
          if (isEdit) {
            Object.assign(existing, { name, type, holder, details });
            showToast('Account updated');
          } else {
            state.accounts.push({ id: U.uid('acc'), name, type, holder, details });
            showToast(`Added "${name}"`);
          }
          persist();
          closeModal();
          render();
        };
      },
    });
  }

  /* =====================================================================
   * SHARED ROW RENDERER
   * ===================================================================== */
  function renderEntryRowHTML(ev, showClientName = false, allowEdit = true) {
    let dotClass = 'qa-teal';
    let icon = ICONS.spark;
    let title = '';
    let amtText = '';
    let amtClass = '';
    let subText = '';
    const badges = [];

    if (showClientName) {
      badges.push(`<span class="badge badge-gray">${U.escapeHTML(ev.clientName)}</span>`);
    }

    if (ev.kind === 'capital') {
      dotClass = 'qa-rose';
      icon = ICONS.arrowUp;
      title = 'Capital Given';
      amtText = `− ${fmt(ev.capitalGiven)}`;
      amtClass = 'amt-capital';
      const pd = U.parseISO(ev.date);
      badges.push(`<span class="badge ${modeBadgeClass(ev.mode)}">${U.modeLabel(ev.mode)}</span>`);
      badges.push(`<span>From: <strong>${U.escapeHTML(accountBadgeText(ev.accountId, ev.mode))}</strong></span>`);
      subText = `${ev.rate}%/mo · posts on ${pd ? U.ordinal(pd.d) : ''}`;
    } else if (ev.kind === 'interest_posted') {
      dotClass = 'qa-amber';
      icon = ICONS.calendar;
      title = 'Interest Posted';
      amtText = `+ ${fmt(ev.interestPosted)}`;
      amtClass = 'amt-interest';
      badges.push(`<span class="badge badge-amber">Monthly</span>`);
      subText = `${ev.rate}% on ${fmt(ev.principalBasis)}`;
    } else if (ev.kind === 'adjustment') {
      dotClass = 'qa-amber';
      icon = ICONS.edit;
      title = 'Interest Adjustment';
      amtText = `${ev.interestPosted >= 0 ? '+' : ''} ${fmt(ev.interestPosted)}`;
      amtClass = 'amt-interest';
    } else {
      dotClass = 'qa-green';
      icon = ICONS.arrowDown;
      const hasI = ev.interestCollected > 0;
      const hasP = ev.principalReturned > 0;
      title = hasI && hasP ? 'Collection (Int. + Return)' : hasP ? 'Principal Return' : 'Interest Collected';
      amtText = `+ ${fmt(ev.interestCollected + ev.principalReturned)}`;
      amtClass = 'amt-collect';
      badges.push(`<span class="badge ${modeBadgeClass(ev.mode)}">${U.modeLabel(ev.mode)}</span>`);
      badges.push(`<span>To: <strong>${U.escapeHTML(accountBadgeText(ev.accountId, ev.mode))}</strong></span>`);
      if (hasI && hasP) {
        subText = `Int: ${fmt(ev.interestCollected)} · Prin: ${fmt(ev.principalReturned)}`;
      }
      if (ev.reference) {
        badges.push(`<span class="muted">Ref: ${U.escapeHTML(ev.reference)}</span>`);
      }
    }

    const editBtn = allowEdit && ev.txn
      ? `<div class="entry-actions"><button class="link-btn" data-edit-tx="${U.escapeHTML(ev.txn.id)}">Edit</button></div>`
      : '';

    const runLine = !showClientName
      ? `<div class="entry-sub">Prin: ${fmt(ev.runningPrincipal)} · Pend: <strong class="${ev.runningPendingInterest > 0 ? 'text-amber' : ''}">${fmt(ev.runningPendingInterest)}</strong></div>`
      : '';

    return `
      <div class="entry-row">
        <div class="entry-left">
          <div class="entry-dot ${dotClass}">${icon}</div>
          <div style="min-width:0;">
            <div class="entry-title">${U.escapeHTML(title)}</div>
            <div class="entry-meta">
              <span>${U.formatDateDisplay(ev.date)}</span>
              ${badges.join('')}
            </div>
            ${ev.notes && ev.kind !== 'interest_posted' ? `<div class="small muted" style="margin-top:2px;">${U.escapeHTML(ev.notes)}</div>` : ''}
          </div>
        </div>
        <div class="entry-right">
          <div class="entry-amount ${amtClass}">${amtText}</div>
          ${subText ? `<div class="entry-sub">${U.escapeHTML(subText)}</div>` : ''}
          ${runLine}
          ${editBtn}
        </div>
      </div>
    `;
  }

  function wireEditTxButtons(root) {
    root.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-edit-tx');
        const tx = state.transactions.find((t) => t.id === id);
        if (!tx) return;
        if (tx.type === 'capital') openCapitalModal(tx.clientId, tx);
        else if (tx.type === 'adjustment') openAdjustmentModal(tx.clientId, tx);
        else openCollectionModal(tx.clientId, tx);
      });
    });
  }

  /* =====================================================================
   * VIEW 1: DASHBOARD
   * ===================================================================== */
  function renderDashboard() {
    const portfolio = getPortfolio();
    const T = portfolio.totals;
    const today = U.todayISO();
    const monthPrefix = today.slice(0, 7);

    const collectedThisMonth = U.roundMoney(
      state.transactions
        .filter((t) => t.type === 'collection' && t.date.startsWith(monthPrefix))
        .reduce((s, t) => s + (Number(t.interestAmount) || 0), 0)
    );

    if (state.clients.length === 0) {
      mainView.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <div class="empty-icon">${ICONS.wallet}</div>
            <h1 class="empty-title">Welcome to ${U.escapeHTML(state.settings.businessName || 'CapitalBook')}</h1>
            <p class="empty-desc">
              Track each client's capital, custom monthly interest rate, automatic monthly interest postings on the exact given date, Cash / GPay / Bank accounts, pending interest, and export to Excel anytime. All data stays private on your device.
            </p>
            <div class="row-gap" style="justify-content:center;margin-top:6px;">
              <button class="btn btn-primary" id="empAddClient">${ICONS.userPlus} Add First Client</button>
              <button class="btn btn-secondary" id="empLoadDemo">Load Sample Data</button>
            </div>
          </div>
        </div>
      `;
      mainView.querySelector('#empAddClient').onclick = () => openClientModal();
      mainView.querySelector('#empLoadDemo').onclick = () => {
        state = S.createSampleData();
        persist();
        showToast('Loaded 3 sample clients to explore');
        render();
      };
      return;
    }

    const pendingClients = portfolio.clientLedgers
      .filter((cl) => cl.summary.pendingInterest > 0)
      .sort((a, b) => b.summary.pendingInterest - a.summary.pendingInterest);

    const upcoming = E.getUpcomingPostings(portfolio, 14);

    // Recent real + posted events (last 8)
    const allFeed = [];
    for (const cl of portfolio.clientLedgers) {
      for (const ev of cl.ledger) allFeed.push(ev);
    }
    allFeed.sort((a, b) => U.compareISO(b.date, a.date) || b.sortKey - a.sortKey);
    const recent = allFeed.slice(0, 8);

    const activeClientCount = state.clients.filter((c) => c.status !== 'closed').length;

    mainView.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Overview</h1>
          <p class="page-subtitle">As of ${U.formatDateDisplay(today)} · Stored locally on this device</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-secondary btn-sm" id="dashExportBtn">${ICONS.download} Export Excel</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-primary">
          <div class="kpi-label">Active Principal</div>
          <div class="kpi-value">${fmt(T.activePrincipal)}</div>
          <div class="kpi-meta">${activeClientCount} active client${activeClientCount === 1 ? '' : 's'}</div>
        </div>
        <div class="kpi-card kpi-pending">
          <div class="kpi-label">Pending Interest</div>
          <div class="kpi-value">${fmt(T.pendingInterest)}</div>
          <div class="kpi-meta">${pendingClients.length} client${pendingClients.length === 1 ? '' : 's'} pending${T.accruedUnposted > 0 ? ` · +${fmt(T.accruedUnposted)} accruing` : ''}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Interest Collected</div>
          <div class="kpi-value text-green">${fmt(T.totalInterestCollected)}</div>
          <div class="kpi-meta">${fmt(collectedThisMonth)} this month</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Monthly Run Rate</div>
          <div class="kpi-value">${fmt(T.monthlyExpected)}</div>
          <div class="kpi-meta">Expected interest / month</div>
        </div>
      </div>

      <div class="quick-actions">
        <button class="qa-btn" id="qaCapital">
          <span class="qa-icon qa-rose">${ICONS.arrowUp}</span>
          <span>Give Capital</span>
        </button>
        <button class="qa-btn" id="qaCollect">
          <span class="qa-icon qa-green">${ICONS.arrowDown}</span>
          <span>Collection</span>
        </button>
        <button class="qa-btn" id="qaClient">
          <span class="qa-icon qa-teal">${ICONS.userPlus}</span>
          <span>Add Client</span>
        </button>
        <button class="qa-btn" id="qaExport">
          <span class="qa-icon qa-amber">${ICONS.download}</span>
          <span>Excel Report</span>
        </button>
      </div>

      <div class="grid-2">
        <div class="stack-md">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Pending Interest by Client</h2>
                <div class="card-hint">Posted interest minus collected interest</div>
              </div>
              <button class="link-btn" id="dashSeeClients">All Clients</button>
            </div>
            ${pendingClients.length === 0
              ? `<div class="small muted" style="padding:12px 0;">All posted interest is fully collected!</div>`
              : `<div class="entry-list">
                  ${pendingClients.map((cl) => `
                    <div class="entry-row" style="cursor:pointer;" data-open-client="${U.escapeHTML(cl.client.id)}">
                      <div class="entry-left">
                        <div class="client-avatar">${initials(cl.client.name)}</div>
                        <div style="min-width:0;">
                          <div class="entry-title">${U.escapeHTML(cl.client.name)}</div>
                          <div class="entry-meta">
                            <span>Prin: ${fmt(cl.summary.activePrincipal)}</span>
                            <span>·</span>
                            <span>${cl.client.interestRate}%/mo</span>
                          </div>
                        </div>
                      </div>
                      <div class="entry-right">
                        <div class="entry-amount amt-interest">${fmt(cl.summary.pendingInterest)}</div>
                        <div class="entry-actions">
                          <button class="link-btn" data-quick-collect="${U.escapeHTML(cl.client.id)}">Collect</button>
                        </div>
                      </div>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Upcoming Monthly Postings</h2>
                <div class="card-hint">Next 14 days (on capital given date)</div>
              </div>
            </div>
            ${upcoming.length === 0
              ? `<div class="small muted" style="padding:10px 0;">No interest postings due in the next 14 days.</div>`
              : `<div class="entry-list">
                  ${upcoming.map((u) => `
                    <div class="entry-row" style="cursor:pointer;" data-open-client="${U.escapeHTML(u.clientId)}">
                      <div class="entry-left">
                        <div class="entry-dot qa-teal">${ICONS.calendar}</div>
                        <div>
                          <div class="entry-title">${U.escapeHTML(u.clientName)}</div>
                          <div class="entry-meta">
                            <span>${U.formatDateDisplay(u.nextDate)}</span>
                            <span class="badge ${u.daysAway === 0 ? 'badge-amber' : 'badge-gray'}">${u.daysAway === 0 ? 'Today' : `in ${u.daysAway}d`}</span>
                            <span>From ${U.formatDateDisplay(u.trancheDate)}</span>
                          </div>
                        </div>
                      </div>
                      <div class="entry-right">
                        <div class="entry-amount num">${fmt(u.estimatedInterest)}</div>
                        <div class="entry-sub">${u.rate}% on ${fmt(u.principal)}</div>
                      </div>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>
        </div>

        <div class="card" style="align-self:start;">
          <div class="card-header">
            <div>
              <h2 class="card-title">Recent Activity</h2>
              <div class="card-hint">Latest entries &amp; auto-postings</div>
            </div>
            <button class="link-btn" id="dashSeeEntries">View All</button>
          </div>
          ${recent.length === 0
            ? `<div class="small muted" style="padding:10px 0;">No entries recorded yet.</div>`
            : `<div class="entry-list">${recent.map((ev) => renderEntryRowHTML(ev, true, true)).join('')}</div>`
          }
        </div>
      </div>
    `;

    mainView.querySelector('#dashExportBtn').onclick = () => navigate('export', { exportScope: 'all' });
    mainView.querySelector('#qaCapital').onclick = () => openCapitalModal();
    mainView.querySelector('#qaCollect').onclick = () => openCollectionModal();
    mainView.querySelector('#qaClient').onclick = () => openClientModal();
    mainView.querySelector('#qaExport').onclick = () => navigate('export', { exportScope: 'all' });
    mainView.querySelector('#dashSeeClients').onclick = () => navigate('clients');
    mainView.querySelector('#dashSeeEntries').onclick = () => navigate('entries');

    mainView.querySelectorAll('[data-open-client]').forEach((el) => {
      el.addEventListener('click', () => navigate('client_detail', { clientId: el.dataset.openClient }));
    });
    mainView.querySelectorAll('[data-quick-collect]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        openCollectionModal(el.dataset.quickCollect);
      });
    });
    wireEditTxButtons(mainView);
  }

  /* =====================================================================
   * VIEW 2: CLIENTS LIST
   * ===================================================================== */
  function renderClients() {
    const portfolio = getPortfolio();
    const q = ui.clientSearch.trim().toLowerCase();

    let list = portfolio.clientLedgers.filter((cl) => {
      if (q) {
        const hay = `${cl.client.name} ${cl.client.phone || ''} ${cl.client.address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (ui.clientFilter === 'pending') return cl.summary.pendingInterest > 0;
      if (ui.clientFilter === 'active') return cl.client.status !== 'closed';
      if (ui.clientFilter === 'closed') return cl.client.status === 'closed';
      return true;
    });

    list.sort((a, b) => {
      if (ui.clientSort === 'pending_desc') return b.summary.pendingInterest - a.summary.pendingInterest;
      if (ui.clientSort === 'principal_desc') return b.summary.activePrincipal - a.summary.activePrincipal;
      if (ui.clientSort === 'next_due') {
        const da = a.summary.nextPostingDate || '9999-12-31';
        const db = b.summary.nextPostingDate || '9999-12-31';
        return U.compareISO(da, db);
      }
      return a.client.name.localeCompare(b.client.name);
    });

    mainView.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Clients</h1>
          <p class="page-subtitle">${state.clients.length} total · Pending: <strong class="text-amber num">${fmt(portfolio.totals.pendingInterest)}</strong></p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary btn-sm" id="btnNewClient">${ICONS.userPlus} Add Client</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-box">
          ${ICONS.search}
          <input type="search" id="clientSearch" placeholder="Search client name or phone..." value="${U.escapeHTML(ui.clientSearch)}">
        </div>
        <select id="clientFilter" style="width:auto;min-width:140px;">
          <option value="all"${ui.clientFilter === 'all' ? ' selected' : ''}>All Clients</option>
          <option value="pending"${ui.clientFilter === 'pending' ? ' selected' : ''}>Has Pending Int.</option>
          <option value="active"${ui.clientFilter === 'active' ? ' selected' : ''}>Active</option>
          <option value="closed"${ui.clientFilter === 'closed' ? ' selected' : ''}>Closed</option>
        </select>
        <select id="clientSort" style="width:auto;min-width:155px;">
          <option value="pending_desc"${ui.clientSort === 'pending_desc' ? ' selected' : ''}>Sort: Highest Pending</option>
          <option value="principal_desc"${ui.clientSort === 'principal_desc' ? ' selected' : ''}>Sort: Highest Principal</option>
          <option value="next_due"${ui.clientSort === 'next_due' ? ' selected' : ''}>Sort: Next Posting</option>
          <option value="name"${ui.clientSort === 'name' ? ' selected' : ''}>Sort: Name A–Z</option>
        </select>
      </div>

      ${list.length === 0
        ? `<div class="card"><div class="empty-state">
            <h3 class="empty-title">No matching clients</h3>
            <p class="empty-desc">${state.clients.length === 0 ? 'Add your first client to start tracking capital and monthly interest.' : 'Try changing your search or filter.'}</p>
            <button class="btn btn-primary btn-sm" id="btnEmpNewClient">${ICONS.userPlus} Add Client</button>
          </div></div>`
        : `<div class="grid-cards cols-3">
            ${list.map((cl) => {
              const s = cl.summary;
              return `
                <div class="client-card" data-open-client="${U.escapeHTML(cl.client.id)}">
                  <div class="client-card-top">
                    <div class="client-id-wrap">
                      <div class="client-avatar">${initials(cl.client.name)}</div>
                      <div style="min-width:0;">
                        <div class="client-name">${U.escapeHTML(cl.client.name)}</div>
                        <div class="client-sub">${U.escapeHTML(cl.client.phone || cl.client.address || 'No contact added')}</div>
                      </div>
                    </div>
                    <span class="badge badge-teal">${cl.client.interestRate}% / mo</span>
                  </div>
                  <div class="client-metrics">
                    <div>
                      <div class="cm-label">Active Principal</div>
                      <div class="cm-val">${fmt(s.activePrincipal)}</div>
                    </div>
                    <div>
                      <div class="cm-label">Pending Interest</div>
                      <div class="cm-val ${s.pendingInterest > 0 ? 'cm-pending' : 'text-green'}">${s.pendingInterest > 0 ? fmt(s.pendingInterest) : (s.pendingInterest < 0 ? fmt(s.pendingInterest) : 'Settled')}</div>
                    </div>
                  </div>
                  <div class="client-card-foot">
                    <span>${s.nextPostingDate ? `Next: <strong>${U.formatDateDisplay(s.nextPostingDate)}</strong>` : (cl.client.status === 'closed' ? 'Closed' : 'No open capital')}</span>
                    <span>${s.openTrancheCount} open lot${s.openTrancheCount === 1 ? '' : 's'}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`
      }
    `;

    mainView.querySelector('#btnNewClient').onclick = () => openClientModal();
    const empBtn = mainView.querySelector('#btnEmpNewClient');
    if (empBtn) empBtn.onclick = () => openClientModal();

    const searchEl = mainView.querySelector('#clientSearch');
    searchEl.addEventListener('input', () => {
      ui.clientSearch = searchEl.value;
      renderClients();
      const ref = mainView.querySelector('#clientSearch');
      ref.focus();
      ref.setSelectionRange(ref.value.length, ref.value.length);
    });
    mainView.querySelector('#clientFilter').addEventListener('change', (e) => {
      ui.clientFilter = e.target.value;
      renderClients();
    });
    mainView.querySelector('#clientSort').addEventListener('change', (e) => {
      ui.clientSort = e.target.value;
      renderClients();
    });
    mainView.querySelectorAll('[data-open-client]').forEach((card) => {
      card.addEventListener('click', () => navigate('client_detail', { clientId: card.dataset.openClient }));
    });
  }

  /* =====================================================================
   * VIEW 3: CLIENT DETAIL
   * ===================================================================== */
  function renderClientDetail() {
    const client = state.clients.find((c) => c.id === ui.selectedClientId);
    if (!client) {
      navigate('clients');
      return;
    }
    const cl = E.computeClientLedger(client, state.transactions, U.todayISO(), state.settings);
    const s = cl.summary;

    let tabContent = '';
    if (ui.clientDetailTab === 'ledger') {
      const reversed = [...cl.ledger].reverse();
      tabContent = reversed.length === 0
        ? `<div class="empty-state"><p class="empty-desc">No transactions yet. Click <strong>Give Capital</strong> to record the first amount given.</p></div>`
        : `<div class="entry-list">${reversed.map((ev) => renderEntryRowHTML(ev, false, true)).join('')}</div>`;
    } else if (ui.clientDetailTab === 'tranches') {
      tabContent = cl.tranches.length === 0
        ? `<div class="empty-state"><p class="empty-desc">No capital lots recorded yet.</p></div>`
        : `<div class="stack-sm">
            ${cl.tranches.map((tr) => {
              const pctRem = tr.originalAmount > 0 ? Math.max(0, Math.min(100, (tr.remainingAmount / tr.originalAmount) * 100)) : 0;
              return `
                <div class="tranche-card">
                  <div class="row-between">
                    <div>
                      <div class="bold" style="font-size:14.5px;">Given ${U.formatDateDisplay(tr.date)}</div>
                      <div class="small muted">Monthly posting: <strong>${U.ordinal(tr.anchorDay)} of every month</strong> · Rate: <strong>${tr.rate}%/mo</strong></div>
                    </div>
                    <span class="badge ${tr.remainingAmount > 0 ? 'badge-teal' : 'badge-green'}">${tr.remainingAmount > 0 ? 'Active' : 'Returned'}</span>
                  </div>
                  <div class="tranche-bar"><div class="tranche-bar-fill" style="width:${pctRem}%;"></div></div>
                  <div class="row-between small">
                    <span>Remaining: <strong class="num">${fmt(tr.remainingAmount)}</strong> of ${fmt(tr.originalAmount)}</span>
                    <span>Posted so far: <strong class="num">${fmt(tr.totalPosted)}</strong></span>
                  </div>
                  <div class="row-between small muted">
                    <span>From: <strong>${U.escapeHTML(U.modeLabel(tr.mode))} · ${U.escapeHTML(accountBadgeText(tr.accountId, tr.mode))}</strong></span>
                    <span>${tr.nextPostingDate ? `Next: ${U.formatDateDisplay(tr.nextPostingDate)} (~${fmt(tr.nextPostingEstimate)})` : 'Closed'}</span>
                  </div>
                  ${tr.notes ? `<div class="small muted">${U.escapeHTML(tr.notes)}</div>` : ''}
                  <div class="entry-actions" style="margin-top:0;">
                    <button class="link-btn" data-edit-tx="${U.escapeHTML(tr.id)}">Edit Capital Entry</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`;
    } else {
      const posts = [...cl.postings].reverse();
      tabContent = posts.length === 0
        ? `<div class="empty-state"><p class="empty-desc">No monthly interest postings have reached their due date yet.</p></div>`
        : `<div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Posting Date</th>
                  <th>Capital Date</th>
                  <th>Month #</th>
                  <th class="text-right">Rate</th>
                  <th class="text-right">Principal Basis</th>
                  <th class="text-right">Interest Posted</th>
                  <th>Basis</th>
                </tr>
              </thead>
              <tbody>
                ${posts.map((p) => `
                  <tr>
                    <td class="bold">${U.formatDateDisplay(p.date)}</td>
                    <td>${U.formatDateDisplay(p.trancheDate)}</td>
                    <td>#${p.monthNumber}</td>
                    <td class="text-right">${p.rate}%</td>
                    <td class="text-right">${fmt(p.principalBasis)}</td>
                    <td class="text-right bold text-amber">${fmt(p.amount)}</td>
                    <td class="small muted">${U.escapeHTML(p.basisNote)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>`;
    }

    mainView.innerHTML = `
      <button class="back-btn" id="btnBackClients">${ICONS.back} All Clients</button>
      <div class="page-header">
        <div>
          <div class="row-gap">
            <h1 class="page-title">${U.escapeHTML(client.name)}</h1>
            <span class="badge badge-teal">${client.interestRate}% / mo</span>
            ${client.status === 'closed' ? `<span class="badge badge-gray">Closed</span>` : ''}
          </div>
          <p class="page-subtitle">${U.escapeHTML([client.phone, client.address, client.notes].filter(Boolean).join(' · ') || 'No additional notes')}</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-secondary btn-sm" id="cdEditBtn">${ICONS.edit} Edit</button>
          <button class="btn btn-secondary btn-sm" id="cdExportBtn">${ICONS.download} Export Excel</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-primary">
          <div class="kpi-label">Active Principal</div>
          <div class="kpi-value">${fmt(s.activePrincipal)}</div>
          <div class="kpi-meta">Given ${fmt(s.totalCapitalGiven)} · Ret ${fmt(s.totalPrincipalReturned)}</div>
        </div>
        <div class="kpi-card kpi-pending">
          <div class="kpi-label">Pending Interest</div>
          <div class="kpi-value">${fmt(s.pendingInterest)}</div>
          <div class="kpi-meta">${s.accruedUnposted > 0 ? `+${fmt(s.accruedUnposted)} accruing until next post` : (s.pendingInterest <= 0 ? 'All posted interest settled' : 'Due for collection')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Interest Posted</div>
          <div class="kpi-value">${fmt(s.totalInterestPosted)}</div>
          <div class="kpi-meta">${cl.postings.length} monthly posting${cl.postings.length === 1 ? '' : 's'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Interest Collected</div>
          <div class="kpi-value text-green">${fmt(s.totalInterestCollected)}</div>
          <div class="kpi-meta">${s.nextPostingDate ? `Next: ${U.formatDateDisplay(s.nextPostingDate)}` : 'No upcoming post'}</div>
        </div>
      </div>

      <div class="formula-banner" style="margin-bottom:14px;">
        <span><strong>Pending Interest:</strong> Posted <span class="num">${fmt(s.totalInterestPosted)}</span> − Collected <span class="num">${fmt(s.totalInterestCollected)}</span> = <strong class="num">${fmt(s.pendingInterest)}</strong></span>
        ${s.pendingInterest < 0 ? `<span class="badge badge-green">Advance paid: ${fmt(Math.abs(s.pendingInterest))}</span>` : ''}
      </div>

      <div class="row-gap" style="margin-bottom:14px;">
        <button class="btn btn-primary" id="cdCollectBtn">${ICONS.arrowDown} Collection / Return</button>
        <button class="btn btn-secondary" id="cdCapitalBtn">${ICONS.arrowUp} Give Capital</button>
        <button class="btn btn-secondary btn-sm" id="cdAdjustBtn">Interest Adjust</button>
      </div>

      <div class="card">
        <div class="tabs" style="margin-bottom:14px;">
          <button class="tab-btn${ui.clientDetailTab === 'ledger' ? ' active' : ''}" data-cd-tab="ledger">Ledger (${cl.ledger.length})</button>
          <button class="tab-btn${ui.clientDetailTab === 'tranches' ? ' active' : ''}" data-cd-tab="tranches">Lots (${cl.tranches.length})</button>
          <button class="tab-btn${ui.clientDetailTab === 'postings' ? ' active' : ''}" data-cd-tab="postings">Interest (${cl.postings.length})</button>
        </div>
        ${tabContent}
      </div>
    `;

    mainView.querySelector('#btnBackClients').onclick = () => navigate('clients');
    mainView.querySelector('#cdEditBtn').onclick = () => openClientModal(client);
    mainView.querySelector('#cdExportBtn').onclick = () => navigate('export', { exportScope: client.id });
    mainView.querySelector('#cdCollectBtn').onclick = () => openCollectionModal(client.id);
    mainView.querySelector('#cdCapitalBtn').onclick = () => openCapitalModal(client.id);
    mainView.querySelector('#cdAdjustBtn').onclick = () => openAdjustmentModal(client.id);
    mainView.querySelectorAll('[data-cd-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.clientDetailTab = b.dataset.cdTab;
        renderClientDetail();
      });
    });
    wireEditTxButtons(mainView);
  }

  /* =====================================================================
   * VIEW 4: ALL ENTRIES
   * ===================================================================== */
  function renderEntries() {
    const portfolio = getPortfolio();
    const f = ui.entryFilters;

    const allEvents = [];
    for (const cl of portfolio.clientLedgers) {
      for (const ev of cl.ledger) allEvents.push(ev);
    }

    const filtered = allEvents.filter((ev) => {
      if (f.type === 'capital' && ev.kind !== 'capital') return false;
      if (f.type === 'collection' && ev.kind !== 'collection' && ev.kind !== 'return') return false;
      if (f.type === 'interest_posted' && ev.kind !== 'interest_posted') return false;
      if (f.type === 'adjustment' && ev.kind !== 'adjustment') return false;
      if (f.clientId !== 'all' && ev.clientId !== f.clientId) return false;
      if (f.mode !== 'all' && ev.mode !== f.mode) return false;
      if (f.accountId !== 'all' && ev.accountId !== f.accountId) return false;
      if (f.from && ev.date < f.from) return false;
      if (f.to && ev.date > f.to) return false;
      return true;
    }).sort((a, b) => U.compareISO(b.date, a.date) || b.sortKey - a.sortKey);

    let sumCap = 0, sumIntColl = 0, sumPrinRet = 0, sumIntPost = 0;
    for (const ev of filtered) {
      sumCap += ev.capitalGiven;
      sumIntColl += ev.interestCollected;
      sumPrinRet += ev.principalReturned;
      sumIntPost += ev.interestPosted;
    }

    mainView.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">All Entries</h1>
          <p class="page-subtitle">${filtered.length} entr${filtered.length === 1 ? 'y' : 'ies'} matching filters</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-secondary btn-sm" id="entCapitalBtn">+ Capital</button>
          <button class="btn btn-primary btn-sm" id="entCollectBtn">+ Collection</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="form-grid cols-2" style="gap:10px;">
          <div class="field">
            <label>Entry Type</label>
            <select id="efType">
              <option value="all"${f.type === 'all' ? ' selected' : ''}>All Types</option>
              <option value="collection"${f.type === 'collection' ? ' selected' : ''}>Collections &amp; Returns</option>
              <option value="capital"${f.type === 'capital' ? ' selected' : ''}>Capital Given</option>
              <option value="interest_posted"${f.type === 'interest_posted' ? ' selected' : ''}>Auto-Posted Interest</option>
              <option value="adjustment"${f.type === 'adjustment' ? ' selected' : ''}>Adjustments</option>
            </select>
          </div>
          <div class="field">
            <label>Client</label>
            <select id="efClient">
              <option value="all">All Clients</option>
              ${state.clients.map((c) => `<option value="${U.escapeHTML(c.id)}"${f.clientId === c.id ? ' selected' : ''}>${U.escapeHTML(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Payment Mode</label>
            <select id="efMode">
              <option value="all"${f.mode === 'all' ? ' selected' : ''}>All Modes</option>
              <option value="cash"${f.mode === 'cash' ? ' selected' : ''}>Cash</option>
              <option value="gpay"${f.mode === 'gpay' ? ' selected' : ''}>GPay</option>
              <option value="bank"${f.mode === 'bank' ? ' selected' : ''}>Bank Transfer</option>
            </select>
          </div>
          <div class="field">
            <label>Account (From / To)</label>
            <select id="efAccount">
              <option value="all">All Accounts</option>
              ${state.accounts.map((a) => `<option value="${U.escapeHTML(a.id)}"${f.accountId === a.id ? ' selected' : ''}>${U.escapeHTML(a.name)} (${U.escapeHTML(a.holder || 'Self')})</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>From Date</label>
            <input type="date" id="efFrom" value="${f.from}">
          </div>
          <div class="field">
            <label>To Date</label>
            <input type="date" id="efTo" value="${f.to}">
          </div>
        </div>
        <div class="row-between" style="margin-top:10px;">
          <div class="row-gap small">
            <span>Cap: <strong class="num text-rose">${fmt(sumCap)}</strong></span>
            <span>Int. Post: <strong class="num text-amber">${fmt(sumIntPost)}</strong></span>
            <span>Int. Coll: <strong class="num text-green">${fmt(sumIntColl)}</strong></span>
            <span>Prin. Ret: <strong class="num text-green">${fmt(sumPrinRet)}</strong></span>
          </div>
          <button class="link-btn" id="efClear">Reset Filters</button>
        </div>
      </div>

      <div class="card">
        ${filtered.length === 0
          ? `<div class="empty-state"><p class="empty-desc">No entries match your filters.</p></div>`
          : `<div class="entry-list">${filtered.map((ev) => renderEntryRowHTML(ev, true, true)).join('')}</div>`
        }
      </div>
    `;

    mainView.querySelector('#entCapitalBtn').onclick = () => openCapitalModal();
    mainView.querySelector('#entCollectBtn').onclick = () => openCollectionModal();
    mainView.querySelector('#efType').onchange = (e) => { f.type = e.target.value; renderEntries(); };
    mainView.querySelector('#efClient').onchange = (e) => { f.clientId = e.target.value; renderEntries(); };
    mainView.querySelector('#efMode').onchange = (e) => { f.mode = e.target.value; renderEntries(); };
    mainView.querySelector('#efAccount').onchange = (e) => { f.accountId = e.target.value; renderEntries(); };
    mainView.querySelector('#efFrom').onchange = (e) => { f.from = e.target.value; renderEntries(); };
    mainView.querySelector('#efTo').onchange = (e) => { f.to = e.target.value; renderEntries(); };
    mainView.querySelector('#efClear').onclick = () => {
      ui.entryFilters = { type: 'all', clientId: 'all', mode: 'all', accountId: 'all', from: '', to: '' };
      renderEntries();
    };
    wireEditTxButtons(mainView);
  }

  /* =====================================================================
   * VIEW 5: ACCOUNTS (Cash / GPay / Whose Bank)
   * ===================================================================== */
  function renderAccounts() {
    const summary = E.computeAccountSummary(state.accounts, state.transactions);

    mainView.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Accounts &amp; Banks</h1>
          <p class="page-subtitle">Track Cash, GPay, and whose bank account gave capital or received payments</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary btn-sm" id="btnAddAccount">${ICONS.plus} Add Account</button>
        </div>
      </div>

      <div class="grid-cards cols-3">
        ${summary.map((row) => {
          const a = row.account;
          const isReal = state.accounts.some((x) => x.id === a.id);
          return `
            <div class="account-card">
              <div class="row-between">
                <div style="min-width:0;">
                  <div class="bold" style="font-size:15.5px;">${U.escapeHTML(a.name)}</div>
                  <div class="small muted">Holder: <strong>${U.escapeHTML(a.holder || 'Self')}</strong>${a.details ? ` · ${U.escapeHTML(a.details)}` : ''}</div>
                </div>
                <span class="badge ${modeBadgeClass(a.type)}">${U.modeLabel(a.type)}</span>
              </div>
              <div class="acc-stats">
                <div>
                  <div class="cm-label">Capital Out</div>
                  <div class="small bold num text-rose">${fmt(row.capitalGivenOut)}</div>
                </div>
                <div>
                  <div class="cm-label">Int. In</div>
                  <div class="small bold num text-green">${fmt(row.interestCollectedIn)}</div>
                </div>
                <div>
                  <div class="cm-label">Prin. Ret</div>
                  <div class="small bold num text-green">${fmt(row.principalReturnedIn)}</div>
                </div>
              </div>
              <div class="row-between small">
                <span class="muted">Net Flow: <strong class="num ${row.netFlow >= 0 ? 'text-green' : 'text-rose'}">${fmt(row.netFlow)}</strong></span>
                <span class="row-gap">
                  <button class="link-btn" data-filter-acc="${U.escapeHTML(a.id)}">Entries (${row.capitalCount + row.collectionCount})</button>
                  ${isReal ? `<button class="link-btn" data-edit-acc="${U.escapeHTML(a.id)}">Edit</button>` : ''}
                </span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    mainView.querySelector('#btnAddAccount').onclick = () => openAccountModal();
    mainView.querySelectorAll('[data-edit-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acc = state.accounts.find((x) => x.id === btn.dataset.editAcc);
        if (acc) openAccountModal(acc);
      });
    });
    mainView.querySelectorAll('[data-filter-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.entryFilters = { type: 'all', clientId: 'all', mode: 'all', accountId: btn.dataset.filterAcc, from: '', to: '' };
        navigate('entries');
      });
    });
  }

  /* =====================================================================
   * VIEW 6: EXPORT, SETTINGS & BACKUP
   * ===================================================================== */
  function getAvailableYears(yearType) {
    const years = new Set();
    const now = new Date();
    const curY = yearType === 'fy' ? (now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1) : now.getFullYear();
    years.add(curY);
    for (const tx of state.transactions) {
      const p = U.parseISO(tx.date);
      if (!p) continue;
      if (yearType === 'fy') {
        years.add(p.m >= 4 ? p.y : p.y - 1);
      } else {
        years.add(p.y);
      }
    }
    return [...years].sort((a, b) => b - a);
  }

  function renderExport() {
    const eo = ui.exportOpts;
    const availYears = getAvailableYears(eo.yearType);
    if (!availYears.includes(Number(eo.year))) eo.year = availYears[0];

    const targetClients = eo.scope === 'all'
      ? state.clients
      : state.clients.filter((c) => c.id === eo.scope);
    const scopeLabel = eo.scope === 'all'
      ? `All Clients (${targetClients.length})`
      : (targetClients[0]?.name || 'Selected Client');

    let startDate = null;
    let endDate = U.todayISO();
    let periodLabel = 'Full Transaction Period';
    let fileTag = 'FullPeriod';

    if (eo.periodType === 'year') {
      const r = U.yearRange(eo.year, eo.yearType);
      startDate = r.start;
      endDate = r.end;
      periodLabel = r.label;
      fileTag = r.fileTag;
    }

    const preview = E.computePeriodReport(targetClients, state.transactions, startDate, endDate, state.settings);
    const pt = preview.totals;

    mainView.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Export &amp; Settings</h1>
          <p class="page-subtitle">Download real multi-sheet Excel (.xlsx) reports, back up locally, or adjust calculation rules</p>
        </div>
      </div>

      <div class="grid-2">
        <!-- Excel Export Card -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Export to Excel (.xlsx)</h2>
              <div class="card-hint">Includes Summary, Transactions, Capital Given, Interest Postings, Collections &amp; Account Summary sheets</div>
            </div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="exScope">Client Scope</label>
              <select id="exScope">
                <option value="all"${eo.scope === 'all' ? ' selected' : ''}>All Clients (${state.clients.length})</option>
                ${state.clients.map((c) => `<option value="${U.escapeHTML(c.id)}"${eo.scope === c.id ? ' selected' : ''}>${U.escapeHTML(c.name)}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label>Export Period</label>
              <div class="tabs">
                <button type="button" class="tab-btn${eo.periodType === 'full' ? ' active' : ''}" data-ex-period="full">Full Period</button>
                <button type="button" class="tab-btn${eo.periodType === 'year' ? ' active' : ''}" data-ex-period="year">Full Year</button>
              </div>
            </div>

            ${eo.periodType === 'year' ? `
              <div class="form-grid cols-2">
                <div class="field">
                  <label for="exYearType">Year Format</label>
                  <select id="exYearType">
                    <option value="fy"${eo.yearType === 'fy' ? ' selected' : ''}>Financial Year (Apr–Mar)</option>
                    <option value="cy"${eo.yearType === 'cy' ? ' selected' : ''}>Calendar Year (Jan–Dec)</option>
                  </select>
                </div>
                <div class="field">
                  <label for="exYear">Select Year</label>
                  <select id="exYear">
                    ${availYears.map((y) => {
                      const info = U.yearRange(y, eo.yearType);
                      return `<option value="${y}"${Number(eo.year) === y ? ' selected' : ''}>${info.label}</option>`;
                    }).join('')}
                  </select>
                </div>
              </div>
            ` : ''}

            <div class="info-strip" style="display:grid;gap:6px;">
              <div class="row-between">
                <strong>${U.escapeHTML(periodLabel)}</strong>
                <span>${preview.periodLedger.length} ledger rows</span>
              </div>
              <div class="small">
                Range: ${startDate ? `${U.formatDateDisplay(startDate)} – ${U.formatDateDisplay(endDate)}` : `Beginning – ${U.formatDateDisplay(endDate)}`}
              </div>
              <div class="row-between small" style="padding-top:4px;border-top:1px solid var(--primary-border);">
                <span>Closing Principal: <strong class="num">${fmt(pt.closingPrincipal)}</strong></span>
                <span>Pending Int.: <strong class="num">${fmt(pt.closingPending)}</strong></span>
              </div>
              <div class="row-between small">
                <span>Capital Given: <strong class="num">${fmt(pt.capitalGiven)}</strong></span>
                <span>Int. Collected: <strong class="num">${fmt(pt.interestCollected)}</strong></span>
              </div>
            </div>

            <button class="btn btn-primary btn-block" id="btnDoExcelExport" ${targetClients.length === 0 ? 'disabled' : ''}>
              ${ICONS.download} Download Excel (.xlsx)
            </button>
          </div>
        </div>

        <div class="stack-md">
          <!-- Calculation & App Settings -->
          <div class="card">
            <h2 class="card-title" style="margin-bottom:12px;">Ledger Settings</h2>
            <div class="form-grid">
              <div class="form-grid cols-2">
                <div class="field">
                  <label for="setBizName">Book Name</label>
                  <input type="text" id="setBizName" value="${U.escapeHTML(state.settings.businessName || 'CapitalBook')}">
                </div>
                <div class="field">
                  <label for="setCurrency">Currency Symbol</label>
                  <input type="text" id="setCurrency" maxlength="4" value="${U.escapeHTML(state.settings.currencySymbol || '₹')}">
                </div>
              </div>
              <div class="field">
                <label for="setCalcMethod">Monthly Interest Calculation Rule</label>
                <select id="setCalcMethod">
                  <option value="posting_date_balance"${state.settings.calcMethod === 'posting_date_balance' ? ' selected' : ''}>Balance on Monthly Posting Date (Simple / Standard)</option>
                  <option value="daily_prorata"${state.settings.calcMethod === 'daily_prorata' ? ' selected' : ''}>Daily Pro-Rata within Month (For Mid-Month Returns)</option>
                </select>
              </div>
              <div class="form-grid cols-2">
                <div class="field">
                  <label for="setRound">Interest Rounding</label>
                  <select id="setRound">
                    <option value="nearest_rupee"${state.settings.roundInterest === 'nearest_rupee' ? ' selected' : ''}>Nearest Whole Unit (e.g. ₹1)</option>
                    <option value="paise"${state.settings.roundInterest === 'paise' ? ' selected' : ''}>Exact 2 Decimals (Paise)</option>
                  </select>
                </div>
                <div class="field">
                  <label for="setDefaultYearType">Default Excel Year</label>
                  <select id="setDefaultYearType">
                    <option value="fy"${state.settings.defaultYearType === 'fy' ? ' selected' : ''}>Financial Year (Apr–Mar)</option>
                    <option value="cy"${state.settings.defaultYearType === 'cy' ? ' selected' : ''}>Calendar Year (Jan–Dec)</option>
                  </select>
                </div>
              </div>
              <button class="btn btn-soft btn-sm" id="btnSaveSettings" style="justify-self:start;">Save Settings</button>
            </div>
          </div>

          <!-- Local Backup & Restore -->
          <div class="card">
            <h2 class="card-title" style="margin-bottom:6px;">Local Backup &amp; Restore</h2>
            <p class="small muted" style="margin:0 0 12px;">
              All data is stored privately inside this browser's local storage. Download a JSON backup regularly so you can move data to another phone or restore after clearing browser history.
            </p>
            <div class="row-gap">
              <button class="btn btn-secondary btn-sm" id="btnBackupJson">${ICONS.download} Backup Data (.json)</button>
              <button class="btn btn-secondary btn-sm" id="btnRestoreJson">${ICONS.upload} Restore Backup</button>
              <input type="file" id="restoreFileInput" accept=".json,application/json" class="hidden">
            </div>
            <div class="divider"></div>
            <div class="row-gap">
              <button class="btn btn-secondary btn-sm" id="btnLoadDemo2">Load Sample Data</button>
              <button class="btn btn-danger btn-sm" id="btnClearAll">Clear All Data</button>
            </div>
          </div>
        </div>
      </div>
    `;

    mainView.querySelector('#exScope').onchange = (e) => { eo.scope = e.target.value; renderExport(); };
    mainView.querySelectorAll('[data-ex-period]').forEach((b) => {
      b.onclick = () => { eo.periodType = b.dataset.exPeriod; renderExport(); };
    });
    const ytEl = mainView.querySelector('#exYearType');
    if (ytEl) ytEl.onchange = (e) => { eo.yearType = e.target.value; renderExport(); };
    const yEl = mainView.querySelector('#exYear');
    if (yEl) yEl.onchange = (e) => { eo.year = Number(e.target.value); renderExport(); };

    mainView.querySelector('#btnDoExcelExport').onclick = () => {
      const slugScope = eo.scope === 'all' ? 'AllClients' : U.slugify(scopeLabel);
      const filename = `CapitalBook_${slugScope}_${fileTag}_${U.todayISO()}.xlsx`;
      X.exportCapitalBookReport(preview, {
        accountsById: accountsById(),
        periodLabel,
        scopeLabel,
        businessName: state.settings.businessName || 'CapitalBook',
        currencySymbol: sym(),
        calcMethod: state.settings.calcMethod,
        filename,
      });
      showToast(`Exported ${filename}`);
    };

    mainView.querySelector('#btnSaveSettings').onclick = () => {
      state.settings.businessName = mainView.querySelector('#setBizName').value.trim() || 'CapitalBook';
      state.settings.currencySymbol = mainView.querySelector('#setCurrency').value.trim() || '₹';
      state.settings.calcMethod = mainView.querySelector('#setCalcMethod').value;
      state.settings.roundInterest = mainView.querySelector('#setRound').value;
      state.settings.defaultYearType = mainView.querySelector('#setDefaultYearType').value;
      ui.exportOpts.yearType = state.settings.defaultYearType;
      persist();
      showToast('Settings saved — totals recalculated');
      renderExport();
    };

    mainView.querySelector('#btnBackupJson').onclick = () => {
      S.exportJSONBackup(state);
      showToast('Backup JSON downloaded');
    };

    const fileInput = mainView.querySelector('#restoreFileInput');
    mainView.querySelector('#btnRestoreJson').onclick = () => fileInput.click();
    fileInput.onchange = () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const restored = S.parseJSONBackup(reader.result);
          confirmDialog(
            'Restore Backup?',
            `Replace current local data with backup containing ${restored.clients.length} client(s) and ${restored.transactions.length} transaction(s)?`,
            'Restore Now',
            () => {
              state = restored;
              persist();
              showToast('Backup restored successfully');
              navigate('dashboard');
            }
          );
        } catch (err) {
          showToast(err.message || 'Invalid backup file', true);
        } finally {
          fileInput.value = '';
        }
      };
      reader.readAsText(file);
    };

    mainView.querySelector('#btnLoadDemo2').onclick = () => {
      confirmDialog(
        'Load Sample Data?',
        'This replaces existing data in this browser with 3 demo clients and sample transactions so you can test the ledger & Excel export.',
        'Load Demo',
        () => {
          state = S.createSampleData();
          persist();
          showToast('Sample data loaded');
          navigate('dashboard');
        }
      );
    };

    mainView.querySelector('#btnClearAll').onclick = () => {
      confirmDialog(
        'Clear All Data?',
        'Permanently delete all clients and transactions stored in this browser? Consider downloading a JSON backup first.',
        'Clear Everything',
        () => {
          state = S.defaultState();
          persist();
          showToast('All data cleared');
          navigate('dashboard');
        }
      );
    };
  }

  /* =====================================================================
   * MASTER RENDER & INITIALIZATION
   * ===================================================================== */
  function render() {
    updateNavHighlight();
    updateBrandTitles();
    if (ui.view === 'dashboard') renderDashboard();
    else if (ui.view === 'clients') renderClients();
    else if (ui.view === 'client_detail') renderClientDetail();
    else if (ui.view === 'entries') renderEntries();
    else if (ui.view === 'accounts') renderAccounts();
    else if (ui.view === 'export') renderExport();
  }

  // Wire global navigation
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')));
  });
  document.getElementById('sidebarQuickCollect').onclick = () => openCollectionModal();
  document.getElementById('sidebarQuickCapital').onclick = () => openCapitalModal();
  document.getElementById('mobileQuickAddBtn').onclick = () => openQuickAddMenu();
  document.getElementById('mobileExportBtn').onclick = () => navigate('export');

  // Expose tiny debug handle for automated verification if needed
  window.CB_APP = {
    getState: () => state,
    setState: (s) => { state = s; persist(); render(); },
    navigate,
    render,
  };

  render();
})();
