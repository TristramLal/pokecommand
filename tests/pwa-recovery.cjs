'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=pathName=>fs.readFileSync(path.join(__dirname,'..',pathName),'utf8');
const origin='https://example.test/pokecommand/';
const shell=new Response('app shell');
const script=new Response('cached script');
function worker(fetch){
 const events={},deleted=[];
 const cache={match:async req=>req==='./index.html'?shell:req.url===origin+'raid-parties.js?v=5'?script:undefined};
 const caches={open:async name=>{assert.match(name,/^pc-offline-live-/);return cache},
  keys:async()=>['pc-offline-live-v1341','pc-offline-live-v1330','pokecommand-live-v1330','unrelated'],
  delete:async name=>deleted.push(name)};
 const self={registration:{scope:origin},clients:{claim:async()=>{}},addEventListener:(type,listener)=>{events[type]=listener}};
 vm.runInNewContext(read('sw.js'),{self,caches,URL,Response,fetch});
 return {
  request:(route,mode='cors')=>{let result;events.fetch({request:{url:origin+route,method:'GET',mode},respondWith:r=>result=r});return result},
  activate:async()=>{let complete;events.activate({waitUntil:p=>complete=p});await complete;return deleted}
 };
}
test('offline recovery serves the cached app and assets, never HTML for an unknown asset or Beta path',async()=>{
 const w=worker(()=>Promise.reject(Error('offline')));
 assert.equal(await w.request('?pc-refresh=2','navigate'),shell);
 assert.equal(await w.request('index.html?pc-refresh=2','navigate'),shell);
 assert.equal(await w.request('raid-parties.js?v=5'),script);
 assert.equal((await w.request('not-cached.js')).type,'error');
 assert.equal((await w.request('beta/','navigate')).type,'error');
 assert.equal(w.request('index.html?pc-update-check=2'),undefined);
});
test('retains the previous app for server errors and removes only obsolete app caches after activation',async()=>{
 const unavailable=new Response('not available',{status:503});
 const w=worker(async()=>unavailable);
 assert.equal(await w.request('','navigate'),shell);
 assert.equal(await w.request('unknown.js'),unavailable);
 assert.deepEqual(await w.activate(),['pc-offline-live-v1330','pokecommand-live-v1330']);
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
