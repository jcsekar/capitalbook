/* CapitalBook deterministic financial engine
 * - Monthly interest is posted on each capital tranche's given-date every month (anchored, e.g., 31st -> Feb 28/29 -> Mar 31)
 * - Supports FIFO principal return allocation OR manual tranche selection
 * - Supports two interest basis modes:
 *     'posting_date_balance' (default): balance remaining on the posting date × monthly rate
 *     'daily_prorata': day-weighted average balance across the monthly cycle × monthly rate
 */
(function (global) {
  'use strict';

  const U = global.CB_UTILS;

  function sortTxns(list) {
    const order = { capital: 1, return: 2, adjustment: 3, collection: 4 };
    return [...list].sort((a, b) => {
      const dc = U.compareISO(a.date, b.date);
      if (dc !== 0) return dc;
      const tc = (order[a.type] || 9) - (order[b.type] || 9);
      if (tc !== 0) return tc;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }

  /**
   * Computes complete ledger, tranches, posted interest schedule, and summary for one client up to `asOfDate`.
   */
  function computeClientLedger(client, allTransactions, asOfDate, settings = {}) {
    const calcMethod = settings.calcMethod || 'posting_date_balance';
    const roundMode = settings.roundInterest || 'nearest_rupee'; // 'nearest_rupee' or 'paise'
    const asOf = asOfDate || U.todayISO();

    const roundInt = (v) => (roundMode === 'nearest_rupee' ? Math.round(v) : U.roundMoney(v));

    const clientTxns = sortTxns(
      allTransactions.filter((t) => t.clientId === client.id && t.date <= asOf)
    );

    // 1. Build capital tranches
    const tranches = [];
    const trancheMap = {};

    for (const tx of clientTxns) {
      if (tx.type === 'capital') {
        const parsed = U.parseISO(tx.date);
        if (!parsed) continue;
        const rate = tx.interestRate != null && tx.interestRate !== ''
          ? Number(tx.interestRate)
          : Number(client.interestRate || 0);
        const tranche = {
          id: tx.id,
          date: tx.date,
          anchorY: parsed.y,
          anchorM: parsed.m,
          anchorDay: parsed.d,
          originalAmount: U.roundMoney(tx.amount),
          remainingAmount: U.roundMoney(tx.amount),
          rate, // % per month
          mode: tx.mode,
          accountId: tx.accountId,
          notes: tx.notes || '',
          // events affecting remaining principal for exact date lookup
          reductions: [], // { date, amount, txnId }
          postings: [],
          totalPosted: 0,
          nextPostingDate: null,
          nextPostingEstimate: 0,
        };
        tranches.push(tranche);
        trancheMap[tx.id] = tranche;
      }
    }

    // 2. Apply principal returns (manual tranche if specified, otherwise FIFO oldest open tranche first)
    const principalReturns = clientTxns.filter((t) => (Number(t.principalAmount) || 0) > 0);
    const unallocatedReturns = [];

    for (const tx of principalReturns) {
      let rem = U.roundMoney(tx.principalAmount);
      if (tx.trancheId && trancheMap[tx.trancheId]) {
        const tr = trancheMap[tx.trancheId];
        if (tr.date <= tx.date && tr.remainingAmount > 0) {
          const take = U.roundMoney(Math.min(rem, tr.remainingAmount));
          if (take > 0) {
            tr.remainingAmount = U.roundMoney(tr.remainingAmount - take);
            tr.reductions.push({ date: tx.date, amount: take, txnId: tx.id });
            rem = U.roundMoney(rem - take);
          }
        }
      }
      // Allocate remaining FIFO to tranches active on or before tx.date
      if (rem > 0) {
        for (const tr of tranches) {
          if (rem <= 0) break;
          if (tr.date > tx.date || tr.remainingAmount <= 0) continue;
          const take = U.roundMoney(Math.min(rem, tr.remainingAmount));
          if (take > 0) {
            tr.remainingAmount = U.roundMoney(tr.remainingAmount - take);
            tr.reductions.push({ date: tx.date, amount: take, txnId: tx.id });
            rem = U.roundMoney(rem - take);
          }
        }
      }
      if (rem > 0) {
        unallocatedReturns.push({ txnId: tx.id, date: tx.date, amount: rem });
      }
    }

    // Helper: remaining balance of a tranche at start/end of a specific date
    function trancheBalanceOnDate(tr, dateISO, inclusiveOfSameDayReduction = true) {
      let bal = tr.originalAmount;
      for (const r of tr.reductions) {
        if (inclusiveOfSameDayReduction ? r.date <= dateISO : r.date < dateISO) {
          bal = U.roundMoney(bal - r.amount);
        }
      }
      return Math.max(0, bal);
    }

    // Helper: daily weighted average balance in (cycleStart, cycleEnd]
    function weightedAverageBalance(tr, cycleStart, cycleEnd) {
      const totalDays = U.diffDays(cycleStart, cycleEnd);
      if (totalDays <= 0) return { avgBalance: 0, totalDays: 0, segments: [] };

      // Collect reduction dates strictly inside [cycleStart, cycleEnd)
      // On reduction date d, old balance held until d (so days = d - cur), new balance from d onward
      const events = tr.reductions
        .filter((r) => r.date > cycleStart && r.date < cycleEnd)
        .sort((a, b) => U.compareISO(a.date, b.date));

      let cur = cycleStart;
      let weightedSum = 0;
      const segments = [];

      for (const ev of events) {
        const d = U.diffDays(cur, ev.date);
        const bal = trancheBalanceOnDate(tr, cur, true);
        if (d > 0) {
          weightedSum += bal * d;
          segments.push({ from: cur, to: ev.date, days: d, balance: bal });
        }
        cur = ev.date;
      }
      const tailDays = U.diffDays(cur, cycleEnd);
      const tailBal = trancheBalanceOnDate(tr, cur, true);
      if (tailDays > 0) {
        weightedSum += tailBal * tailDays;
        segments.push({ from: cur, to: cycleEnd, days: tailDays, balance: tailBal });
      }

      return {
        avgBalance: weightedSum / totalDays,
        totalDays,
        segments,
      };
    }

    // 3. Generate monthly interest postings anchored on each tranche's given date
    const postings = [];

    for (const tr of tranches) {
      let monthIdx = 1;
      let prevDate = tr.date;

      while (true) {
        const postDate = U.addMonthsAnchored(tr.anchorY, tr.anchorM, tr.anchorDay, monthIdx);
        if (postDate > asOf) {
          // Record next upcoming posting date if tranche still has balance
          if (tr.remainingAmount > 0 && tr.rate > 0) {
            tr.nextPostingDate = postDate;
            tr.nextPostingEstimate = roundInt((tr.remainingAmount * tr.rate) / 100);
          }
          break;
        }

        let interest = 0;
        let principalBasis = 0;
        let basisNote = '';

        if (calcMethod === 'daily_prorata') {
          const w = weightedAverageBalance(tr, prevDate, postDate);
          principalBasis = U.roundMoney(w.avgBalance);
          interest = roundInt((w.avgBalance * tr.rate) / 100);
          if (w.segments.length > 1) {
            basisNote = `Pro-rata across ${w.totalDays}d (avg ${principalBasis})`;
          } else {
            basisNote = `${w.totalDays}d full cycle`;
          }
        } else {
          principalBasis = trancheBalanceOnDate(tr, postDate, true);
          interest = roundInt((principalBasis * tr.rate) / 100);
          basisNote = `Bal on posting date`;
        }

        if (interest > 0) {
          const pEntry = {
            id: `post_${tr.id}_${monthIdx}`,
            type: 'interest_posted',
            date: postDate,
            cycleStart: prevDate,
            monthNumber: monthIdx,
            trancheId: tr.id,
            trancheDate: tr.date,
            rate: tr.rate,
            principalBasis,
            amount: interest,
            basisNote,
            clientId: client.id,
            clientName: client.name,
            notes: `Month #${monthIdx} interest (${tr.rate}% on capital from ${U.formatDateDisplay(tr.date)})`,
          };
          postings.push(pEntry);
          tr.postings.push(pEntry);
          tr.totalPosted = U.roundMoney(tr.totalPosted + interest);
        }

        prevDate = postDate;
        monthIdx += 1;

        // Safety stop if balance was already zero and stays zero forever
        if (trancheBalanceOnDate(tr, postDate, true) <= 0) {
          break;
        }
      }
    }

    // Also include manual interest adjustments if any
    const adjustments = clientTxns.filter((t) => t.type === 'adjustment');
    const totalAdjustments = U.roundMoney(
      adjustments.reduce((sum, a) => sum + (Number(a.amount) || 0), 0)
    );

    // 4. Totals
    const totalCapitalGiven = U.roundMoney(
      tranches.reduce((sum, tr) => sum + tr.originalAmount, 0)
    );
    const totalPrincipalReturned = U.roundMoney(
      principalReturns.reduce((sum, tx) => sum + (Number(tx.principalAmount) || 0), 0)
    );
    const activePrincipal = U.roundMoney(Math.max(0, totalCapitalGiven - totalPrincipalReturned));

    const totalAutoPosted = U.roundMoney(postings.reduce((sum, p) => sum + p.amount, 0));
    const totalInterestPosted = U.roundMoney(totalAutoPosted + totalAdjustments);

    const totalInterestCollected = U.roundMoney(
      clientTxns.reduce((sum, tx) => sum + (Number(tx.interestAmount) || 0), 0)
    );

    const pendingInterest = U.roundMoney(totalInterestPosted - totalInterestCollected);

    // Accrued (unposted) interest estimate since last posting date / tranche date up to asOf
    let accruedUnposted = 0;
    for (const tr of tranches) {
      if (tr.remainingAmount <= 0 || tr.rate <= 0) continue;
      const lastPostDate = tr.postings.length > 0
        ? tr.postings[tr.postings.length - 1].date
        : tr.date;
      if (lastPostDate < asOf && tr.nextPostingDate && tr.nextPostingDate > lastPostDate) {
        const cycleDays = U.diffDays(lastPostDate, tr.nextPostingDate);
        const elapsed = U.diffDays(lastPostDate, asOf);
        if (cycleDays > 0 && elapsed > 0) {
          const est = ((tr.remainingAmount * tr.rate) / 100) * (elapsed / cycleDays);
          accruedUnposted += est;
        }
      }
    }
    accruedUnposted = roundInt(accruedUnposted);

    // Next posting date across open tranches
    const upcomingTranches = tranches
      .filter((tr) => tr.remainingAmount > 0 && tr.nextPostingDate)
      .sort((a, b) => U.compareISO(a.nextPostingDate, b.nextPostingDate));
    const nextPostingDate = upcomingTranches.length > 0 ? upcomingTranches[0].nextPostingDate : null;
    const nextPostingAmount = upcomingTranches.length > 0
      ? U.roundMoney(
          upcomingTranches
            .filter((tr) => tr.nextPostingDate === nextPostingDate)
            .reduce((s, tr) => s + tr.nextPostingEstimate, 0)
        )
      : 0;

    // Monthly expected interest at current active balance
    const monthlyExpected = roundInt(
      tranches.reduce((s, tr) => s + (tr.remainingAmount * tr.rate) / 100, 0)
    );

    // 5. Combined chronological ledger with running balances
    const combinedEvents = [];
    for (const tx of clientTxns) {
      if (tx.type === 'capital') {
        combinedEvents.push({
          sortKey: 1,
          date: tx.date,
          createdAt: tx.createdAt || '',
          kind: 'capital',
          txn: tx,
          capitalGiven: U.roundMoney(tx.amount),
          principalReturned: 0,
          interestPosted: 0,
          interestCollected: 0,
          mode: tx.mode,
          accountId: tx.accountId,
          notes: tx.notes || '',
          rate: tx.interestRate != null && tx.interestRate !== '' ? Number(tx.interestRate) : Number(client.interestRate || 0),
          trancheRef: tx.date,
        });
      } else if (tx.type === 'collection' || tx.type === 'return') {
        combinedEvents.push({
          sortKey: 4,
          date: tx.date,
          createdAt: tx.createdAt || '',
          kind: tx.type,
          txn: tx,
          capitalGiven: 0,
          principalReturned: U.roundMoney(tx.principalAmount || 0),
          interestPosted: 0,
          interestCollected: U.roundMoney(tx.interestAmount || 0),
          mode: tx.mode,
          accountId: tx.accountId,
          reference: tx.reference || '',
          notes: tx.notes || '',
        });
      } else if (tx.type === 'adjustment') {
        combinedEvents.push({
          sortKey: 3,
          date: tx.date,
          createdAt: tx.createdAt || '',
          kind: 'adjustment',
          txn: tx,
          capitalGiven: 0,
          principalReturned: 0,
          interestPosted: U.roundMoney(tx.amount || 0),
          interestCollected: 0,
          mode: '',
          accountId: '',
          notes: tx.notes || 'Interest Adjustment',
        });
      }
    }

    for (const p of postings) {
      combinedEvents.push({
        sortKey: 2, // interest posting appears on posting date before collection on same day
        date: p.date,
        createdAt: p.trancheDate,
        kind: 'interest_posted',
        posting: p,
        capitalGiven: 0,
        principalReturned: 0,
        interestPosted: p.amount,
        interestCollected: 0,
        rate: p.rate,
        principalBasis: p.principalBasis,
        trancheRef: p.trancheDate,
        notes: p.notes,
      });
    }

    combinedEvents.sort((a, b) => {
      const dc = U.compareISO(a.date, b.date);
      if (dc !== 0) return dc;
      if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

    let runPrincipal = 0;
    let runPending = 0;
    const ledger = combinedEvents.map((ev) => {
      runPrincipal = U.roundMoney(runPrincipal + ev.capitalGiven - ev.principalReturned);
      runPending = U.roundMoney(runPending + ev.interestPosted - ev.interestCollected);
      return {
        ...ev,
        clientId: client.id,
        clientName: client.name,
        runningPrincipal: runPrincipal,
        runningPendingInterest: runPending,
      };
    });

    return {
      client,
      tranches,
      postings,
      ledger,
      unallocatedReturns,
      summary: {
        totalCapitalGiven,
        totalPrincipalReturned,
        activePrincipal,
        totalAutoPosted,
        totalAdjustments,
        totalInterestPosted,
        totalInterestCollected,
        pendingInterest,
        accruedUnposted,
        monthlyExpected,
        nextPostingDate,
        nextPostingAmount,
        openTrancheCount: tranches.filter((t) => t.remainingAmount > 0).length,
      },
    };
  }

  /**
   * Computes portfolio summary across all clients.
   */
  function computePortfolio(clients, transactions, asOfDate, settings = {}) {
    const asOf = asOfDate || U.todayISO();
    const clientLedgers = clients.map((c) => computeClientLedger(c, transactions, asOf, settings));
    const ledgerByClient = {};
    let totalCapitalGiven = 0;
    let totalPrincipalReturned = 0;
    let activePrincipal = 0;
    let totalInterestPosted = 0;
    let totalInterestCollected = 0;
    let pendingInterest = 0;
    let accruedUnposted = 0;
    let monthlyExpected = 0;

    for (const cl of clientLedgers) {
      ledgerByClient[cl.client.id] = cl;
      totalCapitalGiven += cl.summary.totalCapitalGiven;
      totalPrincipalReturned += cl.summary.totalPrincipalReturned;
      activePrincipal += cl.summary.activePrincipal;
      totalInterestPosted += cl.summary.totalInterestPosted;
      totalInterestCollected += cl.summary.totalInterestCollected;
      pendingInterest += cl.summary.pendingInterest;
      accruedUnposted += cl.summary.accruedUnposted;
      monthlyExpected += cl.summary.monthlyExpected;
    }

    return {
      asOf,
      clientLedgers,
      ledgerByClient,
      totals: {
        totalCapitalGiven: U.roundMoney(totalCapitalGiven),
        totalPrincipalReturned: U.roundMoney(totalPrincipalReturned),
        activePrincipal: U.roundMoney(activePrincipal),
        totalInterestPosted: U.roundMoney(totalInterestPosted),
        totalInterestCollected: U.roundMoney(totalInterestCollected),
        pendingInterest: U.roundMoney(pendingInterest),
        accruedUnposted: U.roundMoney(accruedUnposted),
        monthlyExpected: U.roundMoney(monthlyExpected),
      },
    };
  }

  /**
   * Slices a portfolio (or single client) for a date range [startDate, endDate] with exact Opening & Closing balances.
   */
  function computePeriodReport(clients, transactions, startDate, endDate, settings = {}) {
    const targetClients = clients;
    const allEnd = endDate || U.todayISO();
    const useStart = startDate || null;

    const clientSummaries = [];
    const periodLedger = [];
    const periodPostings = [];
    const periodCapital = [];
    const periodCollections = [];
    const accountStats = {};

    function ensureAccountStat(accountId) {
      const key = accountId || '__unspecified__';
      if (!accountStats[key]) {
        accountStats[key] = {
          accountId: key,
          capitalGivenOut: 0,
          interestCollectedIn: 0,
          principalReturnedIn: 0,
          capitalCount: 0,
          collectionCount: 0,
        };
      }
      return accountStats[key];
    }

    let grandOpeningPrincipal = 0;
    let grandCapitalGiven = 0;
    let grandPrincipalReturned = 0;
    let grandClosingPrincipal = 0;
    let grandOpeningPending = 0;
    let grandInterestPosted = 0;
    let grandInterestCollected = 0;
    let grandClosingPending = 0;

    for (const client of targetClients) {
      const full = computeClientLedger(client, transactions, allEnd, settings);
      let openP = 0;
      let openPend = 0;
      let capG = 0;
      let pRet = 0;
      let intPost = 0;
      let intColl = 0;

      for (const row of full.ledger) {
        if (useStart && row.date < useStart) {
          openP = row.runningPrincipal;
          openPend = row.runningPendingInterest;
          continue;
        }
        if (row.date > allEnd) continue;

        capG += row.capitalGiven;
        pRet += row.principalReturned;
        intPost += row.interestPosted;
        intColl += row.interestCollected;
        periodLedger.push(row);

        if (row.kind === 'capital') {
          periodCapital.push(row);
          const st = ensureAccountStat(row.accountId);
          st.capitalGivenOut = U.roundMoney(st.capitalGivenOut + row.capitalGiven);
          st.capitalCount += 1;
        } else if (row.kind === 'collection' || row.kind === 'return') {
          periodCollections.push(row);
          const st = ensureAccountStat(row.accountId);
          st.interestCollectedIn = U.roundMoney(st.interestCollectedIn + row.interestCollected);
          st.principalReturnedIn = U.roundMoney(st.principalReturnedIn + row.principalReturned);
          st.collectionCount += 1;
        } else if (row.kind === 'interest_posted' && row.posting) {
          periodPostings.push(row.posting);
        }
      }

      const closeP = U.roundMoney(openP + capG - pRet);
      const closePend = U.roundMoney(openPend + intPost - intColl);

      grandOpeningPrincipal += openP;
      grandCapitalGiven += capG;
      grandPrincipalReturned += pRet;
      grandClosingPrincipal += closeP;
      grandOpeningPending += openPend;
      grandInterestPosted += intPost;
      grandInterestCollected += intColl;
      grandClosingPending += closePend;

      clientSummaries.push({
        client,
        openingPrincipal: U.roundMoney(openP),
        capitalGiven: U.roundMoney(capG),
        principalReturned: U.roundMoney(pRet),
        closingPrincipal: closeP,
        openingPending: U.roundMoney(openPend),
        interestPosted: U.roundMoney(intPost),
        interestCollected: U.roundMoney(intColl),
        closingPending: closePend,
        nextPostingDate: full.summary.nextPostingDate,
      });
    }

    periodLedger.sort((a, b) => {
      const dc = U.compareISO(a.date, b.date);
      if (dc !== 0) return dc;
      if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
      return a.clientName.localeCompare(b.clientName);
    });
    periodPostings.sort((a, b) => U.compareISO(a.date, b.date) || a.clientName.localeCompare(b.clientName));
    periodCapital.sort((a, b) => U.compareISO(a.date, b.date) || a.clientName.localeCompare(b.clientName));
    periodCollections.sort((a, b) => U.compareISO(a.date, b.date) || a.clientName.localeCompare(b.clientName));

    return {
      startDate: useStart,
      endDate: allEnd,
      totals: {
        openingPrincipal: U.roundMoney(grandOpeningPrincipal),
        capitalGiven: U.roundMoney(grandCapitalGiven),
        principalReturned: U.roundMoney(grandPrincipalReturned),
        closingPrincipal: U.roundMoney(grandClosingPrincipal),
        openingPending: U.roundMoney(grandOpeningPending),
        interestPosted: U.roundMoney(grandInterestPosted),
        interestCollected: U.roundMoney(grandInterestCollected),
        closingPending: U.roundMoney(grandClosingPending),
      },
      clientSummaries,
      periodLedger,
      periodPostings,
      periodCapital,
      periodCollections,
      accountStats: Object.values(accountStats),
    };
  }

  /**
   * Computes all-time account cash flows.
   */
  function computeAccountSummary(accounts, transactions) {
    const map = {};
    for (const acc of accounts) {
      map[acc.id] = {
        account: acc,
        capitalGivenOut: 0,
        interestCollectedIn: 0,
        principalReturnedIn: 0,
        totalIn: 0,
        netFlow: 0,
        capitalCount: 0,
        collectionCount: 0,
      };
    }

    for (const tx of transactions) {
      if (tx.type !== 'capital' && tx.type !== 'collection' && tx.type !== 'return') continue;
      const key = tx.accountId;
      if (!map[key]) {
        map[key] = {
          account: { id: key || '__none__', name: 'Deleted / Unspecified Account', type: tx.mode || 'cash', holder: '—' },
          capitalGivenOut: 0,
          interestCollectedIn: 0,
          principalReturnedIn: 0,
          totalIn: 0,
          netFlow: 0,
          capitalCount: 0,
          collectionCount: 0,
        };
      }
      const row = map[key];
      if (tx.type === 'capital') {
        row.capitalGivenOut = U.roundMoney(row.capitalGivenOut + (Number(tx.amount) || 0));
        row.capitalCount += 1;
      } else {
        row.interestCollectedIn = U.roundMoney(row.interestCollectedIn + (Number(tx.interestAmount) || 0));
        row.principalReturnedIn = U.roundMoney(row.principalReturnedIn + (Number(tx.principalAmount) || 0));
        row.collectionCount += 1;
      }
    }

    return Object.values(map).map((r) => {
      r.totalIn = U.roundMoney(r.interestCollectedIn + r.principalReturnedIn);
      r.netFlow = U.roundMoney(r.totalIn - r.capitalGivenOut);
      return r;
    });
  }

  /**
   * Collects upcoming interest postings in the next `daysAhead` days (inclusive of today).
   */
  function getUpcomingPostings(portfolio, daysAhead = 14) {
    const today = portfolio.asOf || U.todayISO();
    const list = [];
    for (const cl of portfolio.clientLedgers) {
      for (const tr of cl.tranches) {
        if (tr.remainingAmount <= 0 || !tr.nextPostingDate) continue;
        const days = U.diffDays(today, tr.nextPostingDate);
        if (days >= 0 && days <= daysAhead) {
          list.push({
            clientId: cl.client.id,
            clientName: cl.client.name,
            trancheId: tr.id,
            trancheDate: tr.date,
            nextDate: tr.nextPostingDate,
            daysAway: days,
            rate: tr.rate,
            principal: tr.remainingAmount,
            estimatedInterest: tr.nextPostingEstimate,
          });
        }
      }
    }
    list.sort((a, b) => U.compareISO(a.nextDate, b.nextDate) || a.clientName.localeCompare(b.clientName));
    return list;
  }

  global.CB_ENGINE = {
    sortTxns,
    computeClientLedger,
    computePortfolio,
    computePeriodReport,
    computeAccountSummary,
    getUpcomingPostings,
  };
})(window);
