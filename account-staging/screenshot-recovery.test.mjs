import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const component=readFileSync(new URL('./screenshot-recovery.js',import.meta.url),'utf8');
const base=readFileSync(new URL('../bulk-import.js',import.meta.url),'utf8');
const choose=base.slice(base.indexOf('function bulkChooseCP('),base.indexOf('async function bulkReadCPHeader('));
function fixture(samples=[]){
 let fallback=0;
 const ctx={Uint8ClampedArray,Math,Number,Set,Map,String,AppraisalScanner:{scan:()=>({atk:15,reason:''})},
  BulkVideoAppraisalScanner:{scan:()=>{fallback++;return {atk:15,def:11,hp:13,reason:''}}},
  document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){},putImageData(){},getImageData(){return {data:new Uint8ClampedArray(4)}}})})},
  bulkRecognize:async()=>{const [text,confidence]=samples.shift();return {data:{text,confidence}}}};
 runInNewContext(choose+component,ctx);
 return {ctx,fallback:()=>fallback};
}
test('screenshot rail fallback is used only if original detection failed',()=>{
 const {ctx,fallback}=fixture();
 assert.equal(ctx.accountScreenshotAppraisal({}).atk,15);
 assert.equal(fallback(),0);
 ctx.AppraisalScanner.scan=()=>({reason:'Position mismatch'});
 assert.equal(ctx.accountScreenshotAppraisal({}).def,11);
 assert.equal(fallback(),1);
});
const snap={width:709,height:1536};
test('bright CP accepts agreeing crops and rejects contradictions',async()=>{
 const scan=(samples,possible=null)=>fixture(samples).ctx.accountReadBrightScreenshotCP(snap,possible);
 const good=()=>[['3813',81],['3813',52],['3813',0]];
 assert.equal(await scan(good()),'3813');
 assert.equal(await scan(good(),['3813','3815']),'3813');
 assert.equal(await scan(good(),['3815']),'');
 assert.equal(await scan([['3813',81],['3815',78],['CP3813',94]]),'');
 assert.equal(await scan([['3813',81],['3813',78],['CP3815',94]]),'');
 assert.equal(await scan([['3813',81],['3813',35],['CP3813',94]]),'');
 assert.equal(await scan([['3813',74],['3813',70],['CP3813',94]]),'');
 assert.equal(await scan([['3813',81],['3813',78],['',0]]),'');
});
