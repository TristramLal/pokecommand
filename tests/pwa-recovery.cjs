'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const read=pathName=>fs.readFileSync(path.join(__dirname,'..',pathName),'utf8');
const origin='https://example.test/pokecommand/';
const shell=new Response('app shell');
const script=new Response('cached script');
function worker(fetch){
 const events={},deleted=[];
 const dex=new Response('{"version":1}');
 const art=new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>',{headers:{'Content-Type':'image/svg+xml'}});
 const added=[];
 const backupRuntime=read('index.html').match(/<script src="(\.\/collection-backup\.js\?v=\d+)"><\/script>/)?.[1];

 const cache={
  addAll:async paths=>added.push(...paths),
  match:async req=>{
   if(req==='./index.html')return shell;
   if(req.url===origin+'raid-parties.js?v=8')return script;
   if(req.url===origin+'pokedex-data.json?v=1')return dex;
   if(req.url===origin+'weekend-clone.svg?v=1')return art;
   if(backupRuntime&&added.includes(backupRuntime)&&req.url===new URL(backupRuntime,origin).href)
    return new Response(read('collection-backup.js'),{headers:{'Content-Type':'text/javascript'}});
  }
 };
 const caches={open:async name=>{assert.match(name,/^pc-offline-live-/);return cache},
  keys:async()=>['pc-offline-live-v13114','pc-offline-live-v13113','pc-offline-live-v13112','pc-offline-live-v13109','pc-offline-live-v13108','pc-offline-live-v13107','pc-offline-live-v13106','pc-offline-live-v13105','pc-offline-live-v13104','pc-offline-live-v13103','pc-offline-live-v13102','pc-offline-live-v13101','pc-offline-live-v13100','pc-offline-live-v1399','pc-offline-live-v1398','pc-offline-live-v1397','pc-offline-live-v1396','pc-offline-live-v1395','pc-offline-live-v1394','pc-offline-live-v1393','pc-offline-live-v1392','pc-offline-live-v1391','pc-offline-live-v1390','pc-offline-live-v1389','pc-offline-live-v1388','pc-offline-live-v1387','pc-offline-live-v1386','pc-offline-live-v1385','pc-offline-live-v1384','pc-offline-live-v1383','pc-offline-live-v1382','pc-offline-live-v1381','pc-offline-live-v1380','pc-offline-live-v1379','pc-offline-live-v1378','pc-offline-live-v1377','pc-offline-live-v1376','pc-offline-live-v1375','pc-offline-live-v1374','pc-offline-live-v1373','pc-offline-live-v1372','pc-offline-live-v1371','pc-offline-live-v1370','pc-offline-live-v1369','pc-offline-live-v1368','pc-offline-live-v1367','pc-offline-live-v1366','pc-offline-live-v1365','pc-offline-live-v1364','pc-offline-live-v1363','pc-offline-live-v1362','pc-offline-live-v1361','pc-offline-live-v1360','pc-offline-live-v1359','pc-offline-live-v1358','pc-offline-live-v1357','pc-offline-live-v1356','pc-offline-live-v1330','pokecommand-live-v1330','unrelated'],
  delete:async name=>deleted.push(name)};
 const self={registration:{scope:origin},skipWaiting:async()=>{},clients:{claim:async()=>{}},addEventListener:(type,listener)=>{events[type]=listener}};
 vm.runInNewContext(read('sw.js'),{self,caches,URL,Response,fetch});
 return {
  request:(route,mode='cors')=>{let result;events.fetch({request:{url:origin+route,method:'GET',mode},respondWith:r=>result=r});return result},
  install:async()=>{let complete;events.install({waitUntil:p=>complete=p});await complete;return added},
  activate:async()=>{let complete;events.activate({waitUntil:p=>complete=p});await complete;return deleted}
 };
}
test('offline recovery serves the cached app and assets, never HTML for an unknown asset or Beta path',async()=>{
 const w=worker(()=>Promise.reject(Error('offline')));
 assert.equal(await w.request('?pc-refresh=2','navigate'),shell);
 assert.equal(await w.request('index.html?pc-refresh=2','navigate'),shell);
 assert.equal(await w.request('raid-parties.js?v=8'),script);
 assert.deepEqual(await (await w.request('pokedex-data.json?v=1')).json(),{version:1});
 assert.ok(read('sw.js').includes("'./pokedex-data.json?v=1'"));
 assert.equal((await w.request('not-cached.js')).type,'error');
 assert.equal((await w.request('beta/','navigate')).type,'error');
 assert.equal(w.request('index.html?pc-update-check=2'),undefined);
});
test('retains the previous app for server errors and removes only obsolete app caches after activation',async()=>{
 const unavailable=new Response('not available',{status:503});
 const w=worker(async()=>unavailable);
 assert.equal(await w.request('','navigate'),shell);
 assert.equal(await w.request('unknown.js'),unavailable);
 assert.deepEqual(await w.activate(),['pc-offline-live-v13114','pc-offline-live-v13113','pc-offline-live-v13112','pc-offline-live-v13109','pc-offline-live-v13108','pc-offline-live-v13107','pc-offline-live-v13106','pc-offline-live-v13105','pc-offline-live-v13104','pc-offline-live-v13103','pc-offline-live-v13102','pc-offline-live-v13101','pc-offline-live-v13100','pc-offline-live-v1399','pc-offline-live-v1398','pc-offline-live-v1397','pc-offline-live-v1396','pc-offline-live-v1395','pc-offline-live-v1394','pc-offline-live-v1393','pc-offline-live-v1392','pc-offline-live-v1391','pc-offline-live-v1390','pc-offline-live-v1389','pc-offline-live-v1388','pc-offline-live-v1387','pc-offline-live-v1386','pc-offline-live-v1385','pc-offline-live-v1384','pc-offline-live-v1383','pc-offline-live-v1382','pc-offline-live-v1381','pc-offline-live-v1380','pc-offline-live-v1379','pc-offline-live-v1378','pc-offline-live-v1377','pc-offline-live-v1376','pc-offline-live-v1375','pc-offline-live-v1374','pc-offline-live-v1373','pc-offline-live-v1372','pc-offline-live-v1371','pc-offline-live-v1370','pc-offline-live-v1369','pc-offline-live-v1368','pc-offline-live-v1367','pc-offline-live-v1366','pc-offline-live-v1365','pc-offline-live-v1364','pc-offline-live-v1363','pc-offline-live-v1362','pc-offline-live-v1361','pc-offline-live-v1360','pc-offline-live-v1359','pc-offline-live-v1358','pc-offline-live-v1357','pc-offline-live-v1356','pc-offline-live-v1330','pokecommand-live-v1330']);
});
test('install caches the official weekend poster and event script for a cold offline reopen',async()=>{
 const w=worker(()=>Promise.reject(Error('offline')));
 const installed=await w.install();
 assert.ok(installed.includes('./index.html'));
 assert.ok(installed.includes('./raid-schedule.js?v=1361'),'The official event must not depend on the community feed offline');
 assert.ok(installed.includes('./weekend-clone.svg?v=1'),'Poster must be precached with the shell');
 const response=await w.request('weekend-clone.svg?v=1');
 assert.equal(response.headers.get('content-type'),'image/svg+xml');
 assert.match(await response.text(),/^<svg/);
 assert.equal((await w.request('weekend-clone.svg?v=2')).type,'error','An unknown poster version must not silently return cached HTML');
});
test('the installed app can protect and reopen a sample collection with no network',async()=>{
 const w=worker(()=>Promise.reject(Error('offline')));
 const backupScript=read('index.html').match(/<script src="(\.\/collection-backup\.js\?v=\d+)"><\/script>/)?.[1];
 assert.ok(backupScript,'The live shell must load a versioned backup script');
 assert.ok((await w.install()).includes(backupScript),'The installed cache must contain the live shell’s exact backup script');
 const response=await w.request(backupScript.slice(2));
 assert.equal(response.headers.get('content-type'),'text/javascript');
 const browser={crypto:webcrypto,Blob,Uint8Array,TextEncoder,TextDecoder};
 vm.runInNewContext(await response.text(),browser);
 const api=browser.CollectionBackup;
 const plain=JSON.stringify({pokemon:[{id:'offline-sample',name:'Eevee'}],hunts:[],community:[]});
 const key='Local test password only';
 const copy=await api.formatDownload(new Blob([plain]),{password:key},'offline-sample');
 assert.equal(copy.name,'offline-sample.pcbackup');
 assert.equal(await api.protectedKind(copy.file),1);
 assert.equal(await (await api.unprotect(copy.file,key)).text(),plain);
});
test('Update leaves Cache Storage alone and checks for a real network response in both builds',()=>{
 for(const file of ['index.html','beta/index.html']){
  const source=read(file);
  assert.doesNotMatch(source,/caches\.delete/);
  assert.match(source,/pc-update-check/);
  assert.match(source,/navigator\.onLine===false/);
 }
 // The previous release's Update only deleted keys beginning with this prefix.
 assert.doesNotMatch(read('sw.js').match(/const CACHE='([^']+)'/)[1],/^pokecommand-/);
});

test('installs the new icon without changing launch identity',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest'));
 for(const k of ['id','start_url','scope'])assert.equal(manifest[k],'./');
 const assets=new Set();
 const verifyPNG=(file,size)=>{
  const b=fs.readFileSync(path.join(__dirname,'..',file));
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(b.readUInt32BE(16),size);
  assert.equal(b.readUInt32BE(20),size);
  assert.equal(b[25],2,'Opaque RGB for launcher masks');
  assets.add('./'+file);
 };
 verifyPNG('icon-180.png',180);
 verifyPNG('icon-192.png',192);
 verifyPNG('icon-512.png',512);
 assert.ok(manifest.icons.some(i=>i.src==='./icon-512.png'&&i.sizes==='512x512'&&i.purpose.includes('maskable')));
 for(const i of manifest.icons)assets.add(i.src);
 for(const asset of assets)assert.ok(read('sw.js').includes("'"+asset+"'"),asset);
 assert.match(read('index.html'),/rel="apple-touch-icon" sizes="180x180" href="icon-180.png"/);
 assert.match(read('beta/index.html'),/rel="apple-touch-icon" sizes="180x180" href="\.\.\/icon-180.png"/);
});

test('production backup is opt-in and Beta has no production endpoint',()=>{
 assert.match(read('index.html'),/const privateCloudEndpoint='https:\/\/pokecommand-collection-backup\.tristram-b30\.workers\.dev\/v1\/pokemon'/);
 assert.match(read('beta/index.html'),/const privateCloudEndpoint=''/);
 for(const f of ['cloud-backup-core.js?v=1','cloud-backup-ui.js?v=3'])assert.ok(read('sw.js').includes(f),f);
});
test('live cross-device sign-in is an optional link in Settings, without a shared opener or a referrer',()=>{
 const source=read('index.html');
 const entry=source.match(/function optionalAccountEntry\(\)\{([^]*?)\n\}/)?.[1];
 assert.ok(entry);
 assert.match(entry,/separate collection and won’t move or replace anything saved here/);
 assert.match(entry,/use your invited email and enter the code/);
 assert.match(entry,/New accounts start empty/);
 assert.match(entry,/Use the same email on another device/);
 assert.doesNotMatch(entry,/[a-z0-9._%+-]+(?:@|%40)[a-z0-9.-]+\.[a-z]{2,}/i,'Invite UI must not embed a personal address');
 assert.match(entry,/Sign in to sync \(invite only\)/);
 assert.match(entry,/href="https:\/\/pokecommand-invite-account-beta\.tristram-b30\.workers\.dev\/" target="_blank" rel="noopener noreferrer"/);
 assert.match(source,/function settings\(\)\{modal\('Settings & backups',optionalAccountEntry\(\)\+/);
 assert.equal(source.split('pokecommand-invite-account-beta.tristram-b30.workers.dev').length,3);
 assert.match(source,/frame\.setAttribute\('sandbox',''\)/);
 assert.match(source,/frame\.src=account\.origin\+'\/regular-app-profile-check'/);
 assert.match(source,/if\(!trigger\|\|!dialog\?\.open\|\|Date\.now\(\)>=regularAccountCheckDeadline\)return/);
 assert.doesNotMatch(source.match(/function mountRegularAccountCheck\(\)\{[^]*?\n\}/)?.[0]??'',/fetch\(|postMessage|localStorage/);
 assert.doesNotMatch(read('sw.js'),/pokecommand-invite-account-beta/);
});

test('every local shell, icon and first-party runtime uses its exact cache URL',async()=>{
 const installed=await worker(()=>Promise.reject(Error('offline'))).install();
 const urls=new Set(installed.map(asset=>new URL(asset,origin).href));
 assert.equal(urls.size,installed.length,'Cache URLs should be unique');
 for(const asset of urls){
  const parsed=new URL(asset);
  assert.equal(parsed.origin,new URL(origin).origin,'Install must not depend on a third-party endpoint');
  assert.ok(parsed.pathname.startsWith('/pokecommand/'),'App assets stay inside the service worker scope');
  const relative=decodeURIComponent(parsed.pathname.slice('/pokecommand/'.length))||'index.html';
  const file=path.join(__dirname,'..',relative);
  assert.ok(fs.statSync(file).isFile()&&fs.statSync(file).size>0,'Missing checked-in cache asset '+relative);
 }
 const html=read('index.html');
 const local=ref=>{
  const u=new URL(ref,origin);
  return u.origin===new URL(origin).origin;
 };
 const dependencies=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map(x=>x[1]).filter(local);
 dependencies.push(...[...html.matchAll(/<link\b[^>]*\bhref="([^"]+)"/gi)].map(x=>x[1]).filter(local));
 dependencies.push(...JSON.parse(read('manifest.webmanifest')).icons.map(icon=>icon.src));
 dependencies.push(html.match(/<meta name="pokecommand-clone-art" content="([^"]+)"/)?.[1]);
 assert.ok(dependencies.length>=14,'The fixture should exercise real shell dependencies');
 for(const dependency of dependencies){
  assert.ok(dependency,'Expected a nonempty shell asset path');
  assert.ok(urls.has(new URL(dependency,origin).href),'Offline cache omits or versions differently: '+dependency);
 }
});

test('an incomplete install never takes control or removes the last working cache',async()=>{
 const events={},removed=[];
 let available=false,skipWaiting=0,claims=0;
 const self={registration:{scope:origin},addEventListener:(kind,handler)=>{events[kind]=handler},
  skipWaiting:async()=>{skipWaiting++},clients:{claim:async()=>{claims++}}};
 const caches={
  open:async()=>({addAll:async(paths)=>{
   assert.ok(paths.some(p=>p.endsWith('index.html')));
   if(!available)throw Error('Temporary install failure: one asset unavailable');
  }}),
  keys:async()=>['pc-offline-live-previous','unrelated'],
  delete:async key=>{removed.push(key)},
 };
 vm.runInNewContext(read('sw.js'),{self,caches,URL,Response});
 const dispatch=async kind=>{
  let pending;
  events[kind]({waitUntil:promise=>{pending=promise}});
  return pending;
 };
 await assert.rejects(dispatch('install'),/one asset unavailable/);
 assert.equal(skipWaiting,0,'Stay on the working version if any required asset fails to cache');
 assert.equal(claims,0);
 assert.deepEqual(removed,[]);
 available=true;
 await dispatch('install');
 assert.equal(skipWaiting,1,'A complete retry is allowed to activate');
 assert.deepEqual(removed,[],'Installation does not delete any previous cache');
 await dispatch('activate');
 assert.deepEqual(removed,['pc-offline-live-previous']);
 assert.equal(claims,1);
});
