const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync('bulk-import.js','utf8');
test('explicitly closed bulk guide releases source files, frame references, confirmation and detached review DOM without resetting an active decoder',()=>{
 const state={file:{name:'synthetic.mov'},imageFiles:[{name:'synthetic.jpg'}],rows:[{blob:{name:'synthetic-frame'},name:'Eevee'}],busy:true,cancel:false,videoUrl:'blob:decoder',logs:[]};
 const confirmation={source:state.rows,frames:state.rows.map(r=>r.blob)};
 const inputs=[{value:'video.mov'},{value:'image.jpg'}];let releases=0,clears=0;
 const dialog={querySelectorAll:()=>inputs};
 const root={closest:()=>dialog,querySelectorAll:()=>[{bulkReleaseUrl(){releases++}}],replaceChildren(){clears++}};
 const context=vm.createContext({bulkState:state,bulkPendingConfirmation:confirmation,bulkLog:()=>{}});
 vm.runInContext(script.slice(script.indexOf('function bulkCancelGuide('),script.indexOf('function bulkBindGuideDialog(')),context);
 context.bulkCancelGuide(root,'discarded');
 assert.equal(state.cancel,true);
 assert.equal(state.busy,true,'only the original decoder finally block releases busy');
 assert.equal(state.videoUrl,'blob:decoder','do not revoke the running decoder early');
 assert.equal(state.file,null);
 assert.equal(state.imageFiles.length,0);
 assert.equal(state.rows.length,0);
 assert.equal(context.bulkPendingConfirmation,null);
 assert.deepEqual(inputs.map(i=>i.value),['','']);
 assert.equal(releases,1);assert.equal(clears,1);
});

test('confirmed imports explicitly release their own review before native close even when close event is delayed',()=>{
 for(const file of ['bulk-import.js','beta/bulk-import.js']){
  const src=fs.readFileSync(file,'utf8');
  const body=src.slice(src.indexOf('async function bulkCommit('),src.indexOf('function bulkReadReviewRow('));
  // The cleanup is guarded by the exact review identity and after completing
  // the original saved-photo path, never on the error/rollback branch.
  assert.match(body,/const committedReview=bulkState\.rows;/);
  assert.match(body,/if\(bulkState\.rows===committedReview\)bulkCancelGuide\(root,'import-completed'\);\s*document\.getElementById\('modal'\)\.close\(\);/);
  assert.ok(body.indexOf('bulkCancelGuide(root')>body.indexOf('await savePokemonPhoto'));
 }
});
