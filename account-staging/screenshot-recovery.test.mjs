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

test('signed-in screenshot reader abandons a replaced or closed draft and releases decoded pixels',async()=>{
 for(const point of ['decode','load','reference','regions','resolve']){
  for(const interruption of ['replacement','close']){
   let unblock,stageDone,closeCount=0,calls=[],currentStatus={textContent:'',isConnected:true,closest:()=>dialog},dialog={open:true};
   const arrival=new Promise(resolve=>stageDone=resolve),gate=new Promise(resolve=>unblock=resolve);
   const pause=async(name,value)=>{calls.push(name);if(name===point){stageDone();await gate}return value};
   const file={name:'synthetic-old.jpg'},draft={file},replacement={file:{name:'synthetic-new.jpg'}};
   const bitmap={width:709,height:1536},canvas={width:0,height:0,getContext:()=>({drawImage(){}})};
   const bars={atk:15,def:11,hp:13,needsReview:false};
   const {ctx}=fixture();Object.assign(ctx,{
    appraisalDraft:draft,accountReaderCheckPending:false,
    document:{getElementById:()=>currentStatus,createElement:()=>canvas},
    bulkDecodeScreenshot:()=>pause('decode',bitmap),bulkScanCanvasSize:()=>({width:709,height:1536}),
    bulkReleaseDecodedBitmap:value=>{if(value===bitmap)closeCount++},
    bulkSafeScreenshotAppraisal:()=>bars,bulkScreenshotBars:x=>x,
    bulkLoadOCR:()=>pause('load'),bulkEnsureReferences:()=>pause('reference'),
    bulkOCRRegions:()=>pause('regions',[{text:'CP 3813'}]),
    bulkResolveFields:()=>pause('resolve',{name:'Zekrom',cp:'3813',currentHP:'168'})
   });
   const pending=ctx.accountRecogniseAppraisal();await arrival;
   const before=structuredClone(replacement),statusBefore=currentStatus.textContent;
   if(interruption==='replacement'){ctx.appraisalDraft=replacement;currentStatus.isConnected=false}
   else dialog.open=false;
   unblock();await pending;
   assert.deepEqual(replacement,before,point+' '+interruption);
   assert.equal(draft.name,undefined,point+' '+interruption);
   assert.equal(draft.reading,false);
   assert.equal(currentStatus.textContent,statusBefore);
   assert.equal(closeCount,1);
   assert.equal(canvas.width,0);assert.equal(canvas.height,0);
   const order=['decode','load','reference','regions','resolve'];
   assert.deepEqual(calls,order.slice(0,order.indexOf(point)+1));
  }
 }
});

test('single appraisal preview releases object URLs on replacement, review and close while preserving the selected original for review',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const declared=html.slice(html.indexOf('let appraisalDraft=null'),html.indexOf('function recordingGuide('));
 const controls=html.slice(html.indexOf('function importAppraisal('),html.indexOf('async function readAppraisalBarsLegacy('));
 const review=html.split('\n').find(x=>x.startsWith('function openAppraisalReview('));
 let serial=0,freed=[],listeners=new Set(),selected=null,reviewFile=null;
 const image={dataset:{},style:{}},status={textContent:''};
 const dialog={open:false,innerHTML:'',showModal(){this.open=true},addEventListener(type,cb){assert.equal(type,'close');listeners.add(cb)}};
 const form={querySelector:()=>({})};
 const ctx={
  URL:{createObjectURL(file){selected=file;return 'blob:fixture-'+(++serial)},revokeObjectURL:url=>freed.push(url)},
  document:{getElementById:id=>({modal:dialog,appraisalPreview:image,appraisalStatus:status,editform:form})[id]},
  field:()=>'',modal:()=>{reviewFile=runInNewContext('appraisalDraft.file',ctx)},mountScanFormPicker(){},alert(){assert.fail('unexpected alert')}
 };
 runInNewContext(declared+controls+review,ctx);
 const pick=file=>ctx.previewAppraisal({files:[file]});
 const first={type:'image/png',name:'synthetic-a.png'},second={type:'image/png',name:'synthetic-b.png'};
 ctx.importAppraisal();pick(first);pick(second);
 assert.deepEqual(freed,['blob:fixture-1']);assert.equal(selected,second);
 ctx.openAppraisalReview();assert.deepEqual(freed,['blob:fixture-1','blob:fixture-2']);
 assert.equal(reviewFile,second,'Review still owns exact photo bytes');
 assert.equal(runInNewContext('appraisalDraft.file',ctx),second);
 dialog.open=false;for(const fn of listeners)fn({currentTarget:dialog});
 assert.equal(runInNewContext('appraisalDraft',ctx),null);
 ctx.importAppraisal();pick(first);assert.equal(listeners.size,1,'duplicate modal opens do not accumulate listeners');
 // Delayed close event from a prior dialog must not revoke the new URL.
 for(const fn of listeners)fn({currentTarget:dialog});
 assert.deepEqual(freed,['blob:fixture-1','blob:fixture-2']);assert.equal(runInNewContext('appraisalDraft.file',ctx),first);
 dialog.open=false;for(const fn of listeners)fn({currentTarget:dialog});
 assert.deepEqual(freed,['blob:fixture-1','blob:fixture-2','blob:fixture-3']);assert.equal(runInNewContext('appraisalDraft',ctx),null);
});
