const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');

function fixture(){
 const statuses=[],logs=[],row={name:'Eevee',include:false};
 const state={file:{name:'test.webm'},rows:[],busy:true,cancel:false};
 let renders=0,focused=0,attached;
 const heading={focus(){focused++},scrollIntoView(){}};
 const root={isConnected:true,querySelector(){return heading}};
 const dialog={open:true,querySelector(){return root}};
 const scan={after(el){attached=el}};
 const doc={getElementById(){return dialog},createElement(){
  return {removed:false,remove(){this.removed=true}};
 }};
 const scope=vm.createContext({document:doc,bulkState:state,bulkStatus:x=>statuses.push(x),bulkLog:(...x)=>logs.push(x),bulkReview:()=>renders++});
 vm.runInContext(readFileSync('account-staging/video-partial-review.js','utf8'),scope);
 const partial=scope.bulkPartialVideoReview(state,scan);
 return {state,row,root,dialog,stop:attached,partial,statuses,logs,renders:()=>renders,focused:()=>focused};
}
test('stop is hidden until a video row exists; stopping preserves exactly that draft',()=>{
 const x=fixture();
 assert.equal(x.stop.hidden,true);
 x.partial.ready();
 x.stop.onclick();
 assert.equal(x.stop.hidden,true);
 assert.equal(x.state.cancel,false);
 x.state.rows.push(x.row);
 x.partial.ready();
 assert.equal(x.stop.hidden,false);
 x.stop.onclick();
 assert.equal(x.state.cancel,true);
 assert.equal(x.stop.disabled,true);
 assert.equal(x.renders(),0);
 x.state.busy=false;
 x.partial.finish();
 assert.equal(x.stop.removed,true);
 assert.equal(x.renders(),1);
 assert.equal(x.state.cancel,false);
 assert.equal(x.focused(),1);
 assert.equal(x.state.rows[0],x.row);
 assert.equal(x.row.include,false);
 assert.match(x.statuses.at(-1),/1 candidate.*No Pokémon were imported/);
 assert.equal(x.logs[0][0],'video-stopped-for-review');
});
test('closing or replacing the current review while stopping cannot re-open it',()=>{
 for(const replace of [x=>x.dialog.open=false,x=>x.root.isConnected=false,x=>x.state.rows=[],x=>x.state.file={}]) {
  const x=fixture();
  x.state.rows.push(x.row);
  x.partial.ready();
  x.stop.onclick();
  replace(x);
  x.state.busy=false;
  x.partial.finish();
  assert.equal(x.stop.removed,true);
  assert.equal(x.renders(),0);
  assert.equal(x.focused(),0);
 }
});
test('normal completion removes the control without changing the normal review',()=>{
 const x=fixture();
 x.state.rows.push(x.row);
 x.partial.ready();
 x.state.busy=false;
 x.partial.finish();
 assert.equal(x.state.cancel,false);
 assert.equal(x.stop.removed,true);
 assert.equal(x.renders(),0);
});
