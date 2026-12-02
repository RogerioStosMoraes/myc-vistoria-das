/* Geração do relatório .xlsx (ExcelJS) reproduzindo o template Vertis:
   aba 1 CheckList (sala de equipamentos) · aba 2 Relatório Fotográfico · aba 3 Checklist DAS · aba 4 Plantas */
(function () {
  const BLACK = { argb: 'FF000000' };
  const thin = { style: 'thin', color: BLACK };
  const COLW = [9.140625, 9.140625, 9.140625, 9.140625, 16.109375, 9.140625, 9.140625, 9.140625, 9.140625, 36]; // A..J como no template
  const PX = 9525; // EMU por pixel

  function colL(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = ((n - 1) / 26) | 0; } return s; }
  function colN(s) { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
  function addr(a) { const m = /^([A-Z]+)(\d+)$/.exec(a); return { c: colN(m[1]), r: +m[2] }; }
  function rng(r1, c1, r2, c2) { return `${colL(c1)}${r1}:${colL(c2)}${r2}`; }
  function merge(ws, range) { if (ws.mergeCellsWithoutStyle) ws.mergeCellsWithoutStyle(range); else ws.mergeCells(range); }

  function applySt(cell, st) {
    cell.font = { name: st.n, size: st.sz, bold: !!st.b, italic: !!st.i, color: BLACK };
    if (st.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + st.fill } };
    const b = {};
    if (st.bd.includes('l')) b.left = thin; if (st.bd.includes('r')) b.right = thin;
    if (st.bd.includes('t')) b.top = thin; if (st.bd.includes('b')) b.bottom = thin;
    cell.border = b;
    const al = {}; if (st.h) al.horizontal = st.h; al.vertical = st.v || 'middle'; if (st.w) al.wrapText = true;
    cell.alignment = al;
  }
  function dateVal(iso) { if (!iso) return null; const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
  function b64(durl) { return durl.split(',')[1]; }

  // ----- bloco de cabeçalho (logos + Documento/Site ID/Revisão/Data/Local) -----
  // top: 1ª linha do bloco (1-based). Usa a grade de colunas `ncols` (10 ou 13).
  function addLogos(wb, ws, top, ids, opts) {
    ws.addImage(ids.vertis, { tl: { nativeCol: 0, nativeColOff: 47625, nativeRow: top - 1, nativeRowOff: opts && opts.vOff != null ? opts.vOff : 133350 }, ext: { width: 130.5, height: 73.3 }, editAs: 'oneCell' });
    const mx = opts && opts.mycCol != null ? opts.mycCol : 3;
    ws.addImage(ids.myc, { tl: { nativeCol: mx, nativeColOff: 38100, nativeRow: top - 1, nativeRowOff: 95250 }, ext: { width: 152, height: 61.7 }, editAs: 'oneCell' });
    const r = top + 4; // linha 5 do bloco: contato
    const cc = mx + 1; // col (1-based) onde começa o texto
    const last = cc + 3;
    merge(ws, rng(r, cc, r, last));
    const cell = ws.getCell(r, cc);
    cell.value = { text: 'www.myc.tec.br', hyperlink: 'https://www.myc.tec.br' };
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF1F3F8F' }, underline: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }
  function headerValues(ws, rows, cols, D) {
    // rows: [rDoc, rSite, rRev, rData, rLocal]; cols: {lab, val1, val2}
    const set = (r, v, fmt) => { const c = ws.getCell(r, cols.val1); c.value = v; if (fmt) c.numFmt = fmt; };
    set(rows[0], D.documento || 'PPRF'); set(rows[1], D.siteId || ''); set(rows[2], D.revisao != null && D.revisao !== '' ? D.revisao : 0);
    set(rows[3], dateVal(D.data), 'dd/mm/yyyy');
    const lr = rows[4]; const lc = ws.getCell(lr, cols.localFrom);
    merge(ws, rng(lr, cols.localFrom, lr, cols.val2));
    lc.value = 'Local: ' + (D.local || '');
    lc.font = { name: 'Calibri', size: 10, bold: true, color: BLACK };
    lc.alignment = { horizontal: 'right', vertical: 'middle', shrinkToFit: true };
  }

  // =============== ABA 1: CheckList (template) ===============
  function buildSala(wb, P, ids) {
    const D = P.dados, V = P.sala || {};
    const ws = wb.addWorksheet('CheckList', { views: [{ showGridLines: false }], properties: { defaultRowHeight: 14.4 } });
    COLW.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const T = window.TPL;
    T.merges.forEach(m => merge(ws, m));
    for (const [a, v] of Object.entries(T.cells)) {
      const { c, r } = addr(a), cell = ws.getCell(r, c);
      applySt(cell, T.styles[v[0]]);
      if (v.length > 1 && typeof v[1] === 'string' && !v[1].startsWith('=') && !/^\d{4}-/.test(v[1])) cell.value = v[1];
    }
    Object.entries(T.rows).forEach(([r, h]) => { ws.getRow(+r).height = h; });
    // cabeçalhos (página 1: linhas 1-5, página 2: 46-50)
    [[0, 'a'], [45, 'b']].forEach(([off]) => {
      const rows = [1, 2, 3, 4, 5].map(x => x + off);
      headerValues(ws, rows, { val1: 9, val2: 10, localFrom: 8 }, D);
      addLogos(wb, ws, 1 + off, ids, { vOff: off ? 142875 : 133350 });
    });
    // textos do template que dependem do tipo de local / kVA
    const tl = (D.tipoLocal || 'Shopping').trim() || 'Shopping';
    const fix = (a, text) => { const { c, r } = addr(a); ws.getCell(r, c).value = text; };
    fix('E35', `${tl} fornece ponto até a sala?`); fix('A36', `${tl} fornece relógio de medição?`);
    fix('A35', `Carga (${D.kva || 20} kVA)?`);
    if (tl.toLowerCase() !== 'shopping') fix('F25', 'Existe acesso técnico no local?');
    // campos
    const CHK = '☒', UN = '☐';
    window.SALA_SCHEMA.forEach(sec => sec.fields.forEach(f => {
      const v = V[f.k];
      if (f.t === 'tx' || f.t === 'ta') { const { c, r } = addr(f.c); ws.getCell(r, c).value = v ? String(v) : null; }
      else if (f.t === 'cb') { const { c, r } = addr(f.c), cell = ws.getCell(r, c); cell.value = v ? CHK : UN; cell.alignment = { horizontal: 'center', vertical: 'middle' }; cell.font = { name: 'Segoe UI Symbol', size: 12, color: BLACK }; }
      else if (f.t === 'yn') {
        f.c.forEach((a, i) => { const { c, r } = addr(a), cell = ws.getCell(r, c); const on = (i === 0 && v === 'sim') || (i === 1 && v === 'nao');
          cell.value = (on ? CHK : UN) + (i === 0 ? ' SIM' : ' NÃO'); cell.alignment = { horizontal: 'center', vertical: 'middle' }; cell.font = { name: 'Aptos Narrow', size: 11, color: BLACK }; });
      } else if (f.t === 'ynt') { const { c, r } = addr(f.c); ws.getCell(r, c).value = v === 'sim' ? 'Sim' : v === 'nao' ? 'Não' : null; }
    }));
    ws.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .7, right: .7, top: .75, bottom: .75, header: .3, footer: .3 }, printArea: 'A1:J95', horizontalCentered: true };
    ws.getRow(45).addPageBreak();
    return ws;
  }

  // =============== ABA 2: Relatório Fotográfico ===============
  function frame(ws, r1, c1, r2, c2) { // moldura externa fina
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c), b = Object.assign({}, cell.border || {});
      if (r === r1) b.top = thin; if (r === r2) b.bottom = thin; if (c === c1) b.left = thin; if (c === c2) b.right = thin;
      cell.border = b;
    }
  }
  function photoHeader(wb, ws, top, ids, D) {
    for (let r = top; r < top + 5; r++) ws.getRow(r).height = 14.4;
    frame(ws, top, 1, top + 4, 13);
    const lab = (r, t) => { const c = ws.getCell(r, 11); c.value = t; c.font = { name: 'Calibri', size: 11, bold: true, color: BLACK }; c.alignment = { horizontal: 'right' }; };
    ['Documento:', 'Site ID:', 'Revisão:', 'Data:'].forEach((t, i) => { lab(top + i, t); merge(ws, rng(top + i, 12, top + i, 13)); const c = ws.getCell(top + i, 12); c.font = { name: 'Calibri', size: 11, bold: true, color: BLACK }; c.alignment = { horizontal: 'center' }; });
    headerValues(ws, [0, 1, 2, 3, 4].map(i => top + i), { val1: 12, val2: 13, localFrom: 9 }, D);
    addLogos(wb, ws, top, ids, { mycCol: 3 });
    // título
    const tr = top + 5; ws.getRow(tr).height = 15.75; merge(ws, rng(tr, 1, tr, 13));
    for (let c = 1; c <= 13; c++) { const cell = ws.getCell(tr, c); cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA6A6A6' } }; cell.border = { top: thin, bottom: thin, left: c === 1 ? thin : undefined, right: c === 13 ? thin : undefined }; }
    const t = ws.getCell(tr, 1); t.value = 'RELATÓRIO FOTOGRÁFICO'; t.font = { name: 'Calibri', size: 12, bold: true, color: BLACK }; t.alignment = { horizontal: 'left', vertical: 'middle' };
  }
  function box(ws, r1, c1, r2, c2) { merge(ws, rng(r1, c1, r2, c2)); frame(ws, r1, c1, r2, c2); }
  function colWpx(w) { return Math.trunc(w * 7); }

  function buildFotos(wb, P, ids, media) {
    const D = P.dados;
    const ws = wb.addWorksheet('Relatório Fotografico', { views: [{ showGridLines: false }], properties: { defaultRowHeight: 15 } });
    for (let c = 1; c <= 13; c++) ws.getColumn(c).width = 6.6640625;
    ws.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .7, right: .7, top: .75, bottom: .75, header: .3, footer: .3 }, horizontalCentered: true };
    const items = media.photos;
    const perPage = 6; const nPages = Math.max(1, Math.ceil(items.length / perPage));
    const cwEmu = colWpx(6.6640625) * PX;
    let lastRow = 0;
    for (let pg = 0; pg < nPages; pg++) {
      const top = pg * 48 + 1;
      photoHeader(wb, ws, top, ids, D);
      for (let k = 0; k < 3; k++) {
        const rImg = top + 7 + k * 14, rCap = rImg + 12;
        for (let s = 0; s < 2; s++) {
          const idx = pg * perPage + k * 2 + s, c0 = s === 0 ? 1 : 8;
          box(ws, rImg, c0, rImg + 11, c0 + 5); box(ws, rCap, c0, rCap, c0 + 5);
          const it = items[idx];
          const capRow = ws.getRow(rCap); capRow.height = capRow.height && capRow.height > 15 ? capRow.height : 15;
          if (it) {
            const txt = `${String(idx + 1).padStart(2, '0')} - ${it.desc || ''}`.trim();
            const cc = ws.getCell(rCap, c0); cc.value = txt; cc.font = { name: 'Calibri', size: 8, bold: true }; cc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            const lines = Math.ceil(txt.length / 62); const h = lines <= 1 ? 15 : lines === 2 ? 26.25 : 38.25;
            if (h > capRow.height) capRow.height = h;
            const id = wb.addImage({ buffer: it.buf, extension: 'jpeg' });
            ws.addImage(id, { tl: { nativeCol: c0 - 1, nativeColOff: 3 * PX, nativeRow: rImg - 1, nativeRowOff: 3 * PX }, br: { nativeCol: c0 + 4, nativeColOff: cwEmu - 3 * PX, nativeRow: rImg + 10, nativeRowOff: 17 * PX }, editAs: 'twoCell' });
          }
        }
        lastRow = rCap;
      }
      if (pg < nPages - 1) ws.getRow(top + 47).addPageBreak();
    }
    ws.pageSetup.printArea = `A1:M${nPages * 48}`;
    return ws;
  }

  // =============== ABA 3: Checklist DAS ===============
  function textLines(t, charsPerLine) { if (!t) return 1; return String(t).split('\n').reduce((a, p) => a + Math.max(1, Math.ceil(p.length / charsPerLine)), 0); }
  function sectionBar(ws, r, text) {
    merge(ws, rng(r, 1, r, 10)); ws.getRow(r).height = 18;
    for (let c = 1; c <= 10; c++) { const cell = ws.getCell(r, c); cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA6A6A6' } }; cell.border = { top: thin, bottom: thin, left: c === 1 ? thin : undefined, right: c === 10 ? thin : undefined }; }
    const cell = ws.getCell(r, 1); cell.value = text; cell.font = { name: 'Aptos Narrow', size: 14, bold: true, color: BLACK }; cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }
  function cellBox(ws, r, c1, c2, o) {
    if (c2 > c1) merge(ws, rng(r, c1, r, c2));
    for (let c = c1; c <= c2; c++) { const cell = ws.getCell(r, c); cell.border = { top: thin, bottom: thin, left: thin, right: thin };
      if (o.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + o.fill } }; }
    const cell = ws.getCell(r, c1); cell.value = o.v == null ? null : o.v;
    cell.font = { name: o.font || 'Aptos Narrow', size: o.sz || 11, bold: !!o.b, color: BLACK };
    cell.alignment = { horizontal: o.h || 'left', vertical: o.va || 'middle', wrapText: o.wrap !== false };
  }
  function dasList(P) { // lista efetiva de grupos (padrão + itens personalizados)
    const D = P.das || {};
    return window.DAS_GROUPS.map(g => {
      const gd = D[g.id] || { items: {}, custom: [] };
      const items = g.items.map((t, i) => ({ t, st: (gd.items[i] || {}).st || '', obs: (gd.items[i] || {}).obs || '' }));
      (gd.custom || []).forEach(c => items.push({ t: c.t, st: c.st || '', obs: c.obs || '' }));
      return { title: g.t, items, comment: gd.comment || '' };
    }).concat((P.dasExtra || []).map(x => { const gd = D[x.id] || { custom: [] }; return { title: x.title, items: (gd.custom || []).map(c => ({ t: c.t, st: c.st || '', obs: c.obs || '' })), comment: gd.comment || '' }; }));
  }
  function buildDas(wb, P, ids) {
    const D = P.dados, CHK = '☒', UN = '☐';
    const ws = wb.addWorksheet('Checklist DAS', { views: [{ showGridLines: false }], properties: { defaultRowHeight: 14.4 } });
    COLW.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .7, right: .7, top: .75, bottom: .75, header: .3, footer: .3 }, horizontalCentered: true };
    const CAP = 930; // pt úteis por página
    let r = 1, used = 0;
    const header = () => {
      for (let i = 0; i < 5; i++) ws.getRow(r + i).height = 14.4;
      frame(ws, r, 1, r + 4, 10);
      ['Documento:', 'Site ID:', 'Revisão:', 'Data:'].forEach((t, i) => {
        const c = ws.getCell(r + i, 8); c.value = t; c.font = { name: 'Calibri', size: 11, bold: true, color: BLACK }; c.alignment = { horizontal: 'right' };
        merge(ws, rng(r + i, 9, r + i, 10)); const v = ws.getCell(r + i, 9); v.font = { name: 'Calibri', size: 11, bold: true, color: BLACK }; v.alignment = { horizontal: 'center' };
      });
      headerValues(ws, [0, 1, 2, 3, 4].map(i => r + i), { val1: 9, val2: 10, localFrom: 8 }, D);
      addLogos(wb, ws, r, ids, { mycCol: 3 });
      r += 5; used = 72;
      sectionBar(ws, r, 'CHECK LIST – IMPLANTAÇÃO DE SISTEMA DAS'); ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle' }; r++; used += 18;
      ws.getRow(r).height = 11.25; r++; used += 11.25;
    };
    header();
    dasList(P).forEach(g => {
      const rowsH = g.items.map(it => Math.max(18, 15 * Math.max(textLines(it.t, 52), textLines(it.obs, 48)) + 3));
      const cmtH = g.comment ? Math.max(30, 15 * textLines(g.comment, 90) + 6) : 30;
      const blockH = 18 + 16 + rowsH.reduce((a, b) => a + b, 0) + cmtH + 14;
      if (used + blockH > CAP && used > 100) { ws.getRow(r - 1).addPageBreak(); header(); }
      sectionBar(ws, r, g.title.toUpperCase()); r++; used += 18;
      // cabeçalho de colunas
      ws.getRow(r).height = 16;
      cellBox(ws, r, 1, 5, { v: 'Item', b: true, fill: 'D9D9D9', h: 'center', sz: 10 });
      cellBox(ws, r, 6, 6, { v: 'SIM', b: true, fill: 'D9D9D9', h: 'center', sz: 10 }); cellBox(ws, r, 7, 7, { v: 'NÃO', b: true, fill: 'D9D9D9', h: 'center', sz: 10 }); cellBox(ws, r, 8, 8, { v: 'N/A', b: true, fill: 'D9D9D9', h: 'center', sz: 10 });
      cellBox(ws, r, 9, 10, { v: 'Observação', b: true, fill: 'D9D9D9', h: 'center', sz: 10 }); r++; used += 16;
      g.items.forEach((it, i) => {
        ws.getRow(r).height = rowsH[i]; used += rowsH[i];
        cellBox(ws, r, 1, 5, { v: it.t, b: true, fill: 'D9D9D9', sz: 10 });
        [['sim', 'SIM'], ['nao', 'NÃO'], ['na', 'N/A']].forEach(([k, lbl], j) => cellBox(ws, r, 6 + j, 6 + j, { v: (it.st === k ? CHK : UN), h: 'center', font: 'Segoe UI Symbol', sz: 13, wrap: false }));
        cellBox(ws, r, 9, 10, { v: it.obs || null, sz: 10 }); r++;
      });
      ws.getRow(r).height = cmtH; used += cmtH;
      cellBox(ws, r, 1, 2, { v: 'Observações:', b: true, fill: 'D9D9D9', sz: 10, h: 'center' });
      cellBox(ws, r, 3, 10, { v: g.comment || null, sz: 10, va: 'top' }); r++;
      ws.getRow(r).height = 14; r++; used += 14;
    });
    ws.pageSetup.printArea = `A1:J${r}`;
    return ws;
  }

  // =============== ABA 4: Plantas ===============
  function buildPlantas(wb, P, ids, media) {
    const D = P.dados;
    const ws = wb.addWorksheet('Plantas', { views: [{ showGridLines: false }], properties: { defaultRowHeight: 15 } });
    const CW = 12.0; for (let c = 1; c <= 13; c++) ws.getColumn(c).width = CW;
    ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .5, right: .5, top: .5, bottom: .5, header: .3, footer: .3 }, horizontalCentered: true };
    const colPx = Math.trunc(CW * 7), totalW = colPx * 13, ROWPX = 20, MAXH = 520;
    let r = 1;
    const cwEmu = colPx * PX;
    media.plans.forEach((pl, idx) => {
      // cabeçalho (5 linhas) + título da planta
      for (let i = 0; i < 5; i++) ws.getRow(r + i).height = 14.4;
      frame(ws, r, 1, r + 4, 13);
      ['Documento:', 'Site ID:', 'Revisão:', 'Data:'].forEach((t, i) => {
        const c = ws.getCell(r + i, 11); c.value = t; c.font = { name: 'Calibri', size: 11, bold: true, color: BLACK }; c.alignment = { horizontal: 'right' };
        merge(ws, rng(r + i, 12, r + i, 13)); const v = ws.getCell(r + i, 12); v.font = { name: 'Calibri', size: 11, bold: true, color: BLACK }; v.alignment = { horizontal: 'center' };
      });
      headerValues(ws, [0, 1, 2, 3, 4].map(i => r + i), { val1: 12, val2: 13, localFrom: 9 }, D);
      addLogos(wb, ws, r, ids, { mycCol: 3 });
      r += 5;
      merge(ws, rng(r, 1, r, 13)); ws.getRow(r).height = 18;
      for (let c = 1; c <= 13; c++) { const cell = ws.getCell(r, c); cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA6A6A6' } }; cell.border = { top: thin, bottom: thin, left: c === 1 ? thin : undefined, right: c === 13 ? thin : undefined }; }
      const t = ws.getCell(r, 1); t.value = `PLANTA ${idx + 1} – ${pl.name || ''}`.toUpperCase(); t.font = { name: 'Calibri', size: 12, bold: true, color: BLACK }; t.alignment = { vertical: 'middle' };
      r += 2;
      // imagem
      const k = Math.min(totalW / pl.w, MAXH / pl.h), w = pl.w * k, h = pl.h * k, nRows = Math.ceil(h / ROWPX) + 1;
      const rImg = r; for (let i = 0; i < nRows; i++) ws.getRow(r + i).height = ROWPX * 0.75;
      box(ws, r, 1, r + nRows - 1, 13);
      const id = wb.addImage({ buffer: pl.buf, extension: 'jpeg' });
      ws.addImage(id, { tl: { nativeCol: 0, nativeColOff: Math.max(0, Math.round((totalW - w) / 2)) * PX, nativeRow: rImg - 1, nativeRowOff: 3 * PX }, ext: { width: w, height: h }, editAs: 'oneCell' });
      r += nRows;
      // legenda das fotos pinadas
      if (pl.legend && pl.legend.length) {
        ws.getRow(r).height = 16; cellBox(ws, r, 1, 13, { v: 'Fotos indicadas na planta', b: true, fill: 'D9D9D9', sz: 10 }); r++;
        pl.legend.forEach(l => { ws.getRow(r).height = Math.max(16, 14 * textLines(l.text, 150) + 2); cellBox(ws, r, 1, 13, { v: l.text, sz: 10 }); r++; });
      }
      if (idx < media.plans.length - 1) { ws.getRow(r).addPageBreak(); r += 1; }
    });
    ws.pageSetup.printArea = `A1:M${r}`;
    return ws;
  }

  // =============== API ===============
  async function buildXlsx(P, media, opt) {
    opt = opt || {};
    const wb = new ExcelJS.Workbook(); wb.creator = 'MyC Solutions'; wb.created = new Date();
    const ids = { vertis: wb.addImage({ base64: b64(window.ASSETS.vertis), extension: 'png' }), myc: wb.addImage({ base64: b64(window.ASSETS.myc), extension: 'png' }) };
    if (opt.sala !== false) buildSala(wb, P, ids);
    if (opt.fotos !== false) buildFotos(wb, P, ids, media);
    if (opt.das !== false) buildDas(wb, P, ids);
    if (opt.plantas !== false && media.plans.length) buildPlantas(wb, P, ids, media);
    const buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  window.XL = { buildXlsx, dasList };
})();
