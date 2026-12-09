/* Armazenamento local (IndexedDB) + utilitários de imagem */
(function () {
  const DB_NAME = 'myc-vistoria', VER = 1;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  const DB = {
    putProject: p => tx('projects', 'readwrite', s => s.put(p)),
    getProject: id => tx('projects', 'readonly', s => s.get(id)),
    listProjects: () => tx('projects', 'readonly', s => s.getAll()),
    delProject: id => tx('projects', 'readwrite', s => s.delete(id)),
    putBlob: (id, blob) => tx('blobs', 'readwrite', s => s.put(blob, id)),
    getBlob: id => tx('blobs', 'readonly', s => s.get(id)),
    delBlob: id => tx('blobs', 'readwrite', s => s.delete(id)),
  };
  window.DB = DB;

  // ---- imagens ----
  const U = {};
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  U.loadImg = blobOrUrl => new Promise((res, rej) => {
    const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    const im = new Image();
    im.onload = () => { res(im); };
    im.onerror = () => rej(new Error('Imagem inválida'));
    im.src = url;
  });
  U.canvasToBlob = (cv, type = 'image/jpeg', q = 0.86) => new Promise(r => cv.toBlob(r, type, q));
  // Reduz imagem para no máx. `max` px no maior lado. Respeita orientação EXIF (createImageBitmap).
  U.resizeBlob = async (blob, max = 1800, q = 0.86) => {
    let bmp;
    try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch (e) { bmp = await U.loadImg(blob); }
    const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, max / Math.max(w0, h0));
    const cv = document.createElement('canvas');
    cv.width = Math.round(w0 * k); cv.height = Math.round(h0 * k);
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(bmp, 0, 0, cv.width, cv.height);
    return { blob: await U.canvasToBlob(cv, 'image/jpeg', q), w: cv.width, h: cv.height };
  };
  U.blobToDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  U.dataURLToBlob = async u => (await fetch(u)).blob();
  U.blobToBase64 = async b => (await U.blobToDataURL(b)).split(',')[1];
  // acesso aos plugins nativos do Capacitor (o objeto global injetado não tem registerPlugin em todas as versões)
  U.plugin = name => { const C = window.Capacitor || {}; const p = C.Plugins && C.Plugins[name]; if (p) return p; if (typeof C.registerPlugin === 'function') return C.registerPlugin(name); throw new Error('plugin nativo indisponível: ' + name); };
  U.native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  // No app Android (Capacitor) salva em cache e abre a folha de compartilhar; no navegador baixa normalmente.
  U.download = async (blob, name) => {
    if (U.native()) {
      const FS = U.plugin('Filesystem'), SH = U.plugin('Share');
      const r = await FS.writeFile({ path: name, data: await U.blobToBase64(blob), directory: 'CACHE' });
      await SH.share({ title: name, url: r.uri, dialogTitle: 'Salvar / enviar ' + name });
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  };
  U.share = async (blob, name, mime) => {
    if (U.native()) { await U.download(blob, name); return true; }
    const f = new File([blob], name, { type: mime || blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return true; }
    return false;
  };
  U.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.fmtDate = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  window.U = U;
})();
