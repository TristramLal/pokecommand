import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ACCOUNT_OCR_BUNDLE} from './bundle.mjs';
import {OCR_PINS,bundledOcrReader,matchesPinnedOcr,servePinnedOcr} from './pinned-ocr.mjs';
import {workerStaticOcrReader,staticOcrPrefix} from './static-ocr-source.mjs';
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

test('static OCR binding is bounded to release files and sends no account headers',async()=>{
 const seen=[];
 const name='eng.traineddata.gz',expected=OCR_PINS[name][0];
 const read=workerStaticOcrReader({fetch(req){
  assert.deepEqual([...req.headers],[]);
  seen.push(new URL(req.url).pathname);
  return new Response(new Uint8Array(expected));
 }},(asset,size)=>{assert.equal(asset,name);assert.equal(size,expected);return 'test fallback';});
 assert.equal(await read(name,expected),'test fallback');
 assert.deepEqual(seen,[staticOcrPrefix+name]);
 assert.equal(await read('other-account',expected),null);
 assert.equal(await read(name,expected+1),null);
 assert.equal(seen.length,1);
});
