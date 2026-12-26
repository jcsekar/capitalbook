/* CapitalBook zero-dependency OOXML (.xlsx) workbook generator
 * Produces standards-compliant multi-sheet .xlsx files compatible with
 * Excel (desktop & mobile), Google Sheets, LibreOffice Calc, and Numbers.
 */
(function (global) {
  'use strict';

  const U = global.CB_UTILS;
  const encoder = new TextEncoder();

  // Precomputed CRC32 lookup table
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeZip(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    // DOS timestamp (fixed safe valid date/time)
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + name)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // STORE (no compression)
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      // Central directory header (46 bytes + name)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); // version made by
      cv.setUint16(6, 20, true); // version needed
      cv.setUint16(8, 0x0800, true); // UTF-8 flag
      cv.setUint16(10, 0, true); // STORE
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true); // extra len
      cv.setUint16(32, 0, true); // comment len
      cv.setUint16(34, 0, true); // disk start
      cv.setUint16(36, 0, true); // int attrs
      cv.setUint32(38, 0, true); // ext attrs
      cv.setUint32(42, offset, true); // local header offset
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + size;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  function xmlEscape(val) {
    return String(val == null ? '' : val)
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetter(idx) {
    let n = idx + 1;
    let s = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function sanitizeSheetName(name, used) {
    let clean = String(name || 'Sheet')
      .replace(/[:\\/?*[\]]/g, ' ')
      .trim()
      .slice(0, 31) || 'Sheet';
    let candidate = clean;
    let counter = 2;
    while (used.has(candidate.toLowerCase())) {
      const suffix = ` ${counter}`;
      candidate = clean.slice(0, 31 - suffix.length) + suffix;
      counter += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  }

  /**
   * Cell descriptor: primitive OR { v: value, s: styleId, t: 's'|'n' }
   * Style IDs:
   *  0 = normal text
   *  1 = title (bold 14pt teal)
   *  2 = subtitle (italic gray)
   *  3 = header (bold white on teal fill, bordered)
   *  4 = money (#,##0.00)
   *  5 = total money (bold, light teal fill, bordered)
   *  6 = total text (bold, light teal fill, bordered)
   *  7 = percent (0.00"%")
   *  8 = pending amber money (bold amber #,##0.00)
   *  9 = section heading (bold 11pt dark)
   * 10 = bordered text
   * 11 = bordered money
   */
  function buildStylesXML() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
    <numFmt numFmtId="165" formatCode="0.00&quot;%&quot;"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF1F2937"/></font>
    <font><b/><sz val="14"/><name val="Calibri"/><color rgb="FF0F766E"/></font>
    <font><i/><sz val="10"/><name val="Calibri"/><color rgb="FF64748B"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFB45309"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0F766E"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F1"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/>
      <top style="thin"><color rgb="FF0F766E"/></top>
      <bottom style="double"><color rgb="FF0F766E"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf>
    <xf numFmtId="164" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="3" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
    <xf numFmtId="164" fontId="5" fillId="0" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
    <xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="3" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
  }

  function buildSheetXML(sheet) {
    const rows = sheet.rows || [];
    const freezeRow = sheet.freezeRow || 0;
    const widths = [...(sheet.colWidths || [])];

    // Auto-estimate column widths from data rows
    for (const r of rows) {
      for (let c = 0; c < r.length; c++) {
        const cell = r[c];
        const raw = (cell && typeof cell === 'object') ? cell.v : cell;
        const len = raw == null ? 0 : String(raw).length;
        const capped = Math.min(44, Math.max(10, len + 3));
        if (!widths[c] || capped > widths[c]) {
          // Don't let title row stretch column A absurdly wide
          if (r.length === 1 && c === 0 && len > 28) continue;
          widths[c] = capped;
        }
      }
    }

    const colsXml = widths.length
      ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';

    const sheetViewsXml = freezeRow > 0
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freezeRow}" topLeftCell="A${freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

    const rowXmlParts = [];
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const r = rows[rIdx];
      const excelRow = rIdx + 1;
      if (!r || r.length === 0) {
        rowXmlParts.push(`<row r="${excelRow}"/>`);
        continue;
      }
      const isHeader = r.some((cell) => cell && typeof cell === 'object' && cell.s === 3);
      const htAttr = isHeader ? ' ht="22" customHeight="1"' : '';
      const cellParts = [];
      for (let cIdx = 0; cIdx < r.length; cIdx++) {
        const cell = r[cIdx];
        if (cell === null || cell === undefined || cell === '') continue;
        const ref = `${colLetter(cIdx)}${excelRow}`;
        let val = cell;
        let style = 0;
        let forceType = null;
        if (typeof cell === 'object') {
          val = cell.v;
          style = cell.s || 0;
          forceType = cell.t || null;
        }
        if (val === null || val === undefined || val === '') continue;
        const isNum = forceType === 'n' || (forceType !== 's' && typeof val === 'number' && Number.isFinite(val));
        const sAttr = style ? ` s="${style}"` : '';
        if (isNum) {
          cellParts.push(`<c r="${ref}"${sAttr}><v>${val}</v></c>`);
        } else {
          cellParts.push(`<c r="${ref}" t="inlineStr"${sAttr}><is><t xml:space="preserve">${xmlEscape(val)}</t></is></c>`);
        }
      }
      rowXmlParts.push(`<row r="${excelRow}"${htAttr}>${cellParts.join('')}</row>`);
    }

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  ${colsXml}
  <sheetData>${rowXmlParts.join('')}</sheetData>
</worksheet>`;
  }

  function buildWorkbookBlob(sheets) {
    const usedNames = new Set();
    const normalized = sheets.map((s) => ({
      ...s,
      safeName: sanitizeSheetName(s.name, usedNames),
    }));

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${normalized.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n  ')}
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${normalized.map((s, i) => `<sheet name="${xmlEscape(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
</workbook>`;

    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${normalized.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${normalized.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: buildStylesXML() },
    ];

    normalized.forEach((s, i) => {
      files.push({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: buildSheetXML(s),
      });
    });

    return makeZip(files);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function h(text) { return { v: text, s: 3 }; }
  function t(val) { return { v: val == null ? '' : String(val), s: 10, t: 's' }; }
  function m(val) { return { v: U.roundMoney(val), s: 11, t: 'n' }; }
  function pend(val) { return { v: U.roundMoney(val), s: val > 0 ? 8 : 11, t: 'n' }; }
  function pct(val) { return { v: Number(val) || 0, s: 7, t: 'n' }; }
  function totT(val) { return { v: val, s: 6, t: 's' }; }
  function totM(val) { return { v: U.roundMoney(val), s: 5, t: 'n' }; }

  /**
   * Builds and downloads the complete CapitalBook Excel report.
   */
  function exportCapitalBookReport(report, options) {
    const {
      accountsById,
      periodLabel,
      scopeLabel,
      businessName = 'CapitalBook',
      currencySymbol = '₹',
      calcMethod = 'posting_date_balance',
      filename,
    } = options;

    function accInfo(accountId) {
      if (!accountId) return { name: '', holder: '' };
      const a = accountsById[accountId];
      if (!a) return { name: 'Deleted Account', holder: '' };
      return { name: a.name, holder: a.holder || '' };
    }

    const methodText = calcMethod === 'daily_prorata'
      ? 'Daily Pro-Rata within monthly cycle'
      : 'Balance on monthly posting date';

    const generatedAt = new Date().toLocaleString();
    const periodDesc = report.startDate
      ? `${U.formatDateDisplay(report.startDate)} to ${U.formatDateDisplay(report.endDate)}`
      : `Beginning to ${U.formatDateDisplay(report.endDate)}`;

    // Sheet 1: Summary
    const T = report.totals;
    const summaryRows = [
      [{ v: `${businessName} — Lending & Interest Statement`, s: 1 }],
      [{ v: `Scope: ${scopeLabel}   |   Period: ${periodLabel} (${periodDesc})`, s: 2 }],
      [{ v: `Interest Method: ${methodText}   |   Currency: ${currencySymbol}   |   Exported: ${generatedAt}`, s: 2 }],
      [],
      [{ v: 'Period Totals', s: 9 }],
      [h('Metric'), h(`Amount (${currencySymbol})`)],
      [t('Opening Principal'), m(T.openingPrincipal)],
      [t('Capital Given (in period)'), m(T.capitalGiven)],
      [t('Principal Returned (in period)'), m(T.principalReturned)],
      [totT('Closing Active Principal'), totM(T.closingPrincipal)],
      [],
      [t('Opening Pending Interest'), m(T.openingPending)],
      [t('Interest Posted (in period)'), m(T.interestPosted)],
      [t('Interest Collected (in period)'), m(T.interestCollected)],
      [totT('Closing Pending Interest'), totM(T.closingPending)],
      [],
      [{ v: 'Client-wise Summary', s: 9 }],
      [
        h('Client'),
        h('Phone'),
        h('Rate %/mo'),
        h('Opening Principal'),
        h('Capital Given'),
        h('Principal Returned'),
        h('Closing Principal'),
        h('Opening Pending Int.'),
        h('Interest Posted'),
        h('Interest Collected'),
        h('Closing Pending Int.'),
        h('Next Posting Date'),
      ],
    ];

    for (const cs of report.clientSummaries) {
      summaryRows.push([
        t(cs.client.name),
        t(cs.client.phone || ''),
        pct(cs.client.interestRate),
        m(cs.openingPrincipal),
        m(cs.capitalGiven),
        m(cs.principalReturned),
        m(cs.closingPrincipal),
        m(cs.openingPending),
        m(cs.interestPosted),
        m(cs.interestCollected),
        pend(cs.closingPending),
        t(cs.nextPostingDate ? U.formatDateDisplay(cs.nextPostingDate) : '—'),
      ]);
    }
    summaryRows.push([
      totT('TOTAL'),
      totT(''),
      totT(''),
      totM(T.openingPrincipal),
      totM(T.capitalGiven),
      totM(T.principalReturned),
      totM(T.closingPrincipal),
      totM(T.openingPending),
      totM(T.interestPosted),
      totM(T.interestCollected),
      totM(T.closingPending),
      totT(''),
    ]);

    // Sheet 2: Full Chronological Transactions Ledger
    const txRows = [
      [{ v: `Transactions Ledger — ${periodLabel}`, s: 1 }],
      [{ v: `${scopeLabel} | ${periodDesc}`, s: 2 }],
      [],
      [
        h('Date'),
        h('Client'),
        h('Entry Type'),
        h('Capital Given'),
        h('Principal Returned'),
        h('Interest Posted'),
        h('Interest Collected'),
        h('Payment Mode'),
        h('Account (From / To)'),
        h('Whose Bank / Holder'),
        h('Rate %/mo'),
        h('Reference / Notes'),
        h('Running Principal'),
        h('Running Pending Int.'),
      ],
    ];

    const kindLabel = (k) => {
      if (k === 'capital') return 'Capital Given';
      if (k === 'interest_posted') return 'Interest Posted (Monthly)';
      if (k === 'collection') return 'Collection';
      if (k === 'return') return 'Principal Return';
      if (k === 'adjustment') return 'Interest Adjustment';
      return k;
    };

    for (const row of report.periodLedger) {
      const a = accInfo(row.accountId);
      const refNote = [row.reference ? `Ref: ${row.reference}` : '', row.notes || ''].filter(Boolean).join(' | ');
      txRows.push([
        t(row.date),
        t(row.clientName),
        t(kindLabel(row.kind)),
        row.capitalGiven ? m(row.capitalGiven) : t(''),
        row.principalReturned ? m(row.principalReturned) : t(''),
        row.interestPosted ? m(row.interestPosted) : t(''),
        row.interestCollected ? m(row.interestCollected) : t(''),
        t(row.mode ? U.modeLabel(row.mode) : ''),
        t(a.name),
        t(a.holder),
        row.rate ? pct(row.rate) : t(''),
        t(refNote),
        m(row.runningPrincipal),
        pend(row.runningPendingInterest),
      ]);
    }
    txRows.push([
      totT('TOTAL'),
      totT(''),
      totT(`${report.periodLedger.length} entries`),
      totM(T.capitalGiven),
      totM(T.principalReturned),
      totM(T.interestPosted),
      totM(T.interestCollected),
      totT(''), totT(''), totT(''), totT(''), totT(''),
      totM(T.closingPrincipal),
      totM(T.closingPending),
    ]);

    // Sheet 3: Capital Given
    const capRows = [
      [{ v: `Capital Given — ${periodLabel}`, s: 1 }],
      [{ v: `${scopeLabel} | ${periodDesc}`, s: 2 }],
      [],
      [
        h('Date Given'),
        h('Client'),
        h('Capital Amount'),
        h('Rate %/mo'),
        h('Monthly Posting Day'),
        h('Payment Mode'),
        h('From Account'),
        h('Account Holder'),
        h('Notes'),
      ],
    ];
    for (const row of report.periodCapital) {
      const a = accInfo(row.accountId);
      const pd = U.parseISO(row.date);
      capRows.push([
        t(row.date),
        t(row.clientName),
        m(row.capitalGiven),
        pct(row.rate),
        t(pd ? `${U.ordinal(pd.d)} of month` : ''),
        t(U.modeLabel(row.mode)),
        t(a.name),
        t(a.holder),
        t(row.notes || ''),
      ]);
    }
    capRows.push([
      totT('TOTAL'), totT(''), totM(T.capitalGiven),
      totT(''), totT(''), totT(''), totT(''), totT(''), totT(''),
    ]);

    // Sheet 4: Monthly Interest Postings
    const postRows = [
      [{ v: `Monthly Interest Postings — ${periodLabel}`, s: 1 }],
      [{ v: `${scopeLabel} | ${periodDesc} | Method: ${methodText}`, s: 2 }],
      [],
      [
        h('Posting Date'),
        h('Client'),
        h('Capital Given Date'),
        h('Month #'),
        h('Rate %/mo'),
        h('Principal Basis'),
        h('Posted Interest'),
        h('Calculation Basis'),
      ],
    ];
    let postSum = 0;
    for (const p of report.periodPostings) {
      postSum += p.amount;
      postRows.push([
        t(p.date),
        t(p.clientName),
        t(p.trancheDate),
        { v: p.monthNumber, s: 10, t: 'n' },
        pct(p.rate),
        m(p.principalBasis),
        m(p.amount),
        t(p.basisNote || ''),
      ]);
    }
    postRows.push([
      totT('TOTAL'), totT(''), totT(''), totT(''), totT(''), totT(''),
      totM(postSum), totT(''),
    ]);

    // Sheet 5: Collections & Principal Returns
    const collRows = [
      [{ v: `Collections & Returns — ${periodLabel}`, s: 1 }],
      [{ v: `${scopeLabel} | ${periodDesc}`, s: 2 }],
      [],
      [
        h('Date'),
        h('Client'),
        h('Interest Collected'),
        h('Principal Returned'),
        h('Total Received'),
        h('Payment Mode'),
        h('Received In Account'),
        h('Whose Bank / Holder'),
        h('Reference / UTR'),
        h('Notes'),
      ],
    ];
    for (const row of report.periodCollections) {
      const a = accInfo(row.accountId);
      const tot = U.roundMoney(row.interestCollected + row.principalReturned);
      collRows.push([
        t(row.date),
        t(row.clientName),
        m(row.interestCollected),
        m(row.principalReturned),
        m(tot),
        t(U.modeLabel(row.mode)),
        t(a.name),
        t(a.holder),
        t(row.reference || ''),
        t(row.notes || ''),
      ]);
    }
    collRows.push([
      totT('TOTAL'), totT(''),
      totM(T.interestCollected),
      totM(T.principalReturned),
      totM(T.interestCollected + T.principalReturned),
      totT(''), totT(''), totT(''), totT(''), totT(''),
    ]);

    // Sheet 6: Account Summary
    const accRows = [
      [{ v: `Account-wise Cash Flow — ${periodLabel}`, s: 1 }],
      [{ v: `${scopeLabel} | ${periodDesc}`, s: 2 }],
      [],
      [
        h('Account Name'),
        h('Type'),
        h('Whose Bank / Holder'),
        h('Capital Given Out'),
        h('Interest Received'),
        h('Principal Returned'),
        h('Total Received'),
        h('Net Flow (In − Out)'),
      ],
    ];
    let acOut = 0, acInt = 0, acPrin = 0;
    for (const st of report.accountStats) {
      const a = accountsById[st.accountId] || { name: 'Unspecified / Deleted', type: '', holder: '' };
      const totIn = U.roundMoney(st.interestCollectedIn + st.principalReturnedIn);
      const net = U.roundMoney(totIn - st.capitalGivenOut);
      acOut += st.capitalGivenOut;
      acInt += st.interestCollectedIn;
      acPrin += st.principalReturnedIn;
      accRows.push([
        t(a.name),
        t(U.modeLabel(a.type)),
        t(a.holder || ''),
        m(st.capitalGivenOut),
        m(st.interestCollectedIn),
        m(st.principalReturnedIn),
        m(totIn),
        m(net),
      ]);
    }
    accRows.push([
      totT('TOTAL'), totT(''), totT(''),
      totM(acOut),
      totM(acInt),
      totM(acPrin),
      totM(acInt + acPrin),
      totM(acInt + acPrin - acOut),
    ]);

    const blob = buildWorkbookBlob([
      { name: 'Summary', rows: summaryRows, freezeRow: 0 },
      { name: 'Transactions', rows: txRows, freezeRow: 4 },
      { name: 'Capital Given', rows: capRows, freezeRow: 4 },
      { name: 'Interest Postings', rows: postRows, freezeRow: 4 },
      { name: 'Collections & Returns', rows: collRows, freezeRow: 4 },
      { name: 'Account Summary', rows: accRows, freezeRow: 4 },
    ]);

    downloadBlob(blob, filename || `CapitalBook_Report_${U.todayISO()}.xlsx`);
  }

  global.CB_XLSX = {
    buildWorkbookBlob,
    exportCapitalBookReport,
    downloadBlob,
  };
})(window);
