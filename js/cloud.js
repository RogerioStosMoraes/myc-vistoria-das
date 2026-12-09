/* Sincronização com OneDrive (conta pessoal Microsoft) via Microsoft Graph, pasta do app (approot).
   Estrutura: Vistorias/<id>/project.json + foto-<id>.jpg + planta-<id>.jpg (envio incremental).
   Controle de versão: eTag do project.json. Se a nuvem mudou desde a última sincronização, nada é sobrescrito. */
(function () {
  const CFG = window.CLOUD || {};
  const SCOPES = ['Files.ReadWrite.AppFolder'];
  const G = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
  let pca = null, acct = null, ready = null;
  // ---- Android (Capacitor): login por código de dispositivo (sem redirecionamento), requisições de login via HTTP nativo ----
  const isNative = () => !!(window.U && U.native && U.native());
  const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
  const NSCOPE = 'Files.ReadWrite.AppFolder offline_access openid profile';
  const tok = () => { try { return JSON.parse(localStorage.getItem('cl_tok') || 'null'); } catch (e) { return null; } };
  const setTok = t => { try { t ? localStorage.setItem('cl_tok', JSON.stringify(t)) : localStorage.removeItem('cl_tok'); } catch (e) { } };
  async function authPost(path, data) {
    const H = U.plugin('CapacitorHttp');
    const r = await H.request({ url: AUTH + path, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data });
    return { status: r.status, j: typeof r.data === 'string' ? JSON.parse(r.data) : r.data };
  }
  function claims(idt) { try { return JSON.parse(decodeURIComponent(escape(atob(idt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return {}; } }
  function saveTokens(j, prev) {
    const cl = j.id_token ? claims(j.id_token) : {};
    setTok({ access: j.access_token, refresh: j.refresh_token || (prev && prev.refresh), exp: Date.now() + (j.expires_in || 3600) * 1000, name: cl.preferred_username || cl.email || cl.name || (prev && prev.name) || '' });
  }
  async function nativeLogin(onCode, ctl) {
    const d = await authPost('devicecode', { client_id: CFG.clientId, scope: NSCOPE });
    if (d.status !== 200) throw new Error((d.j && (d.j.error_description || d.j.error)) || 'falha ao iniciar o login');
    onCode({ code: d.j.user_code, url: d.j.verification_uri || 'https://microsoft.com/link' });
    const end = Date.now() + (d.j.expires_in || 900) * 1000; let wait = (d.j.interval || 5) * 1000, fails = 0;
    // espera o intervalo, mas acorda na hora se o app voltar ao primeiro plano ou o usuário tocar em "Já entrei"
    const sleep = ms => new Promise(r => { const f = () => { if (!document.hidden) { clean(); r(); } }; const tm = setTimeout(() => { clean(); r(); }, ms); const clean = () => { clearTimeout(tm); document.removeEventListener('visibilitychange', f); if (ctl) ctl.poke = null; }; document.addEventListener('visibilitychange', f); if (ctl) ctl.poke = () => { clean(); r(); }; });
    while (Date.now() < end) {
      await sleep(wait); if (ctl && ctl.cancelled) throw new Error('cancelado');
      let t; try { t = await authPost('token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: CFG.clientId, device_code: d.j.device_code }); fails = 0; }
      catch (er) { if (++fails > 20) throw er; continue; }
      if (t.status === 200) { saveTokens(t.j); return true; }
      const e = t.j && t.j.error; if (e === 'slow_down') wait += 5000; else if (e !== 'authorization_pending') throw new Error((t.j && (t.j.error_description || t.j.error)) || 'falha no login');
    }
    throw new Error('o código expirou, tente de novo');
  }
  async function nativeToken() {
    const t = tok(); if (!t) throw new Error('não conectado ao OneDrive');
    if (t.exp > Date.now() + 90000) return t.access;
    const r = await authPost('token', { grant_type: 'refresh_token', client_id: CFG.clientId, refresh_token: t.refresh, scope: NSCOPE });
    if (r.status !== 200) { setTok(null); throw new Error('sessão do OneDrive expirou, entre de novo'); }
    saveTokens(r.j, t); return tok().access;
  }

  const enabled = () => !!(CFG.clientId && (isNative() || window.msal));
  function init() {
    if (ready) return ready;
    ready = (async () => {
      if (!enabled()) return false;
      if (isNative()) return true;
      pca = new msal.PublicClientApplication({ auth: { clientId: CFG.clientId, authority: 'https://login.microsoftonline.com/consumers', redirectUri: CFG.redirectUri || new URL('redirect.html', location.href).href }, cache: { cacheLocation: 'localStorage' } });
      await pca.initialize();
      const r = await pca.handleRedirectPromise().catch(() => null);
      acct = (r && r.account) || pca.getAllAccounts()[0] || null; if (acct) pca.setActiveAccount(acct);
      return true;
    })();
    return ready;
  }
  const signedIn = () => isNative() ? !!tok() : !!acct;
  const who = () => isNative() ? ((tok() || {}).name || 'conta Microsoft') : (acct ? (acct.username || acct.name || '') : '');
  async function login(onCode, ctl) {
    await init(); if (isNative()) return nativeLogin(onCode, ctl); const r = await pca.loginPopup({ scopes: SCOPES, prompt: 'select_account' });
    acct = r.account; pca.setActiveAccount(acct); return acct;
  }
  async function logout() { await init(); if (isNative()) { setTok(null); return; } const a = acct; acct = null; if (a) await pca.logoutPopup({ account: a, postLogoutRedirectUri: new URL('redirect.html', location.href).href }).catch(() => { }); }
  async function token() {
    await init(); if (isNative()) return nativeToken(); if (!acct) throw new Error('não conectado ao OneDrive');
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
