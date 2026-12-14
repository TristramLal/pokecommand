'use strict';
const CACHE='pokecommand-iphone-rehearsal-shell-v1';
const scope=new URL(self.registration.scope);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./index.html','./test.js','./manifest.webmanifest'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 event.respondWith(fetch(event.request).then(r=>r.status>=500?fallback(event.request,r):r,()=>fallback(event.request)));
});
async function fallback(req,original){
 const c=await caches.open(CACHE);
 return await c.match(req)||((req.mode==='navigate')?await c.match('./index.html'):undefined)||original||Response.error();
}
