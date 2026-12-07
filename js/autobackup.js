/* Backup automático (somente no app Android): copia cada vistoria para uma pasta visível no celular/PC.
   Pasta: MyC-Vistoria-Backup/<id>/ → project.json + foto-*.jpg + planta-*.jpg (incremental: só grava o que falta). */
(function () {
  const ROOT = 'MyC-Vistoria-Backup', DIRS = ['DOCUMENTS', 'EXTERNAL'];
  let FS = null, dirSel = null, timer = null, running = false, again = null;
  const fs = () => FS || (FS = window.Capacitor.registerPlugin('Filesystem'));
  const ok = () => window.U && U.native();
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { } };
  const slug = s => (s || 'vistoria').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);

  async function pickDir() {
    if (dirSel) return dirSel;
    const saved = ls('ab_dir'); const order = saved ? [saved, ...DIRS.filter(d => d !== saved)] : DIRS;
    for (const d of order) {
      try { await fs().writeFile({ path: ROOT + '/.ok', data: btoa('ok'), directory: d, recursive: true }); dirSel = d; ls('ab_dir', d); return d; } catch (e) { console.warn('backup dir', d, e); }
    }
    throw new Error('sem permissão para gravar o backup');
  }
  async function exists(path, directory) { try { await fs().stat({ path, directory }); return true; } catch (e) { return false; } }

  async function backupOne(p) {
    const directory = await pickDir(), base = ROOT + '/' + p.id;
    const put = async (name, key) => {
      const path = base + '/' + name; if (await exists(path, directory)) return;
      const b = await DB.getBlob(key); if (!b) return;
      await fs().writeFile({ path, data: await U.blobToBase64(b), directory, recursive: true });
    };
    for (const ph of p.photos) await put('foto-' + ph.id + '.jpg', 'p:' + ph.id);
    for (const pl of p.plans) await put('planta-' + pl.id + '.jpg', 'pl:' + pl.id);
    await fs().writeFile({ path: base + '/nome.txt', data: btoa(unescape(encodeURIComponent((p.dados.local || 'Sem nome') + ' – ' + slug(p.dados.local)))), directory, recursive: true });
    await fs().writeFile({ path: base + '/project.json', data: btoa(unescape(encodeURIComponent(JSON.stringify(p)))), directory, recursive: true });
  }

  async function drain() {
    if (running) return; running = true;
    try {
      while (again) { const p = again; again = null; await backupOne(p); ls('ab_last', String(Date.now())); ls('ab_err', ''); }
    } catch (e) { console.error('backup', e); ls('ab_err', String(e.message || e)); }
    running = false; if (again) drain();
  }
  const AB = {
    enabled: ok,
    schedule(p, delay) { if (!ok() || !p) return; again = JSON.parse(JSON.stringify(p)); clearTimeout(timer); timer = setTimeout(drain, delay == null ? 15000 : delay); },
    flush() { clearTimeout(timer); if (again) drain(); },
    async all(list) { for (const p of list) { again = p; await new Promise(r => { const t = setInterval(() => { if (!running && !again) { clearInterval(t); r(); } }, 200); drain(); }); } },
    info() { const t = +ls('ab_last') || 0; return { last: t, err: ls('ab_err') || '', dir: ls('ab_dir') || '' }; },
    where() { const d = ls('ab_dir'); return d === 'EXTERNAL' ? 'Android/data/br.com.myc.vistoriadas/files/' + ROOT : 'Documentos/' + ROOT; },
    // lista as vistorias existentes no backup
    async list() {
      const out = [];
      for (const directory of DIRS) {
        let r; try { r = await fs().readdir({ path: ROOT, directory }); } catch (e) { continue; }
        for (const f of r.files) {
          if (f.type && f.type !== 'directory') continue;
          try { const j = await fs().readFile({ path: ROOT + '/' + f.name + '/project.json', directory, encoding: 'utf8' }); const p = JSON.parse(j.data); if (!out.some(o => o.p.id === p.id)) out.push({ p, directory, folder: ROOT + '/' + f.name }); } catch (e) { }
        }
      }
      return out;
    },
    async readBlob(item, name) {
      const r = await fs().readFile({ path: item.folder + '/' + name, directory: item.directory });
      const bin = atob(r.data), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new Blob([u], { type: 'image/jpeg' });
    },
  };
  window.AB = AB;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') AB.flush(); });
})();
