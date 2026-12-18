import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {pinnedPackageReader} from './ocr-package-source.mjs';
import {OCR_PINS} from './pinned-ocr.mjs';
const name='worker.min.js', size=OCR_PINS[name][0];
const valid=readFileSync(new URL('./vendor/ocr/worker.min.js',import.meta.url));
const isPrimary=url=>url.startsWith('https://cdn.jsdelivr.net/npm/');
test('fast valid primary only makes one anonymous request',async()=>{
 const calls=[];
 const read=pinnedPackageReader(async(url,opts)=>{
  calls.push(url); assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.headers,undefined);
  return new Response(valid);
 },{hedgeMs:100,budgetMs:400});
 assert.deepEqual(Buffer.from(await read(name,size)),valid);
 assert.equal(calls.length,1);
 assert.equal(await read(name,size-1),null);
 assert.equal(calls.length,1);
});
test('backup wins when primary stalls, cancelling the slow fetch',async()=>{
 let aborted=false;
 const read=pinnedPackageReader(async(url,{signal})=>{
  if(!isPrimary(url))return new Response(valid);
  return await new Promise((_r,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(new Error('aborted'))},{once:true}));
 },{hedgeMs:5,budgetMs:300});
 assert.deepEqual(Buffer.from(await read(name,size)),valid);
 assert.equal(aborted,true);
});
test('bad hashes or redirects cannot win or reach the app',async()=>{
 const corrupt=Buffer.from(valid);corrupt[0]^=0xff;
 const read=pinnedPackageReader(async(url)=>isPrimary(url)?new Response(corrupt):Response.redirect('https://example.test'),
  {hedgeMs:5,budgetMs:300});
 assert.equal(await read(name,size),null);
});
test('two stalled sources still time out cleanly',async()=>{
 let aborted=0;
 const read=pinnedPackageReader(async(_url,{signal})=>await new Promise((_r,reject)=>signal.addEventListener('abort',()=>{aborted++;reject(new Error('aborted'))},{once:true})),
  {hedgeMs:5,budgetMs:20});
 assert.equal(await read(name,size),null);
 assert.equal(aborted,2);
});
