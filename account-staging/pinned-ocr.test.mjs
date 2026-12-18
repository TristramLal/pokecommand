import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ACCOUNT_OCR_BUNDLE} from './bundle.mjs';
import {OCR_PINS,bundledOcrReader,matchesPinnedOcr,servePinnedOcr} from './pinned-ocr.mjs';
import {pinnedPackageReader} from './ocr-package-source.mjs';

test('signed-in loader and worker are served without a vendor network request',async()=>{
 const reader=bundledOcrReader(ACCOUNT_OCR_BUNDLE,()=>{throw Error('source offline')});
 for(const name of ['tesseract.min.js','worker.min.js']){
  const response=await servePinnedOcr(new Request('https://fixture.invalid/account-ocr/'+name),reader);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'text/javascript; charset=utf-8');
  assert.ok(await matchesPinnedOcr(name,await response.arrayBuffer()));
 }
 assert.equal((await servePinnedOcr(new Request('https://fixture.invalid/account-ocr/eng.traineddata.gz'),reader)).status,503);
 assert.equal((await servePinnedOcr(new Request('https://fixture.invalid/account-ocr/tesseract.min.js?other=1'),reader)).status,404);
});
test('pinned server fallback rejects corrupt content and sends no account credentials',async()=>{
 const name='worker.min.js',len=OCR_PINS[name][0],requests=[];
 const valid=await readFile(new URL('./vendor/ocr/'+name,import.meta.url));
 const reader=pinnedPackageReader((url,init)=>{
  requests.push(url);
  assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(init.referrerPolicy,'no-referrer');assert.equal(init.headers,undefined);
  return Promise.resolve(new Response(url.startsWith('https://unpkg.com/')?valid:new Uint8Array(len)));
 });
 const result=await reader(name,len);
 assert.ok(await matchesPinnedOcr(name,result));
 assert.deepEqual(requests,['https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js','https://unpkg.com/tesseract.js@5.1.1/dist/worker.min.js']);
 assert.equal(await reader('https://elsewhere.invalid',len),null);
 assert.equal(requests.length,2);
});

test('an OCR model cache rejects unknown assets and revalidates any cached bytes',async()=>{
 const {cacheVerifiedOcrModels}=await import('./ocr-model-cache.mjs');
 const reads=[],puts=[],background=[];
 const model='eng.traineddata.gz',size=OCR_PINS[model][0];
 const cacheStorage={open:async name=>{
  assert.equal(name,'pokecmd-public-ocr-models-v1');
  return {match:async key=>{
   assert.deepEqual([...key.headers],[]);
   assert.equal(key.url,'https://fixture.invalid/__pokecmd_internal_model_cache/'+OCR_PINS[model][1]);
   return new Response(new Uint8Array(size),{headers:{'content-length':String(size)}});
  },put:async(...args)=>puts.push(args)};
 }};
 const read=cacheVerifiedOcrModels(async(name,bytes)=>{reads.push([name,bytes]);return null;},
  'https://fixture.invalid',{cacheStorage,waitUntil:job=>background.push(job)});
 assert.equal(await read('tesseract.min.js',OCR_PINS['tesseract.min.js'][0]),null);
 assert.equal(await read(model,size),null);
 assert.deepEqual(reads,[[model,size]]);
 assert.deepEqual(puts,[]);
 assert.deepEqual(background,[]);
});
test('verified model stays available through a repeat vendor outage', {skip:!process.env.PC_OCR_FIXTURE_DIRECTORY},async()=>{
 const {cacheVerifiedOcrModels}=await import('./ocr-model-cache.mjs');
 const name='eng.traineddata.gz',size=OCR_PINS[name][0];
 const fixture=await readFile(process.env.PC_OCR_FIXTURE_DIRECTORY+'/'+name);
 const pending=[];
 let entry,remote=0;
 const cacheStorage={open:async()=>({match:async()=>entry?.clone(),put:async(_key,res)=>{entry=res.clone();}})};
 const read=cacheVerifiedOcrModels(async()=>++remote===1?fixture:null,'https://fixture.invalid',
  {cacheStorage,waitUntil:job=>pending.push(job)});
 assert.ok(await matchesPinnedOcr(name,await read(name,size)));
 await Promise.all(pending);
 assert.ok(await matchesPinnedOcr(name,await read(name,size)));
 assert.equal(remote,1);
});

test('local scan summary never exports recording names, OCR text, or raw errors',async()=>{
 const vm=await import('node:vm');
 const src=await readFile(new URL('./ocr-startup.js',import.meta.url),'utf8');
 const summary=vm.runInNewContext(src+';bulkAccountScanSummary')([
  {stage:'scan-start',filename:'Personal recording.mov'},
  {stage:'video-metadata',duration:119.7},
  {stage:'frame',seconds:13.1,text:'Private OCR text',parsed:{name:'Account name'}},
  {stage:'video-frame-error',seconds:43.7,error:'Sensitive https://example.test/media'},
  {stage:'ocr-worker-recovery',error:'Token abc'},
  {stage:'surprise secret',seconds:10},
  {stage:'scan-error',filename:'photo',error:'Some raw stack'}
 ]);
 assert.match(summary,/Status: Stopped/);
 assert.match(summary,/Recording length: 120s/);
 assert.match(summary,/Last sampled position: 44s/);
 assert.match(summary,/Text checks: 1/);
 assert.match(summary,/Video read errors: 1/);
 assert.match(summary,/Text-reader errors: 1/);
 assert.doesNotMatch(summary,/Personal|Private OCR|Account name|https|Token|secret|stack/);
});

test('video section rejects invalid times and caps work without resetting original time',async()=>{
 const vm=await import('node:vm');
 const src=await readFile(new URL('./ocr-startup.js',import.meta.url),'utf8');
 const range=vm.runInNewContext(src+';bulkAccountVideoRange');
 assert.equal(JSON.stringify(range(120)),JSON.stringify({start:0,end:120,capped:false}));
 assert.equal(JSON.stringify(range(120,'45','90')),JSON.stringify({start:45,end:90,capped:false}));
 assert.equal(JSON.stringify(range(800,'45,5','')),JSON.stringify({start:45.5,end:405.5,capped:true}));
 for(const [from,to] of [['-5',''],['120',''],['49','48'],['10','130'],['foo','']])assert.throws(()=>range(120,from,to));
});
