const V='myc-vistoria-v7';
const FILES=['./','index.html','manifest.webmanifest','css/app.css','js/assets.js','js/tpl.js','js/schema.js','js/db.js','js/annot.js','js/excel.js','js/import.js','js/autobackup.js','js/config.js','js/cloud.js','lib/msal-browser.min.js','js/app.js','lib/exceljs.min.js','lib/pdf.min.js','lib/pdf.worker.min.js','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(res=>{const cp=res.clone();caches.open(V).then(c=>c.put(e.request,cp));return res}).catch(()=>caches.match('index.html'))))});
