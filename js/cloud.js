/* Sincronização com OneDrive (conta pessoal Microsoft) via Microsoft Graph, pasta do app (approot).
   Estrutura: Vistorias/<id>/project.json + foto-<id>.jpg + planta-<id>.jpg (envio incremental).
   Controle de versão: eTag do project.json. Se a nuvem mudou desde a última sincronização, nada é sobrescrito. */
(function () {
  const CFG = window.CLOUD || {};
  const SCOPES = ['Files.ReadWrite.AppFolder'];
  const G = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
  let pca = null, acct = null, ready = null;

  const enabled = () => !!(CFG.clientId && window.msal);
  function init() {
    if (ready) return ready;
    ready = (async () => {
      if (!enabled()) return false;
      pca = new msal.PublicClientApplication({ auth: { clientId: CFG.clientId, authority: 'https://login.microsoftonline.com/consumers', redirectUri: CFG.redirectUri || new URL('redirect.html', location.href).href }, cache: { cacheLocation: 'localStorage' } });
      await pca.initialize();
      const r = await pca.handleRedirectPromise().catch(() => null);
      acct = (r && r.account) || pca.getAllAccounts()[0] || null; if (acct) pca.setActiveAccount(acct);
      return true;
    })();
    return ready;
  }
  const signedIn = () => !!acct;
  const who = () => acct ? (acct.username || acct.name || '') : '';
  async function login() {
    await init(); const r = await pca.loginPopup({ scopes: SCOPES, prompt: 'select_account' });
    acct = r.account; pca.setActiveAccount(acct); return acct;
  }
  async function logout() { await init(); const a = acct; acct = null; if (a) await pca.logoutPopup({ account: a, postLogoutRedirectUri: new URL('redirect.html', location.href).href }).catch(() => { }); }
  async function token() {
    await init(); if (!acct) throw new Error('não conectado ao OneDrive');
    try { return (await pca.acquireTokenSilent({ scopes: SCOPES, account: acct })).accessToken; }
    catch (e) { return (await pca.acquireTokenPopup({ scopes: SCOPES, account: acct })).accessToken; }
  }
  async function gx(url, opt, retry) {
    opt = opt || {}; const h = Object.assign({ Authorization: 'Bearer ' + await token() }, opt.headers || {});
    const r = await fetch(url, Object.assign({}, opt, { headers: h }));
    if ((r.status === 429 || r.status === 503) && (retry || 0) < 3) { await new Promise(x => setTimeout(x, 1500 * ((retry || 0) + 1))); return gx(url, opt, (retry || 0) + 1); }
    return r;
  }
  const enc = s => s.split('/').map(encodeURIComponent).join('/');
  const P_ = (id, name) => `${G}:/${enc('Vistorias/' + id + (name ? '/' + name : ''))}`;

  async function meta(id) {
    const r = await gx(P_(id, 'project.json') + '?select=id,eTag,lastModifiedDateTime,size');
    if (r.status === 404) return null; if (!r.ok) throw new Error('OneDrive ' + r.status);
    return r.json();
  }
  async function listFiles(id) {
    const r = await gx(P_(id) + ':/children?$select=name,size&$top=999');
    if (r.status === 404) return []; if (!r.ok) throw new Error('OneDrive ' + r.status);
    return (await r.json()).value || [];
  }
  async function listProjects() {
    const out = []; let url = `${G}:/Vistorias:/children?$select=name,folder&$top=200`;
    while (url) { const r = await gx(url); if (r.status === 404) return []; if (!r.ok) throw new Error('OneDrive ' + r.status); const j = await r.json(); (j.value || []).forEach(x => { if (x.folder) out.push(x.name); }); url = j['@odata.nextLink']; }
    return out;
  }
  async function put(id, name, blob, ifMatch) {
    if (blob.size > 3.5 * 1024 * 1024) {
      const s = await gx(P_(id, name) + ':/createUploadSession', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }) });
      if (!s.ok) throw new Error('OneDrive ' + s.status); const { uploadUrl } = await s.json();
      const r = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes 0-${blob.size - 1}/${blob.size}` }, body: blob });
      if (!r.ok) throw new Error('OneDrive upload ' + r.status); return r.json();
    }
    const h = { 'Content-Type': blob.type || 'application/octet-stream' }; if (ifMatch) h['If-Match'] = ifMatch;
    const r = await gx(P_(id, name) + ':/content', { method: 'PUT', headers: h, body: blob });
    if (r.status === 412) { const e = new Error('conflito'); e.conflict = true; throw e; }
    if (!r.ok) throw new Error('OneDrive ' + r.status); return r.json();
  }
  async function getBlob(id, name) { const r = await gx(P_(id, name) + ':/content'); if (!r.ok) throw new Error('OneDrive ' + r.status + ' (' + name + ')'); return r.blob(); }
  async function getProject(id) { return JSON.parse(await (await getBlob(id, 'project.json')).text()); }

  // compara a versão local com a da nuvem: 'none' (não existe na nuvem), 'same', 'remote' (nuvem mudou)
  async function status(p) {
    const m = await meta(p.id); if (!m) return { s: 'none' };
    return { s: p.sync && p.sync.etag === m.eTag ? 'same' : 'remote', m };
  }
  // envia a vistoria. blobGetter(key) devolve o Blob local. Retorna {ok:true} | {conflict:true,m}
  async function push(p, blobGetter, force, onProg) {
    const m = await meta(p.id);
    if (m && !force && !(p.sync && p.sync.etag === m.eTag)) return { conflict: true, m };
    const have = new Map((await listFiles(p.id)).map(x => [x.name, x.size]));
    const items = [...p.photos.map(x => ['foto-' + x.id + '.jpg', 'p:' + x.id]), ...p.plans.map(x => ['planta-' + x.id + '.jpg', 'pl:' + x.id])];
    let n = 0;
    for (const [name, key] of items) {
      if (!have.has(name)) { const b = await blobGetter(key); if (b) await put(p.id, name, b); }
      if (onProg) onProg(++n, items.length);
    }
    const copy = JSON.parse(JSON.stringify(p)); delete copy.sync;
    try { await put(p.id, 'project.json', new Blob([JSON.stringify(copy)], { type: 'application/json' }), force ? null : (m ? m.eTag : null)); }
    catch (e) { if (e.conflict) return { conflict: true, m: await meta(p.id) }; throw e; }
    const m2 = await meta(p.id); p.sync = { etag: m2 ? m2.eTag : '', at: Date.now() };
    return { ok: true };
  }
  window.CL = { enabled, init, signedIn, who, login, logout, status, push, meta, listProjects, getProject, getBlob };
})();
