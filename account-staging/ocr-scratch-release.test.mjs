import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {ASSETS} from './bundle.mjs';
const script=ASSETS['/bulk-import.js'];
function harness(){
 const canvases=[],logs=[],button={disabled:false};
 const document={getElementById:()=>button,createElement(name){
  assert.equal(name,'canvas');
  const canvas={width:300,height:150,getContext:()=>({fillRect(){},drawImage(){},putImageData(){},getImageData:()=>({data:new Uint8ClampedArray(4)}),createImageData:()=>({data:new Uint8ClampedArray(4)})})};
  canvases.push(canvas);return canvas;
 }};
 const ctx=vm.createContext({document});vm.runInContext(script,ctx);
 Object.assign(ctx,{bulkLog:(stage,detail)=>logs.push([stage,detail])});
 const clear=()=>{assert.ok(canvases.length);for(const c of canvases){assert.equal(c.width,0);assert.equal(c.height,0)}};
 return {ctx,canvases,logs,clear};
}
test('all targeted CP crops are released after awaited OCR, including conflict and exceptions',async()=>{
 for(const name of ['bulkReadCPHeader','bulkReadCPFallback','bulkReadCPTight','bulkReadDimVideoCP']){
  const h=harness();let reads=0;
  h.ctx.bulkRecognize=async(c)=>{
   assert.ok(c.width>0&&c.height>0,'OCR canvas must remain valid until the read completes');
   await Promise.resolve();
   assert.ok(c.width>0&&c.height>0);
   reads++;
   if(reads===3)throw Error('Synthetic read failure');
   return {data:{text:name==='bulkReadCPHeader'?'CP 3813':'3813',confidence:90}};
  };
  const value=await h.ctx[name]({width:720,height:1560},name==='bulkReadCPHeader'?false:['3813']);
  assert.equal(value,'3813',name);h.clear();
 }
 const h=harness();let count=0;
 h.ctx.bulkRecognize=async(c)=>{assert.ok(c.width>0);return {data:{text:++count===1?'CP 3813':'CP 3815',confidence:90}}};
 assert.equal(await h.ctx.bulkReadCPHeader({width:720,height:1560},true),'');
 assert.equal(count,2);assert.equal(h.canvases.length,1);h.clear();
});
test('each screenshot scratch main canvas is released on success, failed OCR and cancel; original file identity retained',async()=>{
 const h=harness(),files=[{name:'A.png'},{name:'B.png'},{name:'C.png'}];let closes=0,attempt=0;
 h.ctx.fixtureFiles=files;
 vm.runInContext('bulkState.imageFiles=fixtureFiles',h.ctx);
 Object.assign(h.ctx,{bulkLoadOCR:async()=>{},bulkAccountOcrReady:async()=>{},bulkEnsureReferences:async()=>{},
  bulkDismissSourceReplacement:()=>{},bulkDecodeScreenshot:async()=>({width:390,height:844,close(){closes++}}),
  bulkSafeScreenshotAppraisal:()=>({}),bulkScreenshotBars:()=>({atk:15,def:15,hp:15}),
  bulkOCRRegions:async(c)=>{assert.ok(c.width>0);for(const prior of h.canvases.slice(0,-1))assert.equal(prior.width,0);await Promise.resolve();assert.ok(c.width>0);if(++attempt===2)throw Error('Synthetic OCR failure');return [{text:'Treecko'}]},
  bulkResolveFields:async(c)=>{assert.ok(c.width>0);if(attempt===3)vm.runInContext('bulkState.cancel=true',h.ctx);return {name:'Treecko',cp:'500'}},
  bulkScreenshotHasCandidate:()=>true,bulkReview:()=>{},bulkStatus:()=>{},bulkAutoReport:async()=>{}
 });
 await h.ctx.bulkAnalyseImages();
 const state=vm.runInContext('bulkState',h.ctx);
 assert.equal(state.rows.length,1);
 assert.equal(state.rows[0].blob,files[0]);
 assert.equal(closes,3);assert.equal(state.busy,false);h.clear();
});
test('release helper cannot prevent another dimension from being cleared when cleanup throws',()=>{
 const h=harness(),canvas={set width(_){throw Error('synthetic cleanup failure')},height:200};
 h.ctx.bulkReleaseScratchCanvas(canvas);
 assert.equal(canvas.height,0);
 assert.equal(h.logs[0][0],'canvas-release-error');
});
