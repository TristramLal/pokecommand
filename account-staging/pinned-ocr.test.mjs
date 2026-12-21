import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ACCOUNT_OCR_BUNDLE} from './bundle.mjs';
import {OCR_PINS,bundledOcrReader,matchesPinnedOcr,servePinnedOcr} from './pinned-ocr.mjs';
import {pinnedPackageReader} from './ocr-package-source.mjs';

const embedded=process.env.PC_TEST_EMBEDDED_OCR==='1';
const loaderFiles=['tesseract.min.js','worker.min.js'];
const engineFiles=['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz'];
test('signed-in OCR assets match the chosen build and work without a vendor network',async()=>{
 const expected=embedded?[...loaderFiles,...engineFiles]:loaderFiles;
 const unavailable=embedded?[]:engineFiles;
 const fallback=[];
 const reader=bundledOcrReader(ACCOUNT_OCR_BUNDLE,name=>{fallback.push(name);throw Error('source offline')});
 for(const name of expected){
  const response=await servePinnedOcr(new Request('https://fixture.invalid/account-ocr/'+name),reader);
  assert.equal(response.status,200,name);
  assert.equal(response.headers.get('content-type'),name.endsWith('.gz')?'application/gzip':'text/javascript; charset=utf-8');
  assert.equal(response.headers.get('content-length'),String(OCR_PINS[name][0]));
  assert.ok(await matchesPinnedOcr(name,await response.arrayBuffer()),name);
 }
 assert.deepEqual(fallback,[],'available assets must not ask the fallback');
 for(const name of unavailable){
  assert.equal((await servePinnedOcr(new Request('https://fixture.invalid/account-ocr/'+name),reader)).status,503,name);
 }
 assert.equal((await servePinnedOcr(new Request('https://fixture.invalid/account-ocr/tesseract.min.js?other=1'),reader)).status,404);
 assert.deepEqual(fallback,unavailable);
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
test('a transient upstream response gets one pinned retry',async()=>{
 const name='worker.min.js',len=OCR_PINS[name][0],requests=[];
 const valid=await readFile(new URL('./vendor/ocr/'+name,import.meta.url));
 const reader=pinnedPackageReader(async(url,init)=>{
  assert.equal(init.credentials,'omit');
  assert.equal(init.redirect,'error');
  requests.push(url);
  return requests.length===1?new Response(null,{status:503}):new Response(valid);
 });
 const bytes=await reader(name,len);
 assert.ok(await matchesPinnedOcr(name,bytes));
 assert.equal(requests.length,2);
 assert.equal(requests[0],requests[1]);
});
test('persistent upstream faults cannot exceed one additional fetch total',async()=>{
 const name='worker.min.js',len=OCR_PINS[name][0],requests=[];
 const reader=pinnedPackageReader(async(url)=>{requests.push(url);return new Response(null,{status:504});});
 assert.equal(await reader(name,len),null);
 assert.equal(requests.length,3);
 assert.equal(new Set(requests).size,2);
});
test('rate limited and unverified bytes are not retried',async()=>{
 const name='worker.min.js',len=OCR_PINS[name][0],requests=[];
 const reader=pinnedPackageReader(async(url)=>{
  requests.push(url);
  return requests.length===1?new Response(null,{status:429}):new Response(new Uint8Array(len));
 });
 assert.equal(await reader(name,len),null);
 assert.equal(requests.length,2);
 assert.equal(new Set(requests).size,2);
});
