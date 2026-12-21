import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source='let bulkWorkerPromise=null;'+await readFile(new URL('./ocr-startup.js',import.meta.url),'utf8');
function load(createWorker,setTimer=setTimeout){
 const c=vm.createContext({Tesseract:{createWorker},setTimeout:setTimer,clearTimeout});
 vm.runInContext(source,c);
 return c.bulkAccountOcrReady;
}
for(const [status,label] of [[undefined,'starting the scanner worker'],['loading tesseract core','loading the scanner engine'],['loading language traineddata','loading the English model'],['initializing api','starting text recognition']]){
 test('sanitised startup failure: '+label,async()=>{
  let workers=0;
  const start=load((_lang,_mode,opts)=>{
   workers++;
   if(status)opts.logger({status,workerId:'never expose',progress:0});
   opts.logger({status:'private arbitrary data should be ignored'});
   opts.errorHandler(new Error('raw details must not be exposed'));
   return new Promise(()=>{});
  });
  const p=start();
  assert.equal(p,start());
  await assert.rejects(p,e=>e.message.includes('('+label+')')&&!/raw details|never expose|arbitrary data/.test(e.message));
  assert.equal(workers,1);
 });
}
test('startup timeout labels last confirmed phase only',async()=>{
 let fire;
 const start=load((_lang,_mode,opts)=>{opts.logger({status:'loading language traineddata'});return new Promise(()=>{});},
  fn=>{fire=fn;return 0});
 const p=start();await Promise.resolve();fire();
 await assert.rejects(p,e=>e.message.includes('(loading the English model; timed out)'));
});
test('reading progress does not alter a successful worker',async()=>{
 const worker={};let made=0;
 const start=load((_lang,_mode,opts)=>{made++;opts.logger({status:'initializing api'});return worker;});
 assert.equal(await start(),worker);assert.equal(await start(),worker);assert.equal(made,1);
});
test('startup failure tells the player how to retry the selected recording',async()=>{
 let starts=0;
 const worker={};
 const start=load((_lang,_mode,opts)=>{
  if(++starts===1){opts.errorHandler(new Error('private failure detail'));return new Promise(()=>{});}
  return worker;
 });
 await assert.rejects(start(),{
  message:'The scanner could not start its text reader (starting the scanner worker). Nothing was imported. Keep this recording selected and tap Analyse video to try again.'
 });
 assert.equal(await start(),worker);
 assert.equal(starts,2);
});

test('startup failure for screenshots retains the batch and names the correct retry button',async()=>{
 const start=load((_lang,_mode,opts)=>{
  opts.logger({status:'initializing api'});
  opts.errorHandler(new Error('private source detail'));
  return new Promise(()=>{});
 });
 await assert.rejects(start('screenshots'),{
  message:'The scanner could not start its text reader (starting text recognition). Nothing was imported. Keep these screenshots selected and tap Analyse screenshots to try again.'
 });
});
