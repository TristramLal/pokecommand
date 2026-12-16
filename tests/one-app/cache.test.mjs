import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const shipped=await readFile(new URL('../../sw.js',import.meta.url),'utf-8');
const origin='https://fixture-pokecommand.example.invalid',shell='old fixture shell: local collection view only';
function testWorker({network}){
 const fns=new Map(),writes=[],existing=new Map([['./index.html',new Response(shell)]]);
 const bucket={match:async k=>existing.get(typeof k==='string'?k:k.url)?.clone(),
  addAll:async assets=>{writes.push(...assets);},put:async (...args)=>{writes.push(...args);}};
 const self={registration:{scope:origin+'/pokecommand/'},addEventListener:(type,fun)=>fns.set(type,fun),skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 const context={self,caches:{open:async()=>bucket,keys:async()=>[],delete:async()=>{}},URL,Response,fetch:network};
 vm.runInNewContext(shipped,context,{filename:'shipped-sw.js'});
 return {writes,request(path,{method='GET',mode='navigate'}={}){
  let response;fns.get('fetch')({request:{url:new URL(path,origin).href,method,mode},respondWith:value=>{response=value;}});
  return response;
 },async install(){let p;fns.get('install')({waitUntil:v=>p=v});await p;}};
}
test('installed app shell remains available offline or on server error, even with a callback-like root query',async()=>{
 for(const network of [()=>Promise.reject(Error('offline')),async()=>new Response('down',{status:503})]){
  const w=testWorker({network});
  const r=await w.request('/pokecommand/?return=sample-only');
  assert.equal(await r.text(),shell);
  assert.deepEqual(w.writes,[]);
 }
});
test('uncached account callback and private account route never receive the cached collection shell',async()=>{
 for(const path of ['/pokecommand/account-return?code=fictional','/pokecommand/v1/friends']){
  const w=testWorker({network:()=>Promise.reject(Error('offline'))});
  assert.equal((await w.request(path)).type,'error');
  assert.deepEqual(w.writes,[]);
 }
});
test('exchange posts and off-origin sign-in are outside the shipped service-worker cache path',()=>{
 const w=testWorker({network:()=>Promise.reject(Error('must not be invoked'))});
 assert.equal(w.request('/pokecommand/v1/redeem',{method:'POST',mode:'cors'}),undefined);
 assert.equal(w.request('https://fixture-provider.example.invalid/authorize'),undefined);
});
test('install list contains public assets only and later network account responses are not cached',async()=>{
 const w=testWorker({network:async()=>new Response('fictional private output',{headers:{'cache-control':'private, no-store'}})});
 await w.install();const assetCount=w.writes.length;
 assert.ok(assetCount>0);
 assert.ok(!w.writes.some(path=>/account-return|friends|redeem|token|session/i.test(path)));
 assert.equal(await (await w.request('/pokecommand/v1/friends',{mode:'cors'})).text(),'fictional private output');
 assert.equal(w.writes.length,assetCount);
});
