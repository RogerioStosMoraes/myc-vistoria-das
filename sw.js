const V='myc-vistoria-v11';
const FILES=['./','index.html','manifest.webmanifest','css/app.css','js/assets.js','js/tpl.js','js/schema.js','js/db.js','js/annot.js','js/excel.js','js/import.js','js/autobackup.js','js/config.js','js/cloud.js','lib/msal-browser.min.js','js/app.js','lib/exceljs.min.js','lib/pdf.min.js','lib/pdf.worker.min.js','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  // rede primeiro (com limite de 3 s) para sempre pegar a versão nova; se estiver offline/lento, usa o cache
  e.respondWith((async()=>{
    const c=await caches.open(V);
    try{
      const res=await Promise.race([fetch(e.request),new Promise((_,rej)=>setTimeout(()=>rej(new Error('lento')),3000))]);
      if(res&&res.ok)c.put(e.request,res.clone());
      return res;
    }catch(err){
      return (await c.match(e.request,{ignoreSearch:true}))||(await c.match('index.html'));
    }
  })());
});
