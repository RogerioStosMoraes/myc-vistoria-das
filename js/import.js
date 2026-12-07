/* Leitura de um relatório .xlsx gerado por este app (ou parecido) e reconstrução da vistoria. */
(function () {
  function colN(s) { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
  function str(v) {
    if (v == null) return '';
    if (typeof v === 'object') {
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      if (v.richText) return v.richText.map(t => t.text).join('');
      if (v.text != null) return String(v.text);
      if (v.result != null) return String(v.result);
      return '';
    }
    return String(v);
  }
  const cellS = (ws, a) => str(ws.getCell(a).value).trim();
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const isRed = s => /☒|✔|✓|☑|\bx\b/i.test(s);

  function sheet(wb, re) { return wb.worksheets.find(w => re.test(w.name)); }
  function imagesOf(wb, ws) {
    return ws.getImages().map(im => {
      const m = wb.getImage(+im.imageId); const tl = im.range.tl;
      return { row: tl.nativeRow != null ? tl.nativeRow : Math.floor(tl.row), col: tl.nativeCol != null ? tl.nativeCol : Math.floor(tl.col), buf: m.buffer, ext: m.extension };
    });
  }

  async function parse(arrayBuffer) {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(arrayBuffer);
    const P = { dados: { local: '', siteId: '', documento: 'PPRF', revisao: 0, data: '', tipoLocal: 'Hospital', kva: 20 }, sala: {}, das: {}, dasExtra: [], photos: [], plans: [] };
    const media = { photos: [], plans: [] }; // {buf, desc|name}
    const report = { sala: false, fotos: 0, das: 0, plantas: 0 };

    // ---- aba 1: CheckList ----
    const s1 = sheet(wb, /check\s*list$/i) || wb.worksheets[0];
    if (s1) {
      report.sala = true;
      const D = P.dados;
      D.documento = cellS(s1, 'I1') || D.documento; D.siteId = cellS(s1, 'I2'); const rv = cellS(s1, 'I3'); D.revisao = rv === '' ? 0 : (isNaN(+rv) ? rv : +rv);
      D.data = cellS(s1, 'I4').slice(0, 10);
      D.local = cellS(s1, 'H5').replace(/^Local:\s*/i, '');
      const e35 = cellS(s1, 'E35'); const mt = /^(.*?)\s+fornece ponto/i.exec(e35); if (mt && mt[1]) D.tipoLocal = mt[1];
      const mk = /Carga\s*\((\d+)/i.exec(cellS(s1, 'A35')); if (mk) D.kva = +mk[1];
      (window.SALA_SCHEMA || []).forEach(sec => sec.fields.forEach(f => {
        if (f.t === 'tx' || f.t === 'ta') { const v = cellS(s1, f.c); if (v) P.sala[f.k] = v; }
        else if (f.t === 'cb') { P.sala[f.k] = isRed(cellS(s1, f.c)); }
        else if (f.t === 'yn') { const a = cellS(s1, f.c[0]), b = cellS(s1, f.c[1]); if (/☒/.test(a)) P.sala[f.k] = 'sim'; else if (/☒/.test(b)) P.sala[f.k] = 'nao'; }
        else if (f.t === 'ynt') { const v = norm(cellS(s1, f.c)); if (v === 'sim') P.sala[f.k] = 'sim'; else if (/^n[aã]o$/.test(v)) P.sala[f.k] = 'nao'; }
      }));
    }

    // ---- aba 2: fotos ----
    const s2 = sheet(wb, /fotogr/i);
    if (s2) {
      const slots = [];
      imagesOf(wb, s2).forEach(im => {
        const pg = Math.floor(im.row / 48), rel = im.row - pg * 48 - 7; if (rel < 0) return; // logos do cabeçalho
        const k = Math.min(2, Math.round(rel / 14)), s = im.col >= 7 ? 1 : 0, idx = pg * 6 + k * 2 + s;
        const rCap = pg * 48 + 1 + 7 + k * 14 + 12, c0 = s === 0 ? 1 : 8;
        const cap = str(s2.getCell(rCap, c0).value).trim().replace(/^\d+\s*[-–]\s*/, '');
        slots.push({ idx, buf: im.buf, desc: cap });
      });
      slots.sort((a, b) => a.idx - b.idx).forEach(x => media.photos.push({ buf: x.buf, desc: x.desc }));
      report.fotos = media.photos.length;
    }

    // ---- aba 3: checklist DAS ----
    const s3 = sheet(wb, /das/i);
    if (s3) {
      const G = window.DAS_GROUPS; let cur = null, gid = null;
      const stOf = r => { const a = str(s3.getCell(r, 6).value), b = str(s3.getCell(r, 7).value), c = str(s3.getCell(r, 8).value); return /☒/.test(a) ? 'sim' : /☒/.test(b) ? 'nao' : /☒/.test(c) ? 'na' : ''; };
      for (let r = 1; r <= s3.rowCount; r++) {
        const A = str(s3.getCell(r, 1).value).trim(); if (!A) continue;
        const fill = s3.getCell(r, 1).fill, bar = fill && fill.fgColor && fill.fgColor.argb === 'FFA6A6A6';
        if (bar) {
          if (/^CHECK LIST/i.test(A)) continue;
          const g = G.find(x => x.t.toUpperCase() === A.toUpperCase());
          if (g) { gid = g.id; cur = P.das[gid] = { items: {}, custom: [], comment: '' }; cur._g = g; }
          else { gid = 'x' + (P.dasExtra.length + 1) + Math.random().toString(36).slice(2, 6); P.dasExtra.push({ id: gid, title: A.charAt(0) + A.slice(1).toLowerCase() }); cur = P.das[gid] = { items: {}, custom: [], comment: '' }; }
          continue;
        }
        if (!cur || A === 'Item') continue;
        if (/^Observa[cç][oõ]es:?$/i.test(A)) { cur.comment = str(s3.getCell(r, 3).value).trim(); continue; }
        const st = stOf(r), obs = str(s3.getCell(r, 9).value).trim();
        const i = cur._g ? cur._g.items.findIndex(t => norm(t) === norm(A)) : -1;
        if (i >= 0) { if (st || obs) cur.items[i] = { st, obs }; } else cur.custom.push({ t: A, st, obs });
        report.das++;
      }
      Object.values(P.das).forEach(g => { delete g._g; });
    }

    // ---- aba 4: plantas ----
    const s4 = sheet(wb, /plantas?$/i);
    if (s4) {
      const imgs = imagesOf(wb, s4);
      for (let r = 1; r <= s4.rowCount; r++) {
        const A = str(s4.getCell(r, 1).value).trim(); const m = /^PLANTA\s+\d+\s*[–-]\s*(.*)$/i.exec(A); if (!m) continue;
        const im = imgs.find(x => x.row >= r && x.row <= r + 3); if (!im) continue;
        const nm = m[1].trim(); media.plans.push({ buf: im.buf, name: nm ? nm.charAt(0).toUpperCase() + nm.slice(1).toLowerCase() : 'Planta' });
      }
      report.plantas = media.plans.length;
    }
    return { P, media, report };
  }
  window.XLI = { parse };
})();
