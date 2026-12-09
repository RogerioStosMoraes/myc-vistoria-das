/* MyC Vistoria DAS – interface principal */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const esc = U.esc;
  const VIEW = $('#view'), TOP = $('#top'), TABS = $('#tabs'), LAYER = $('#layer');
  let P = null, tab = 'dados', saveT = null, installEv = null;
  const openGroups = new Set();
  const imgCache = new Map(); // photoId -> HTMLImageElement (miniatura 640px)
  const urlCache = new Map();

  // ---------------- utilidades de UI ----------------
  function toast(msg, ms) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms || 2600); }
  function modal(html, mount) {
    return new Promise(res => {
      const m = document.createElement('div'); m.className = 'mask'; m.innerHTML = `<div class="sheet">${html}</div>`; LAYER.appendChild(m);
      const close = v => { m.remove(); res(v); };
      m.addEventListener('pointerdown', e => { if (e.target === m) close(undefined); });
      if (mount) mount(m.firstElementChild, close);
    });
  }
  function askText(initial, title, opts) {
    opts = opts || {};
    return modal(`<h3>${esc(title || 'Texto')}</h3><textarea id="mt" rows="${opts.rows || 3}" placeholder="${esc(opts.ph || '')}">${esc(initial || '')}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn sec grow" id="mc">Cancelar</button><button class="btn grow" id="mo">OK</button></div>`, (el, close) => {
      const ta = $('#mt', el); setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 60);
      $('#mc', el).onclick = () => close(null); $('#mo', el).onclick = () => close(ta.value.trim());
    });
  }
  function confirmDlg(msg, okLabel) {
    return modal(`<h3>${esc(msg)}</h3><div class="row"><button class="btn sec grow" id="mc">Cancelar</button><button class="btn red grow" id="mo">${esc(okLabel || 'Confirmar')}</button></div>`, (el, close) => {
      $('#mc', el).onclick = () => close(false); $('#mo', el).onclick = () => close(true); });
  }
  function pickFile(accept, multiple, capture) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; if (capture) i.setAttribute('capture', 'environment');
      i.style.display = 'none'; document.body.appendChild(i);
      i.onchange = () => { const f = [...i.files]; i.remove(); res(f); };
      i.addEventListener('cancel', () => { i.remove(); res([]); });
      i.click();
    });
  }
  function save() { P.updatedAt = Date.now(); clearTimeout(saveT); saveT = setTimeout(() => DB.putProject(P).then(() => { if (window.AB) AB.schedule(P); cloudSchedule(); }).catch(e => toast('Erro ao salvar: ' + e)), 350); }
  async function saveNow() { clearTimeout(saveT); P.updatedAt = Date.now(); await DB.putProject(P); if (window.AB) AB.schedule(P); cloudSchedule(); }
  async function blobUrl(key) { if (urlCache.has(key)) return urlCache.get(key); const b = await DB.getBlob(key); if (!b) return ''; const u = URL.createObjectURL(b); urlCache.set(key, u); return u; }
  function dropUrl(key) { const u = urlCache.get(key); if (u) { URL.revokeObjectURL(u); urlCache.delete(key); } }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  // ---------------- HOME ----------------
  function setTop(title, sub, back, extra) {
    TOP.innerHTML = `${back ? '<button id="bk">←</button>' : ''}<h1>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h1>${extra || ''}`;
    if (back) $('#bk').onclick = back;
  }
  async function home() {
    P = null; showBar(); TABS.hidden = true; setTop('MyC Vistoria DAS', 'MyC Solutions · www.myc.tec.br');
    const list = (await DB.listProjects()).sort((a, b) => b.updatedAt - a.updatedAt);
    VIEW.innerHTML = `<button class="btn block" id="new">＋ Nova vistoria</button>
      <div style="height:12px"></div>
      ${list.length ? list.map(p => `<div class="card proj" data-id="${p.id}"><div class="meta"><b>${esc(p.dados.local || 'Sem nome')}</b>
        <span class="muted">${p.dados.siteId ? 'Site ' + esc(p.dados.siteId) + ' · ' : ''}${U.fmtDate(p.dados.data)} · ${p.photos.length} fotos · ${p.plans.length} plantas</span></div>
        <button class="btn sm sec" data-act="dup">Duplicar</button><button class="btn sm red" data-act="del">Excluir</button></div>`).join('')
        : '<div class="empty">Nenhuma vistoria ainda.<br>Toque em “Nova vistoria” para começar.</div>'}
      <div class="row" style="margin-top:6px"><button class="btn sec sm grow" id="imp">Importar backup (.myc)</button><button class="btn sec sm grow" id="impx">Importar Excel (.xlsx)</button>${installEv ? '<button class="btn sec sm grow" id="inst">Instalar app</button>' : ''}</div>
      ${U.native() ? abBox() : ''}${cloudBox()}
      <p class="muted" style="text-align:center;margin-top:16px">Os dados ficam salvos neste aparelho (funciona offline). Use “Backup” na aba Exportar para guardar uma cópia.</p>`;
    $('#new').onclick = async () => { P = newProject(); await saveNow(); openProject(P.id, 'dados'); };
    $$('.proj').forEach(c => {
      c.querySelector('.meta').onclick = () => openProject(c.dataset.id);
      c.querySelector('[data-act=dup]').onclick = async e => { e.stopPropagation(); await duplicateProject(c.dataset.id); home(); };
      c.querySelector('[data-act=del]').onclick = async e => { e.stopPropagation(); if (await confirmDlg('Excluir esta vistoria e suas fotos?', 'Excluir')) { await deleteProject(c.dataset.id); home(); } };
    });
    $('#imp').onclick = importBackup;
    $('#impx').onclick = importXlsx;
    cloudBind(list);
    if ($('#abnow')) { $('#abnow').onclick = async () => { toast('Fazendo backup…', 4000); await AB.all(list); toast(AB.info().err ? 'Erro: ' + AB.info().err : 'Backup concluído', 4000); home(); }; $('#abres').onclick = restoreAuto; }
    if ($('#inst')) $('#inst').onclick = async () => { installEv.prompt(); await installEv.userChoice; installEv = null; home(); };
  }
  function newProject() {
    return { id: U.uid(), createdAt: Date.now(), updatedAt: Date.now(), dados: { local: '', siteId: '', documento: 'PPRF', revisao: 0, data: today(), tipoLocal: 'Hospital', kva: 20 },
      sala: {}, das: {}, dasExtra: [], photos: [], plans: [] };
  }
  async function deleteProject(id) {
    const p = await DB.getProject(id); if (!p) return;
    for (const ph of p.photos) for (const k of ['p:', 'f:', 't:']) await DB.delBlob(k + ph.id);
    for (const pl of p.plans) for (const k of ['pl:', 'plt:']) await DB.delBlob(k + pl.id);
    await DB.delProject(id);
  }
  async function duplicateProject(id) {
    const p = await DB.getProject(id); const np = JSON.parse(JSON.stringify(p)); np.id = U.uid(); np.dados.local = (np.dados.local || 'Vistoria') + ' (cópia)'; np.createdAt = np.updatedAt = Date.now(); delete np.sync;
    const pm = {}; for (const ph of np.photos) { const o = ph.id; ph.id = U.uid(); pm[o] = ph.id; for (const k of ['p:', 'f:', 't:']) { const b = await DB.getBlob(k + o); if (b) await DB.putBlob(k + ph.id, b); } }
    for (const pl of np.plans) { const o = pl.id; pl.id = U.uid(); for (const k of ['pl:', 'plt:']) { const b = await DB.getBlob(k + o); if (b) await DB.putBlob(k + pl.id, b); }
      pl.objs.forEach(ob => { if (ob.pid) ob.pid = pm[ob.pid] || ob.pid; }); }
    np.photos.forEach(ph => { if (ph.plan) { const i = p.plans.findIndex(x => x.id === ph.plan); ph.plan = i >= 0 ? np.plans[i].id : null; } });
    await DB.putProject(np);
  }
  async function openProject(id, t) { P = await DB.getProject(id); if (!P) return home(); tab = t || tab || 'dados'; TABS.hidden = false; renderTabs(); render(); cloudWatch(); }

  // ---------------- abas ----------------
  const TABDEF = [['dados', '📋', 'Dados'], ['sala', '🏢', 'Sala'], ['das', '✅', 'DAS'], ['fotos', '📷', 'Fotos'], ['plantas', '🗺️', 'Plantas'], ['export', '📤', 'Exportar']];
  function renderTabs() {
    TABS.innerHTML = TABDEF.map(([k, ic, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><span class="ic">${ic}</span>${l}</button>`).join('');
    $$('button', TABS).forEach(b => b.onclick = () => { tab = b.dataset.t; renderTabs(); render(); VIEW.scrollTop = 0; });
  }
  function render() {
    setTop(P.dados.local || 'Nova vistoria', `${U.fmtDate(P.dados.data)}${P.dados.siteId ? ' · Site ' + P.dados.siteId : ''}`, async () => { await saveNow(); home(); });
    ({ dados: viewDados, sala: viewSala, das: viewDas, fotos: viewFotos, plantas: viewPlantas, export: viewExport })[tab]();
  }

  // ---- Dados ----
  function viewDados() {
    const D = P.dados;
    VIEW.innerHTML = `<div class="card"><h3>Dados da vistoria</h3>
      <label class="f"><span>Local / empreendimento *</span><input type="text" data-d="local" value="${esc(D.local)}" placeholder="Ex.: Hospital Mater Dei Santo Agostinho"></label>
      <div class="row"><label class="f grow"><span>Data</span><input type="date" data-d="data" value="${esc(D.data)}"></label>
      <label class="f grow"><span>Site ID</span><input type="text" data-d="siteId" value="${esc(D.siteId)}"></label></div>
      <div class="row"><label class="f grow"><span>Documento</span><input type="text" data-d="documento" value="${esc(D.documento)}"></label>
      <label class="f grow"><span>Revisão</span><input type="text" data-d="revisao" value="${esc(D.revisao)}"></label></div>
      <div class="row"><label class="f grow"><span>Tipo de local</span><input type="text" data-d="tipoLocal" list="tl" value="${esc(D.tipoLocal)}"><datalist id="tl"><option>Hospital</option><option>Shopping</option><option>Aeroporto</option><option>Universidade</option><option>Estádio</option></datalist></label>
      <label class="f grow"><span>Carga prevista (kVA)</span><input type="number" data-d="kva" value="${esc(D.kva)}"></label></div>
      <p class="muted">Estes dados aparecem no cabeçalho de todas as abas do relatório (Documento, Site ID, Revisão, Data e Local). O “Tipo de local” troca “Shopping” nos rótulos da aba Sala.</p></div>
      <div class="card"><h3>Resumo</h3><div class="row"><span class="tag">${P.photos.length} fotos</span><span class="tag">${P.plans.length} plantas</span><span class="tag">${dasProgress()} itens DAS respondidos</span></div></div>`;
    $$('[data-d]').forEach(i => i.oninput = () => { P.dados[i.dataset.d] = i.type === 'number' ? i.value : i.value; save(); if (i.dataset.d === 'local' || i.dataset.d === 'data' || i.dataset.d === 'siteId') setTop(P.dados.local || 'Nova vistoria', `${U.fmtDate(P.dados.data)}${P.dados.siteId ? ' · Site ' + P.dados.siteId : ''}`, async () => { await saveNow(); home(); }); });
  }
  function dasProgress() { let n = 0; window.DAS_GROUPS.forEach(g => { const d = P.das[g.id]; if (d) Object.values(d.items || {}).forEach(i => { if (i.st) n++; }); }); return n; }

  // ---- Sala ----
  function lbl(f) {
    const tl = (P.dados.tipoLocal || 'Shopping');
    let l = f.l.replace('{LOC}', tl); if (f.k === 'carga') l = `Carga (${P.dados.kva || 20} kVA) disponível?`;
    if (f.k === 'mall' && tl.toLowerCase() !== 'shopping') l = 'Existe acesso técnico no local?';
    return l;
  }
  function viewSala() {
    const V = P.sala;
    VIEW.innerHTML = window.SALA_SCHEMA.map((sec, si) => `<div class="grp ${openGroups.has('s' + si) || si === 0 ? 'open' : ''}" data-g="s${si}"><div class="h"><span class="car">▶</span>${esc(sec.title)}</div><div class="b">
      ${sec.fields.map(f => {
        const v = V[f.k], L = esc(lbl(f));
        if (f.t === 'tx') return `<label class="f"><span>${L}</span><input type="text" data-k="${f.k}" value="${esc(v || '')}"></label>`;
        if (f.t === 'ta') return `<label class="f"><span>${L}</span><textarea data-k="${f.k}">${esc(v || '')}</textarea></label>`;
        if (f.t === 'cb') return `${f.g ? `<div class="muted" style="margin:10px 0 2px;font-weight:600">${esc(f.g)}</div>` : ''}<span style="display:inline-block;margin:4px 6px 4px 0"><button class="chk ${v ? 'on' : ''}" data-cb="${f.k}">${v ? '☑' : '☐'} ${L}</button></span>`;
        return `<div class="q"><div class="lb">${L}</div><div class="seg" data-yn="${f.k}"><button class="sim ${v === 'sim' ? 'on' : ''}" data-v="sim">SIM</button><button class="nao ${v === 'nao' ? 'on' : ''}" data-v="nao">NÃO</button></div></div>`;
      }).join('')}</div></div>`).join('');
    bindAcc();
    $$('[data-k]').forEach(i => i.oninput = () => { V[i.dataset.k] = i.value; save(); });
    $$('[data-cb]').forEach(b => b.onclick = () => { V[b.dataset.cb] = !V[b.dataset.cb]; save(); viewSala(); });
    $$('[data-yn]').forEach(s => $$('button', s).forEach(b => b.onclick = () => { const k = s.dataset.yn; V[k] = V[k] === b.dataset.v ? '' : b.dataset.v; save(); $$('button', s).forEach(x => x.classList.toggle('on', V[k] === x.dataset.v)); }));
  }
  function bindAcc() { $$('.grp>.h').forEach(h => h.onclick = () => { const g = h.parentElement; g.classList.toggle('open'); const id = g.dataset.g; if (g.classList.contains('open')) openGroups.add(id); else openGroups.delete(id); }); }

  // ---- DAS ----
  const CLIENT_NOTES = `<b>Pontos do cliente (Vértis / Remopt – Mater Dei Santo Agostinho)</b><br>
    • HBTS: 40–50 m², ao menos 2 opções p/ validação (autorizadas pelo hospital), de preferência próximo à subestação.<br>
    • GPS: máx. 100 m do HBTS. • MW 600 mm no rooftop + caminho de cabos.<br>
    • Energia: máx. 20 kVA, preferência derivar da subestação; senão, local p/ relógio medidor (Cemig). Consumo por conta da Vértis.<br>
    • FO: origem da entrada de FO e da rua (futura caixa R2 Vivo). Reutilizar eletrocalhas/forro existentes ou definir novos pontos.<br>
    • Mapear áreas com interferência (ressonância, raio-X, tomografia…).<br>
    • 4 setores deslocados (SD): mini-rack 300x600x500 mm cada, em shaft ou sala próxima, fácil acesso.`;
  function dsGet(gid) { return P.das[gid] || (P.das[gid] = { items: {}, custom: [], comment: '' }); }
  function viewDas() {
    const groups = window.DAS_GROUPS.map(g => ({ gid: g.id, title: g.t, std: g.items })).concat(P.dasExtra.map(x => ({ gid: x.id, title: x.title, std: [], extra: true })));
    const seg = (gid, key, st) => `<div class="seg" data-s="${gid}|${key}"><button class="sim ${st === 'sim' ? 'on' : ''}" data-v="sim">SIM</button><button class="nao ${st === 'nao' ? 'on' : ''}" data-v="nao">NÃO</button><button class="na ${st === 'na' ? 'on' : ''}" data-v="na">N/A</button></div>`;
    VIEW.innerHTML = `<div class="card" style="font-size:13.5px"><div class="row"><div class="grow"><span class="muted">Checklist de implantação DAS · sai na 3ª aba do Excel</span></div><button class="btn sm sec" id="cn">Pontos do cliente</button></div></div>
      ${groups.map(g => { const d = dsGet(g.gid); const all = g.std.length + d.custom.length; const done = Object.values(d.items).filter(i => i.st).length + d.custom.filter(c => c.st).length;
        return `<div class="grp ${openGroups.has('d' + g.gid) ? 'open' : ''}" data-g="d${g.gid}"><div class="h"><span class="car">▶</span>${esc(g.title)}<span class="pill">${done}/${all}</span></div><div class="b">
          ${g.std.map((t, i) => { const it = d.items[i] || {}; return `<div class="item"><div class="t">${esc(t)}</div><div class="row">${seg(g.gid, i, it.st)}<button class="btn sm sec" data-o="${g.gid}|${i}">✎ Obs.</button></div>${it.obs || it.open ? `<div class="o"><input type="text" data-ob="${g.gid}|${i}" value="${esc(it.obs || '')}" placeholder="Observação do item"></div>` : ''}</div>`; }).join('')}
          ${d.custom.map((c, i) => `<div class="item"><div class="t">${esc(c.t)} <a href="#" data-rc="${g.gid}|${i}" style="color:var(--no);font-size:12px">remover</a></div><div class="row">${seg(g.gid, 'c' + i, c.st)}<button class="btn sm sec" data-o="${g.gid}|c${i}">✎ Obs.</button></div>${c.obs || c.open ? `<div class="o"><input type="text" data-ob="${g.gid}|c${i}" value="${esc(c.obs || '')}" placeholder="Observação do item"></div>` : ''}</div>`).join('')}
          <div class="row" style="margin-top:8px"><button class="btn sm sec" data-add="${g.gid}">＋ Item</button><button class="btn sm sec" data-ph="${g.gid}">📷 Foto do grupo</button>${g.extra ? `<button class="btn sm red" data-delg="${g.gid}">Excluir grupo</button>` : ''}</div>
          <label class="f"><span>Comentário do grupo (sai no Excel)</span><textarea data-cm="${g.gid}" placeholder="Observações gerais deste grupo…">${esc(d.comment)}</textarea></label></div></div>`; }).join('')}
      <button class="btn sec block" id="addg">＋ Novo grupo de itens</button>`;
    bindAcc();
    $('#cn').onclick = () => modal(`<h3>Pontos do cliente</h3><div style="font-size:14px;line-height:1.5">${CLIENT_NOTES}</div><button class="btn block" style="margin-top:12px" id="mo">Fechar</button>`, (el, close) => $('#mo', el).onclick = () => close());
    $$('[data-s]').forEach(s => $$('button', s).forEach(b => b.onclick = () => {
      const [gid, key] = s.dataset.s.split('|'), d = dsGet(gid); const obj = String(key).startsWith('c') ? d.custom[+key.slice(1)] : (d.items[key] || (d.items[key] = {}));
      obj.st = obj.st === b.dataset.v ? '' : b.dataset.v; save(); $$('button', s).forEach(x => x.classList.toggle('on', obj.st === x.dataset.v));
      const pill = s.closest('.grp').querySelector('.pill'); const dd = dsGet(gid); pill.textContent = `${Object.values(dd.items).filter(i => i.st).length + dd.custom.filter(c => c.st).length}/${(window.DAS_GROUPS.find(g => g.id === gid) || { items: [] }).items.length + dd.custom.length}`;
    }));
    $$('[data-o]').forEach(b => b.onclick = () => { const [gid, key] = b.dataset.o.split('|'), d = dsGet(gid); const obj = String(key).startsWith('c') ? d.custom[+key.slice(1)] : (d.items[key] || (d.items[key] = {})); obj.open = true; viewDas(); setTimeout(() => { const i = $(`[data-ob="${b.dataset.o}"]`); if (i) i.focus(); }, 50); });
    $$('[data-ob]').forEach(i => i.oninput = () => { const [gid, key] = i.dataset.ob.split('|'), d = dsGet(gid); const obj = String(key).startsWith('c') ? d.custom[+key.slice(1)] : (d.items[key] || (d.items[key] = {})); obj.obs = i.value; save(); });
    $$('[data-cm]').forEach(i => i.oninput = () => { dsGet(i.dataset.cm).comment = i.value; save(); });
    $$('[data-add]').forEach(b => b.onclick = async () => { const t = await askText('', 'Novo item do checklist'); if (t) { dsGet(b.dataset.add).custom.push({ t, st: '', obs: '' }); save(); viewDas(); } });
    $$('[data-rc]').forEach(a => a.onclick = async e => { e.preventDefault(); const [gid, i] = a.dataset.rc.split('|'); if (await confirmDlg('Remover este item?', 'Remover')) { dsGet(gid).custom.splice(+i, 1); save(); viewDas(); } });
    $$('[data-ph]').forEach(b => b.onclick = () => { const g = groups.find(x => x.gid === b.dataset.ph); addPhotoFlow({ desc: g.title + ' – ' }); });
    $$('[data-delg]').forEach(b => b.onclick = async () => { if (await confirmDlg('Excluir este grupo?', 'Excluir')) { P.dasExtra = P.dasExtra.filter(x => x.id !== b.dataset.delg); delete P.das[b.dataset.delg]; save(); viewDas(); } });
    $('#addg').onclick = async () => { const t = await askText('', 'Nome do novo grupo'); if (t) { const id = 'x' + U.uid(); P.dasExtra.push({ id, title: t }); openGroups.add('d' + id); save(); viewDas(); } };
  }

  // ---------------- FOTOS ----------------
  async function makeDerived(ph) { // gera f: (achatada) e t: (miniatura 640px)
    const ob = await DB.getBlob('p:' + ph.id); const im = await U.loadImg(ob);
    let cv;
    if (ph.objs && ph.objs.length) { cv = Annotator.render(im, ph.objs, {}, 1800); await DB.putBlob('f:' + ph.id, await U.canvasToBlob(cv, 'image/jpeg', .88)); }
    else { await DB.delBlob('f:' + ph.id); cv = null; }
    const t = document.createElement('canvas'); const src = cv || im, sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight, k = Math.min(1, 640 / Math.max(sw, sh));
    t.width = Math.round(sw * k); t.height = Math.round(sh * k); t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
    await DB.putBlob('t:' + ph.id, await U.canvasToBlob(t, 'image/jpeg', .8)); dropUrl('t:' + ph.id); imgCache.delete(ph.id);
  }
  async function addPhotoFiles(files, o) {
    const ids = [];
    for (const f of files) {
      const { blob, w, h } = await U.resizeBlob(f, 1800, .86); const id = U.uid();
      await DB.putBlob('p:' + id, blob); const ph = { id, desc: (o && o.desc) || '', w, h, objs: [], plan: (o && o.plan) || null }; await makeDerived(ph);
      P.photos.push(ph); ids.push(id);
    }
    save(); return ids;
  }
  async function loadThumbImg(id) { if (imgCache.has(id)) return imgCache.get(id); const b = await DB.getBlob('t:' + id); if (!b) return null; const im = await U.loadImg(b); imgCache.set(id, im); return im; }
  function addPhotoFlow(o) {
    modal(`<h3>Adicionar foto</h3><div class="row"><button class="btn grow" id="cam">📷 Câmera</button><button class="btn sec grow" id="gal">🖼️ Galeria</button></div><button class="btn sec block" style="margin-top:10px" id="mc">Cancelar</button>`, (el, close) => {
      $('#mc', el).onclick = () => close();
      const go = async (multi, cap) => { close(); const fs = await pickFile('image/*', multi, cap); if (!fs.length) return; toast('Processando…'); const ids = await addPhotoFiles(fs, o); if (tab === 'fotos') viewFotos(); else if (tab === 'das') toast('Foto adicionada (aba Fotos)'); toast(ids.length === 1 ? 'Foto adicionada – toque nela para editar/comentar' : ids.length + ' fotos adicionadas'); };
      $('#cam', el).onclick = () => go(false, true); $('#gal', el).onclick = () => go(true, false);
    });
  }
  async function viewFotos() {
    VIEW.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn grow" id="addp">＋ Adicionar foto</button></div>
      ${P.photos.length ? '<div class="grid" id="pg"></div>' : '<div class="empty">Nenhuma foto.<br>Tire fotos da vistoria e use o editor para marcar com setas, círculos e textos.</div>'}`;
    $('#addp').onclick = () => addPhotoFlow({});
    const g = $('#pg'); if (!g) return;
    for (let i = 0; i < P.photos.length; i++) {
      const ph = P.photos[i]; const c = document.createElement('div'); c.className = 'ph';
      c.innerHTML = `<img alt=""><span class="n">${String(i + 1).padStart(2, '0')}</span>${ph.plan ? '<span class="pin" style="right:40px">PLANTA</span>' : ''}<button class="xdel" title="Excluir foto" aria-label="Excluir foto">🗑</button><div class="d">${esc(ph.desc) || '<span class="muted">sem descrição</span>'}</div>`;
      g.appendChild(c); blobUrl('t:' + ph.id).then(u => { c.querySelector('img').src = u; }); c.onclick = () => openPhotoEditor(i);
      c.querySelector('.xdel').onclick = async e => { e.stopPropagation(); if (await confirmDlg('Excluir a foto ' + String(i + 1).padStart(2, '0') + '?', 'Excluir')) { await deletePhoto(ph.id); viewFotos(); } };
    }
  }
  const CAPS = ['Local sugerido para HBTS', 'Passagem de cabos', 'Eletrocalha existente', 'Shaft', 'Quadro de energia', 'Subestação', 'Local para antena', 'Antena GPS', 'Rooftop – antena MW', 'Entrada de FO', 'Local do setor deslocado (SD)', 'Fachada'];
  async function openPhotoEditor(idx) {
    const ph = P.photos[idx]; if (!ph) return;
    const blob = await DB.getBlob('p:' + ph.id); const img = await U.loadImg(blob);
    let discard = false;
    openEditor({ mode: 'photo', title: `Foto ${String(idx + 1).padStart(2, '0')}`, img, objs: ph.objs, desc: ph.desc, chips: CAPS,
      extra: true,
      onExtra: (el, ed, close) => {
        const move = async d => { const j = idx + d; if (j < 0 || j >= P.photos.length) return; await editorState.saveNow(); [P.photos[j], P.photos[idx]] = [P.photos[idx], P.photos[j]]; save(); close(); if (tab === 'fotos') viewFotos(); openPhotoEditor(j); };
        $('#edp', el).onclick = async () => { if (await confirmDlg('Excluir esta foto?', 'Excluir')) { discard = true; await deletePhoto(ph.id); close(); if (tab === 'fotos') viewFotos(); } };
        $('#emn', el).onclick = () => modal(`<h3>Foto ${String(idx + 1).padStart(2, '0')} de ${P.photos.length}</h3>
          <div class="row"><button class="btn sec grow" id="m1">◀ Mover para antes</button><button class="btn sec grow" id="m2">Mover para depois ▶</button></div>
          <button class="btn red block" style="margin-top:10px" id="m3">🗑️ Excluir foto</button><button class="btn sec block" style="margin-top:10px" id="m4">Fechar</button>`, (m, c2) => {
          $('#m1', m).onclick = () => { c2(); move(-1); }; $('#m2', m).onclick = () => { c2(); move(1); }; $('#m4', m).onclick = () => c2();
          $('#m3', m).onclick = async () => { c2(); if (await confirmDlg('Excluir esta foto?', 'Excluir')) { discard = true; await deletePhoto(ph.id); close(); if (tab === 'fotos') viewFotos(); } };
        });
      },
      onSave: async (objs, desc) => { if (discard) return; ph.objs = objs; ph.desc = desc; await makeDerived(ph); save(); if (tab === 'fotos') viewFotos(); } });
  }
  async function deletePhoto(id) {
    P.photos = P.photos.filter(p => p.id !== id); for (const k of ['p:', 'f:', 't:']) { await DB.delBlob(k + id); dropUrl(k + id); } imgCache.delete(id);
    P.plans.forEach(pl => { pl.objs = pl.objs.filter(o => o.pid !== id); }); save();
  }

  // ---------------- EDITOR (fotos e plantas) ----------------
  const COLORS = ['#e11d48', '#f59e0b', '#facc15', '#16a34a', '#2563eb', '#a21caf', '#000000', '#ffffff'];
  let editorState = {};
  function openEditor(o) {
    const ov = document.createElement('div'); ov.id = 'editor';
    const tools = [['hand', '✋', 'Mover'], ['select', '👆', 'Editar'], ['pen', '✏️', 'Livre'], ['line', '╱', 'Linha'], ['arrow', '➜', 'Seta'], ['rect', '▭', 'Retâng.'], ['ellipse', '◯', 'Círculo'], ['text', 'T', 'Texto']];
    if (o.mode === 'plan') tools.push(['photo', '📷', 'Foto']); tools.push(['erase', '🧽', 'Apagar']);
    ov.innerHTML = `<div class="bar"><button id="ebk">←</button><div class="ttl">${esc(o.title)}</div>${o.extra ? '<button id="emn">⋯</button><button id="edp" title="Excluir foto">🗑 Foto</button>' : ''}<button id="eun">↶</button><button id="ere">↷</button><button class="pri" id="eok">Concluir</button></div>
      <div class="stage"><div id="est" style="position:absolute;inset:0"></div><div class="hint" id="ehint"></div></div>
      ${o.mode === 'photo' ? `<div class="desc"><textarea id="edesc" placeholder="Descrição da foto (legenda no relatório)">${esc(o.desc || '')}</textarea><div class="trow" style="margin-top:4px">${(o.chips || []).map(c => `<button class="chip" style="background:#262c35;color:#fff;border:0;border-radius:99px;padding:6px 11px;font-size:13px;flex:0 0 auto">${esc(c)}</button>`).join('')}</div></div>` : ''}
      <div class="tools"><div class="trow" id="etl">${tools.map(([k, ic, l]) => `<button data-t="${k}"><span>${ic}</span><small>${l}</small></button>`).join('')}</div>
      <div class="trow">${COLORS.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}<input type="range" id="elw" min="1" max="14" value="5"><button id="efit"><span>⤢</span><small>Ajustar</small></button><button id="edl"><span>🗑</span><small>Excluir</small></button></div></div>`;
    document.body.appendChild(ov);
    const host = $('#est', ov); let ed;
    const hints = { hand: 'Arraste para mover · pinça para zoom', select: 'Arraste para mover · bolinhas para ajustar · barra deslizante muda o tamanho · toque no texto para editar', pen: 'Desenhe com o dedo', line: 'Arraste para traçar a linha', arrow: 'Arraste: a ponta da seta fica onde você soltar', rect: 'Arraste para desenhar o retângulo', ellipse: 'Arraste para desenhar o círculo/elipse', text: 'Toque onde quer colocar o texto', photo: 'Toque no ponto da planta que a foto mostra', erase: 'Toque num objeto para apagar' };
    const setTool = t => { ed.setTool(t); $$('#etl button', ov).forEach(b => b.classList.toggle('on', b.dataset.t === t)); const hh = $('#ehint', ov); hh.textContent = hints[t] || ''; hh.style.display = 'block'; clearTimeout(setTool.t); setTool.t = setTimeout(() => hh.style.display = 'none', 3200); };
    const setColor = c => { ed.setColor(c); $$('.sw', ov).forEach(b => b.classList.toggle('on', b.dataset.c === c)); };
    ed = new Annotator(host, { onTool: t => setTool(t), img: o.img, objects: o.objs, askText, photoMeta: o.photoMeta, onPhotoRequest: o.onPhotoRequest,
      onHistory: (u, r) => { $('#eun', ov).disabled = !u; $('#ere', ov).disabled = !r; }, onSelect: s => { $('#edl', ov).style.opacity = s ? 1 : .45; if (s) { setColor(s.color || ed.color); $('#elw', ov).value = s.type === 'text' ? Math.round((s.fs || 28) / 6) : s.type === 'photo' ? Math.round(s.w / (ed.iw * 0.02)) : (s.lw || 3); } } });
    $('#eun', ov).disabled = true; $('#ere', ov).disabled = true;
    $$('#etl button', ov).forEach(b => b.onclick = () => setTool(b.dataset.t));
    $$('.sw', ov).forEach(b => b.onclick = () => setColor(b.dataset.c));
    $('#elw', ov).oninput = e => ed.setWidth(+e.target.value);
    $('#eun', ov).onclick = () => { ed.doUndo(); }; $('#ere', ov).onclick = () => ed.doRedo();
    $('#efit', ov).onclick = () => ed.fit(); $('#edl', ov).onclick = () => ed.deleteSel();
    $$('.chip', ov).forEach(c => c.onclick = () => { const ta = $('#edesc', ov); ta.value = (ta.value && !/[–-]\s*$/.test(ta.value) ? ta.value + '. ' : ta.value) + c.textContent; });
    setColor('#e11d48'); { const pl = o.mode === 'plan'; ed.lw = pl ? 3 : 5; ed.fs = pl ? 18 : 30; $('#elw', ov).value = ed.lw; } setTool(o.mode === 'plan' ? 'hand' : 'arrow');
    ed.o.onChange = () => { }; // sem autosave por traço; salva ao concluir
    let closed = false;
    const doSave = async () => { await o.onSave(ed.objects, $('#edesc', ov) ? $('#edesc', ov).value.trim() : undefined); };
    const close = () => { if (closed) return; closed = true; ed.destroy(); ov.remove(); editorState = {}; };
    editorState = { saveNow: doSave };
    $('#eok', ov).onclick = async () => { toast('Salvando…', 900); await doSave(); close(); };
    $('#ebk', ov).onclick = async () => { await doSave(); close(); };
    if (o.onExtra) o.onExtra(ov, ed, close);
    return { ed, close };
  }

  // ---------------- PLANTAS ----------------
  async function viewPlantas() {
    VIEW.innerHTML = `<button class="btn block" id="addpl">＋ Carregar planta (PDF ou imagem)</button><div style="height:12px"></div>
      ${P.plans.length ? '<div id="pl"></div>' : '<div class="empty">Nenhuma planta.<br>Carregue a planta do local para marcar traçados, setas, textos e fotos.</div>'}`;
    $('#addpl').onclick = addPlan;
    const box = $('#pl'); if (!box) return;
    P.plans.forEach((pl, i) => {
      const nph = pl.objs.filter(o => o.type === 'photo').length;
      const c = document.createElement('div'); c.className = 'card proj';
      c.innerHTML = `<img style="width:96px;height:72px;object-fit:cover;border-radius:8px;background:#ddd" alt=""><div class="meta"><b>${esc(pl.name)}</b><span class="muted">${pl.objs.length} anotações · ${nph} fotos pinadas</span></div><button class="btn sm sec" data-a="ren">Renomear</button><button class="btn sm red" data-a="del">✕</button>`;
      box.appendChild(c); blobUrl('plt:' + pl.id).then(u => c.querySelector('img').src = u);
      c.querySelector('img').onclick = c.querySelector('.meta').onclick = () => openPlanEditor(i);
      c.querySelector('[data-a=ren]').onclick = async () => { const t = await askText(pl.name, 'Nome da planta', { rows: 1 }); if (t) { pl.name = t; save(); viewPlantas(); } };
      c.querySelector('[data-a=del]').onclick = async () => { if (await confirmDlg('Excluir esta planta e suas anotações?', 'Excluir')) { for (const k of ['pl:', 'plt:']) { await DB.delBlob(k + pl.id); dropUrl(k + pl.id); } P.plans.splice(i, 1); save(); viewPlantas(); } };
    });
  }
  async function addPlan() {
    const [f] = await pickFile('application/pdf,image/*', false, false); if (!f) return;
    toast('Processando planta…', 4000);
    try {
      const pages = [];
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
        const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
        let sel = [1];
        if (doc.numPages > 1) {
          sel = await modal(`<h3>Selecione as páginas (${doc.numPages})</h3><div style="max-height:50vh;overflow:auto">${Array.from({ length: doc.numPages }, (_, i) => `<label class="chk" style="display:flex;margin:4px 0"><input type="checkbox" value="${i + 1}" ${i === 0 ? 'checked' : ''}> Página ${i + 1}</label>`).join('')}</div>
            <div class="row" style="margin-top:10px"><button class="btn sec grow" id="mc">Cancelar</button><button class="btn grow" id="mo">Importar</button></div>`, (el, close) => { $('#mc', el).onclick = () => close(null); $('#mo', el).onclick = () => close($$('input:checked', el).map(x => +x.value)); });
          if (!sel || !sel.length) return;
        }
        for (const n of sel) {
          const page = await doc.getPage(n), vp0 = page.getViewport({ scale: 1 }), k = 4000 / Math.max(vp0.width, vp0.height), vp = page.getViewport({ scale: k });
          const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height); const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
          await page.render({ canvasContext: c, viewport: vp }).promise; pages.push({ cv, name: f.name.replace(/\.pdf$/i, '') + (doc.numPages > 1 ? ` – pág. ${n}` : '') });
        }
      } else {
        const { blob } = await U.resizeBlob(f, 4000, .88); const im = await U.loadImg(blob); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0); pages.push({ cv, name: f.name.replace(/\.[^.]+$/, '') });
      }
      for (let i = 0; i < pages.length; i++) {
        const pg = pages[i];
        const t0 = await askText(pg.name, pages.length > 1 ? `Nome da planta (${i + 1}/${pages.length}) – ex.: Piso 2 setor oncologia` : 'Nome da planta – ex.: Piso 2 setor oncologia', { rows: 1 });
        if (t0 && t0.trim()) pg.name = t0.trim();
        const id = U.uid(), cv = pg.cv; await DB.putBlob('pl:' + id, await U.canvasToBlob(cv, 'image/jpeg', .86));
        const t = document.createElement('canvas'), k = Math.min(1, 420 / Math.max(cv.width, cv.height)); t.width = Math.round(cv.width * k); t.height = Math.round(cv.height * k); t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
        await DB.putBlob('plt:' + id, await U.canvasToBlob(t, 'image/jpeg', .8)); P.plans.push({ id, name: pg.name, w: cv.width, h: cv.height, objs: [] });
      }
      save(); viewPlantas(); toast('Planta carregada');
    } catch (e) { console.error(e); toast('Não foi possível ler o arquivo: ' + e.message, 4500); }
  }
  async function preloadPhotos() { await Promise.all(P.photos.map(p => loadThumbImg(p.id))); }
  function photoMetaFn() { return pid => { const i = P.photos.findIndex(p => p.id === pid); return i < 0 ? null : { n: i + 1, desc: P.photos[i].desc, img: imgCache.get(pid) || null }; }; }
  async function openPlanEditor(idx) {
    const pl = P.plans[idx]; const blob = await DB.getBlob('pl:' + pl.id); const img = await U.loadImg(blob); await preloadPhotos();
    openEditor({ mode: 'plan', title: pl.name, img, objs: pl.objs, photoMeta: photoMetaFn(),
      onPhotoRequest: pt => photoOnPlan(pl),
      onSave: async objs => { pl.objs = objs; save(); if (tab === 'plantas') viewPlantas(); } });
  }
  function photoOnPlan(pl) {
    const unpinned = P.photos.filter(p => !P.plans.some(x => x.objs.some(o => o.pid === p.id)));
    return modal(`<h3>Foto neste ponto da planta</h3>
      <div class="row"><button class="btn grow" id="cam">📷 Câmera</button><button class="btn sec grow" id="gal">🖼️ Galeria</button></div>
      ${unpinned.length ? `<p class="muted" style="margin:10px 0 4px">ou use uma foto já tirada:</p><div class="row" style="flex-wrap:nowrap;overflow-x:auto" id="ex">${unpinned.map(p => `<img data-p="${p.id}" style="width:84px;height:64px;object-fit:cover;border-radius:8px;border:3px solid transparent;flex:0 0 auto" alt="">`).join('')}</div>` : ''}
      <label class="f"><span>Comentário (aparece na planta e no relatório)</span><textarea id="cm" rows="2" placeholder="Ex.: Shaft com passagem livre até o forro"></textarea></label>
      <div id="pv" class="muted"></div>
      <div class="row" style="margin-top:8px"><button class="btn sec grow" id="mc">Cancelar</button><button class="btn grow" id="mo" disabled>Inserir na planta</button></div>`, (el, close) => {
      let file = null, pid = null;
      const ok = () => { $('#mo', el).disabled = !(file || pid); };
      const pick = async cap => { const [f] = await pickFile('image/*', false, cap); if (f) { file = f; pid = null; $('#pv', el).textContent = '✔ Foto selecionada'; $$('#ex img', el).forEach(i => i.style.borderColor = 'transparent'); ok(); } };
      $('#cam', el).onclick = () => pick(true); $('#gal', el).onclick = () => pick(false);
      $$('#ex img', el).forEach(i => { blobUrl('t:' + i.dataset.p).then(u => i.src = u); i.onclick = () => { pid = i.dataset.p; file = null; $('#pv', el).textContent = '✔ Foto existente selecionada'; $$('#ex img', el).forEach(x => x.style.borderColor = x === i ? '#1e6fd9' : 'transparent'); ok(); }; });
      $('#mc', el).onclick = () => close(null);
      $('#mo', el).onclick = async () => {
        const desc = $('#cm', el).value.trim(); $('#mo', el).disabled = true; $('#mo', el).textContent = 'Processando…';
        let id = pid;
        if (file) { [id] = await addPhotoFiles([file], { desc, plan: pl.id }); }
        else { const ph = P.photos.find(p => p.id === id); if (desc) ph.desc = desc; ph.plan = pl.id; save(); }
        await loadThumbImg(id); close(id);
      };
    });
  }

  // ---------------- EXPORTAR ----------------
  async function composePhoto(ph) { // 4:3,4 (caixa do template) com fundo branco, sem cortar
    const W = 1128, H = 960, key = (await DB.getBlob('f:' + ph.id)) ? 'f:' : 'p:'; const im = await U.loadImg(await DB.getBlob(key + ph.id));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const k = Math.min((W - 16) / im.naturalWidth, (H - 16) / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; c.imageSmoothingQuality = 'high'; c.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    return (await U.canvasToBlob(cv, 'image/jpeg', .88)).arrayBuffer();
  }
  async function buildMedia(prog) {
    await preloadPhotos(); const media = { photos: [], plans: [] }; let n = 0, tot = P.photos.length + P.plans.length;
    for (const ph of P.photos) { media.photos.push({ desc: ph.desc, buf: await composePhoto(ph) }); prog(++n / tot); }
    const meta = photoMetaFn();
    for (const pl of P.plans) {
      const im = await U.loadImg(await DB.getBlob('pl:' + pl.id)); const cv = Annotator.render(im, pl.objs, { photoMeta: meta }, 3200);
      const legend = pl.objs.filter(o => o.type === 'photo').map(o => meta(o.pid)).filter(Boolean).sort((a, b) => a.n - b.n).map(m => ({ text: `Foto ${String(m.n).padStart(2, '0')} – ${m.desc || ''}` }));
      media.plans.push({ name: pl.name, w: cv.width, h: cv.height, buf: await (await U.canvasToBlob(cv, 'image/jpeg', .88)).arrayBuffer(), legend }); prog(++n / tot);
    }
    return media;
  }
  function fname(ext) { const s = (P.dados.local || 'vistoria').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40); return `Vistoria_${s}_${P.dados.data || today()}.${ext}`; }
  function viewExport() {
    const miss = []; if (!P.dados.local) miss.push('Local da vistoria'); if (!P.dados.siteId) miss.push('Site ID');
    VIEW.innerHTML = `<div class="card"><h3>Relatório Excel (.xlsx)</h3>
      <p class="muted" style="margin-top:0">Abas: <b>CheckList</b> (sala de equipamentos, igual ao template Vértis) · <b>Relatório Fotográfico</b> · <b>Checklist DAS</b> · <b>Plantas</b> (com anotações e fotos pinadas).</p>
      ${miss.length ? `<div class="warn">Preencha na aba Dados: ${miss.join(', ')}.</div>` : ''}
      <div class="row"><label class="chk on" style="flex:1"><input type="checkbox" id="x1" checked> CheckList</label><label class="chk on" style="flex:1"><input type="checkbox" id="x2" checked> Fotos</label></div>
      <div class="row" style="margin-top:6px"><label class="chk on" style="flex:1"><input type="checkbox" id="x3" checked> Checklist DAS</label><label class="chk on" style="flex:1"><input type="checkbox" id="x4" checked> Plantas</label></div>
      <button class="btn block" id="gen" style="margin-top:12px">Gerar Excel</button><div class="prog" id="pg" hidden><i></i></div><div id="res"></div></div>
      <div class="card"><h3>Backup</h3><p class="muted" style="margin-top:0">Arquivo único com todos os dados, fotos e plantas desta vistoria (para guardar ou levar a outro aparelho).</p>
      <button class="btn sec block" id="bk">Salvar backup (.myc)</button></div>`;
    $('#gen').onclick = async () => {
      const o = { sala: $('#x1').checked, fotos: $('#x2').checked, das: $('#x3').checked, plantas: $('#x4').checked };
      const btn = $('#gen'); btn.disabled = true; btn.textContent = 'Gerando…'; const pg = $('#pg'); pg.hidden = false;
      try {
        const media = await buildMedia(p => { $('i', pg).style.width = Math.round(p * 80) + '%'; });
        $('i', pg).style.width = '90%'; await new Promise(r => setTimeout(r, 30));
        const blob = await XL.buildXlsx(P, media, o); $('i', pg).style.width = '100%';
        const name = fname('xlsx'); window.__lastXlsx = blob;
        $('#res').innerHTML = `<div class="warn" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46">✔ ${esc(name)} (${(blob.size / 1048576).toFixed(1)} MB)</div><div class="row"><button class="btn grow" id="dl">⬇ Baixar</button><button class="btn sec grow" id="sh">Compartilhar</button></div>`;
        $('#dl').onclick = () => U.download(blob, name).catch(e => toast('Erro: ' + e.message));
        $('#sh').onclick = async () => { try { if (!(await U.share(blob, name))) toast('Compartilhamento não disponível – use Baixar'); } catch (e) { } };
        if (!U.native()) U.download(blob, name);
      } catch (e) { console.error(e); toast('Erro ao gerar: ' + e.message, 5000); }
      btn.disabled = false; btn.textContent = 'Gerar Excel';
    };
    $('#bk').onclick = exportBackup;
  }
  async function exportBackup() {
    toast('Preparando backup…', 3000);
    const out = { v: 1, project: P, blobs: {} };
    const keys = []; P.photos.forEach(p => ['p:', 'f:', 't:'].forEach(k => keys.push(k + p.id))); P.plans.forEach(p => ['pl:', 'plt:'].forEach(k => keys.push(k + p.id)));
    for (const k of keys) { const b = await DB.getBlob(k); if (b) out.blobs[k] = await U.blobToDataURL(b); }
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }); const name = fname('myc');
    try { await U.download(blob, name); if (!U.native()) { try { await U.share(blob, name); } catch (e) { } } } catch (e) { console.error(e); toast('Erro ao salvar backup: ' + (e.message || e), 5000); }
  }
  async function importBackup() {
    const [f] = await pickFile('.myc,.json,application/json', false); if (!f) return;
    try {
      const j = JSON.parse(await f.text()); if (!j.project) throw new Error('arquivo inválido');
      const p = j.project; const exists = await DB.getProject(p.id); if (exists) { p.id = U.uid(); p.dados.local += ' (importada)'; }
      for (const [k, v] of Object.entries(j.blobs || {})) await DB.putBlob(k, await U.dataURLToBlob(v));
      await DB.putProject(p); toast('Backup importado'); home();
    } catch (e) { toast('Falha ao importar: ' + e.message, 4000); }
  }

  async function importXlsx() {
    const [f] = await pickFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', false); if (!f) return;
    toast('Lendo o Excel…', 6000);
    try {
      const { P: p, media, report } = await XLI.parse(await f.arrayBuffer());
      p.id = U.uid(); p.createdAt = p.updatedAt = Date.now();
      if (!p.dados.local) p.dados.local = f.name.replace(/\.xlsx$/i, '');
      if (!p.dados.data) p.dados.data = new Date().toISOString().slice(0, 10);
      const mime = 'image/jpeg';
      for (const m of media.photos) {
        const blob = new Blob([m.buf], { type: mime }), im = await U.loadImg(blob), id = U.uid();
        await DB.putBlob('p:' + id, blob);
        const ph = { id, desc: m.desc || '', w: im.naturalWidth, h: im.naturalHeight, objs: [], plan: null };
        const prev = P; P = p; try { await makeDerived(ph); } finally { P = prev; }
        p.photos.push(ph);
      }
      for (const m of media.plans) {
        const blob = new Blob([m.buf], { type: mime }), im = await U.loadImg(blob), id = U.uid();
        await DB.putBlob('pl:' + id, blob);
        const t = document.createElement('canvas'), k = Math.min(1, 420 / Math.max(im.naturalWidth, im.naturalHeight)); t.width = Math.round(im.naturalWidth * k); t.height = Math.round(im.naturalHeight * k); t.getContext('2d').drawImage(im, 0, 0, t.width, t.height);
        await DB.putBlob('plt:' + id, await U.canvasToBlob(t, 'image/jpeg', .8));
        p.plans.push({ id, name: m.name, w: im.naturalWidth, h: im.naturalHeight, objs: [] });
      }
      await DB.putProject(p);
      toast(`Importado: ${p.photos.length} fotos, ${p.plans.length} plantas, ${report.das} itens DAS`, 4500);
      home();
    } catch (e) { console.error(e); toast('Falha ao importar o Excel: ' + e.message, 5000); }
  }

  function abBox() {
    const i = AB.info(), when = i.last ? new Date(i.last).toLocaleString('pt-BR') : 'ainda não feito';
    return `<div class="card" style="display:block;margin-top:10px"><b>Backup automático</b><div class="muted" style="margin:4px 0 8px">Cada alteração é copiada para o celular (fotos, plantas e dados). Última cópia: ${esc(when)}${i.err ? '<br><span style="color:#b91c1c">Erro: ' + esc(i.err) + '</span>' : ''}${i.dir ? '<br>Pasta: ' + esc(AB.where()) : ''}</div>
      <div class="row"><button class="btn sec sm grow" id="abnow">Fazer backup agora</button><button class="btn sec sm grow" id="abres">Restaurar do backup</button></div></div>`;
  }
  async function restoreAuto() {
    toast('Procurando backups…', 3000);
    let items; try { items = await AB.list(); } catch (e) { return toast('Erro: ' + e.message, 4000); }
    if (!items.length) return toast('Nenhum backup encontrado', 3500);
    const sel = await modal(`<h3>Restaurar vistoria</h3><div style="max-height:50vh;overflow:auto">${items.map((it, i) => `<label class="chk" style="display:flex;margin:6px 0"><input type="checkbox" value="${i}" checked> <span><b>${esc(it.p.dados.local || 'Sem nome')}</b><br><span class="muted">${U.fmtDate(it.p.dados.data)} · ${it.p.photos.length} fotos · ${it.p.plans.length} plantas</span></span></label>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn sec grow" id="mc">Cancelar</button><button class="btn grow" id="mo">Restaurar</button></div>`, (el, close) => { $('#mc', el).onclick = () => close(null); $('#mo', el).onclick = () => close($$('input:checked', el).map(x => +x.value)); });
    if (!sel || !sel.length) return;
    try {
      for (const i of sel) {
        const it = items[i], p = it.p; toast('Restaurando ' + (p.dados.local || '') + '…', 60000);
        if (await DB.getProject(p.id)) { p.id = p.id + '-r' + Date.now().toString(36); p.dados.local = (p.dados.local || '') + ' (restaurada)'; }
        const id0 = it.p.id;
        for (const ph of p.photos) { try { await DB.putBlob('p:' + ph.id, await AB.readBlob(it, 'foto-' + ph.id + '.jpg')); await makeDerived(ph); } catch (e) { console.warn('foto', ph.id, e); } }
        for (const pl of p.plans) { try {
          const blob = await AB.readBlob(it, 'planta-' + pl.id + '.jpg'); await DB.putBlob('pl:' + pl.id, blob);
          const im = await U.loadImg(blob), t = document.createElement('canvas'), k = Math.min(1, 420 / Math.max(im.naturalWidth, im.naturalHeight)); t.width = Math.round(im.naturalWidth * k); t.height = Math.round(im.naturalHeight * k); t.getContext('2d').drawImage(im, 0, 0, t.width, t.height);
          await DB.putBlob('plt:' + pl.id, await U.canvasToBlob(t, 'image/jpeg', .8)); } catch (e) { console.warn('planta', pl.id, e); } }
        await DB.putProject(p);
      }
      toast('Restauração concluída', 3500); home();
    } catch (e) { console.error(e); toast('Falha ao restaurar: ' + e.message, 5000); }
  }

  // ---------------- nuvem (OneDrive) ----------------
  const cloudConf = {}; let cloudT = null, cloudW = null, cloudBusy = false, cloudMsg = '';
  const hhmm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function cloudBox() {
    if (!window.CL || !CL.enabled()) return '';
    if (!CL.signedIn()) return `<div class="card" style="display:block;margin-top:10px"><b>Nuvem (OneDrive)</b><div class="muted" style="margin:4px 0 8px">Entre com sua conta Microsoft para sincronizar as vistorias entre o celular e o computador.</div><button class="btn sm grow block" id="cl-in">Entrar com a conta Microsoft</button></div>`;
    return `<div class="card" style="display:block;margin-top:10px"><b>Nuvem (OneDrive)</b><div class="muted" style="margin:4px 0 8px">Conectado como ${esc(CL.who())}${cloudMsg ? '<br>' + esc(cloudMsg) : ''}</div>
      <div class="row"><button class="btn sec sm grow" id="cl-all">Enviar tudo</button><button class="btn sec sm grow" id="cl-get">Buscar da nuvem</button><button class="btn sec sm" id="cl-out">Sair</button></div></div>`;
  }
  function cloudBind(list) {
    if (!window.CL || !CL.enabled()) return;
    CL.init().then(() => { if (!P && $('#cl-in') && CL.signedIn()) home(); });
    if ($('#cl-in')) $('#cl-in').onclick = async () => {
      try {
        if (!U.native()) { await CL.login(); return home(); }
        const ctl = { cancelled: false }; let closeM = null;
        const done = CL.login(info => {
          modal(`<h3>Entrar no OneDrive</h3><p class="muted">1) Toque em “Abrir página de login”.<br>2) Digite este código e entre com a sua conta Microsoft:</p>
            <div style="font-size:30px;font-weight:700;letter-spacing:4px;text-align:center;margin:10px 0">${esc(info.code)}</div>
            <button class="btn block" id="lg-open">Abrir página de login</button><button class="btn sec block" style="margin-top:8px" id="lg-cp">Copiar código</button>
            <button class="btn block" style="margin-top:8px;background:#1a7f37" id="lg-ok">Já entrei — verificar agora</button>
            <button class="btn sec block" style="margin-top:8px" id="lg-x">Cancelar</button><p class="muted" style="text-align:center">Depois de entrar, volte para este app.</p>`, (el, close) => {
            closeM = close;
            $('#lg-open', el).onclick = () => { try { U.plugin('Browser').open({ url: info.url }); } catch (e) { window.open(info.url, '_blank'); } };
            $('#lg-cp', el).onclick = () => { try { navigator.clipboard.writeText(info.code); toast('Código copiado', 1500); } catch (e) { } };
            $('#lg-ok', el).onclick = () => { toast('Verificando…', 1500); if (ctl.poke) ctl.poke(); };
            $('#lg-x', el).onclick = () => { ctl.cancelled = true; if (ctl.poke) ctl.poke(); close(null); };
          });
        }, ctl);
        await done; if (closeM) closeM(null); home();
      } catch (e) { if (!/cancelado/.test(e.message)) toast('Não foi possível entrar: ' + (e.message || e), 6000); }
    };
    if ($('#cl-out')) $('#cl-out').onclick = async () => { await CL.logout(); home(); };
    if ($('#cl-all')) $('#cl-all').onclick = async () => {
      let ok = 0, conf = 0;
      for (const p of list) { toast(`Enviando ${p.dados.local || 'vistoria'}…`, 60000); const r = await cloudSync(p.id, false, true); if (r === 'ok') ok++; else if (r === 'conflict') conf++; }
      cloudMsg = `Envio: ${ok} ok${conf ? ', ' + conf + ' com alteração na nuvem (abra e resolva)' : ''} · ${hhmm(Date.now())}`; toast('Concluído', 2500); home();
    };
    if ($('#cl-get')) $('#cl-get').onclick = cloudFetch;
  }
  function cloudSchedule() {
    if (!window.CL || !CL.enabled() || !CL.signedIn() || !P || cloudConf[P.id]) return;
    clearTimeout(cloudT); const id = P.id; cloudT = setTimeout(() => cloudSync(id, false, false), 20000);
  }
  async function cloudSync(id, force, quiet) {
    if (cloudBusy) { if (!quiet) cloudT = setTimeout(() => cloudSync(id, force, quiet), 5000); return 'busy'; }
    cloudBusy = true;
    try {
      const p = (P && P.id === id) ? P : await DB.getProject(id); if (!p) return 'none';
      const r = await CL.push(p, k => DB.getBlob(k), force);
      if (r.conflict) { cloudConf[id] = true; showBar(); return 'conflict'; }
      delete cloudConf[id]; await DB.putProject(p); cloudMsg = 'Última sincronização: ' + hhmm(Date.now()); showBar(); return 'ok';
    } catch (e) { console.error(e); if (!quiet) toast('Nuvem: ' + (e.message || e), 4000); return 'err'; }
    finally { cloudBusy = false; }
  }
  function showBar() {
    const b = $('#cbar'); if (!b) return;
    if (P && cloudConf[P.id]) { b.hidden = false; b.innerHTML = '<span>⚠ Há uma alteração mais recente na nuvem desta vistoria.</span><button id="cb-r">Resolver</button>'; $('#cb-r').onclick = cloudResolve; }
    else b.hidden = true;
  }
  function cloudWatch() {
    clearInterval(cloudW); showBar(); if (!window.CL || !CL.enabled()) return;
    const chk = async () => {
      if (!P || !CL.signedIn() || document.visibilityState !== 'visible' || cloudBusy) return;
      try { const s = await CL.status(P); if (s.s === 'remote') { cloudConf[P.id] = true; clearTimeout(cloudT); } showBar(); } catch (e) { }
    };
    chk(); cloudW = setInterval(chk, 45000);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P) cloudWatch(); });
  async function cloudResolve() {
    const id = P.id;
    const c = await modal(`<h3>Há uma alteração mais recente na nuvem</h3><p class="muted">Esta vistoria foi alterada em outro aparelho (celular ou computador). Escolha qual versão manter:</p>
      <button class="btn block" id="o1">Baixar a versão da nuvem</button><div class="muted" style="margin:2px 0 8px">Uma cópia do que está aqui é guardada antes, como “(cópia)”.</div>
      <button class="btn sec block" id="o2">Enviar a minha versão para a nuvem</button><div class="muted" style="margin:2px 0 8px">Substitui a versão da nuvem.</div>
      <button class="btn sec block" id="o3">Decidir depois</button>`, (el, close) => { $('#o1', el).onclick = () => close(1); $('#o2', el).onclick = () => close(2); $('#o3', el).onclick = () => close(0); });
    if (c === 1) {
      toast('Baixando da nuvem…', 120000);
      try { await saveNow(); await duplicateProject(id); await cloudApply(id); delete cloudConf[id]; toast('Versão da nuvem aplicada', 3000); } catch (e) { console.error(e); toast('Erro: ' + (e.message || e), 5000); }
      await openProject(id, tab);
    } else if (c === 2) {
      toast('Enviando…', 120000); const r = await cloudSync(id, true, false); toast(r === 'ok' ? 'Nuvem atualizada' : 'Não foi possível enviar', 3000); showBar();
    }
  }
  async function cloudApply(id) {
    const remote = await CL.getProject(id), m = await CL.meta(id);
    for (const ph of remote.photos) {
      if (!(await DB.getBlob('p:' + ph.id))) await DB.putBlob('p:' + ph.id, await CL.getBlob(id, 'foto-' + ph.id + '.jpg'));
      await makeDerived(ph);
    }
    for (const pl of remote.plans) {
      if (!(await DB.getBlob('pl:' + pl.id))) await DB.putBlob('pl:' + pl.id, await CL.getBlob(id, 'planta-' + pl.id + '.jpg'));
      if (!(await DB.getBlob('plt:' + pl.id))) {
        const im = await U.loadImg(await DB.getBlob('pl:' + pl.id)), t = document.createElement('canvas'), k = Math.min(1, 420 / Math.max(im.naturalWidth, im.naturalHeight)); t.width = Math.round(im.naturalWidth * k); t.height = Math.round(im.naturalHeight * k); t.getContext('2d').drawImage(im, 0, 0, t.width, t.height);
        await DB.putBlob('plt:' + pl.id, await U.canvasToBlob(t, 'image/jpeg', .8));
      }
    }
    remote.sync = { etag: m ? m.eTag : '', at: Date.now() }; await DB.putProject(remote); return remote;
  }
  async function cloudFetch() {
    toast('Consultando a nuvem…', 60000);
    let items = [];
    try {
      const ids = await CL.listProjects();
      for (const id of ids) {
        const loc = await DB.getProject(id), m = await CL.meta(id); if (!m) continue;
        if (loc && loc.sync && loc.sync.etag === m.eTag) continue;
        const p = await CL.getProject(id); items.push({ id, p, novo: !loc });
      }
    } catch (e) { return toast('Nuvem: ' + (e.message || e), 5000); }
    if (!items.length) return toast('Nada novo na nuvem', 3000);
    const sel = await modal(`<h3>Vistorias na nuvem</h3><div style="max-height:50vh;overflow:auto">${items.map((it, i) => `<label class="chk" style="display:flex;margin:6px 0"><input type="checkbox" value="${i}" checked> <span><b>${esc(it.p.dados.local || 'Sem nome')}</b> <span class="muted">${it.novo ? '(nova)' : '(alterada na nuvem)'}</span><br><span class="muted">${U.fmtDate(it.p.dados.data)} · ${it.p.photos.length} fotos · ${it.p.plans.length} plantas</span></span></label>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn sec grow" id="mc">Cancelar</button><button class="btn grow" id="mo">Baixar</button></div>`, (el, close) => { $('#mc', el).onclick = () => close(null); $('#mo', el).onclick = () => close($$('input:checked', el).map(x => +x.value)); });
    if (!sel || !sel.length) return;
    try {
      for (const i of sel) { const it = items[i]; toast('Baixando ' + (it.p.dados.local || '') + '…', 600000); if (!it.novo) await duplicateProject(it.id); await cloudApply(it.id); }
      toast('Download concluído', 3000); home();
    } catch (e) { console.error(e); toast('Erro: ' + (e.message || e), 5000); }
  }

  // ---------------- init ----------------
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; if (!P) home(); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !U.native()) navigator.serviceWorker.register('sw.js').catch(() => { });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  window.__app = { get P() { return P; }, addPhotoFiles, openProject, home, buildMedia, DB, newProject, saveNow, setP: p => { P = p; } };
  home();
})();
