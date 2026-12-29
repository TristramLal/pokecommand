// Keep the new cache outside the prefix older Update buttons used to clear.
const CACHE='pc-offline-live-v13118-raids1362-solo2';
const ASSETS=['./','./index.html','./manifest.webmanifest','./icon.svg?v=2','./icon-180.png','./icon-192.png','./icon-512.png','./bulk-import.js?v=136','./appraisal-scanner.js?v=130','./raid-schedule.js?v=1362','./collection-backup.js?v=9','./cloud-backup-core.js?v=1','./cloud-backup-ui.js?v=3','./raid-parties.js?v=10','./raid-movesets.js?v=7','./pokemon-art-index.js?v=1','./pokemon-artwork.js?v=2','./pokedex.js?v=4','./pokedex.css?v=2','./infographics.js?v=6','./pokedex-data.json?v=1','./weekend-clone.svg?v=1'];
const scope=new URL(self.registration.scope);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(
 caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(
  k.startsWith('pc-offline-live-')||k.startsWith('pokecommand-live-')||k==='pokecommand-20261119-v68'
 )).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',e=>{
 const {request}=e,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==scope.origin||url.searchParams.has('pc-update-check'))return;
 const appPage=request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===scope.pathname+'index.html');
 const fallback=async response=>{
  const cache=await caches.open(CACHE);
  const cached=await cache.match(request);
  return cached||(appPage?await cache.match('./index.html'):undefined)||response||Response.error();
 };
 e.respondWith(fetch(request).then(
  response=>response.status>=500?fallback(response):response,
  ()=>fallback()
 ));
});
