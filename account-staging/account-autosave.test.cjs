const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/client.js','utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+1));
function fixture(){
 let now=0,seq=0,tasks=new Map(),saves=0,opened=0;
 const indicator={textContent:''},button={disabled:false,click(){saves++;vm.runInContext('stageSaving=true;stageCancelAutoSave()',ctx)}};
 const ctx=vm.createContext({
  document:{hidden:false,getElementById:id=>id==='stage-save'?button:id==='stage-status'?indicator:null},
  navigator:{onLine:true},stageAccountToggle:{},stageBoot:{chunked:true,snapshot:{collection:null,profile:null,teams:[]}},
  stageCollectionKey:'collection',stageProfileKey:'profile',stageTeamPrefix:'team:',
  stageClosed:false,stageValid:true,stageDraft:0,stageSaved:0,stageSaving:false,stageImportPending:false,
  stageAutoDispatch:false,stagePendingPhotoSave:null,stageReadingPhoto:0,stageNewerSave:false,stageSaveUnconfirmed:false,stageCheckingReceipt:false,stageConfirmedPhotoDeletions:new Set(),
  stageClearExport(){},stagePaintCollectionSync(){},stageSetPanel(){opened++},
  stageIsAccountKey:k=>['collection','profile'].includes(k)||k.startsWith('team:'),
  stageAssertActive(){assert.ok(ctx.stageValid&&!ctx.stageClosed&&!ctx.document.hidden)},
  setTimeout(fn,ms){tasks.set(++seq,{when:now+ms,fn});return seq},
  clearTimeout:id=>tasks.delete(id)
 });
 vm.runInContext(extract('let stageAutoIntent=','function stagePaintCollectionSync()')+extract('function stageDirty(','const localStorage = stageMemory(true);')+';const storage=stageMemory(true);',ctx);
 const run=code=>vm.runInContext(code,ctx);
 const tick=ms=>{
  const target=now+ms;
  for(;;){const next=[...tasks.entries()].sort((a,b)=>a[1].when-b[1].when)[0];if(!next||next[1].when>target)break;now=next[1].when;tasks.delete(next[0]);next[1].fn()}
  now=target;
 };
 const store=(value,auto=true)=>{ctx.next=JSON.stringify(value);run(auto?"stageWithPokemonEdit(()=>storage.setItem('collection',next))":"storage.setItem('collection',next)")};
 const done=(draft,ok=true)=>{ctx.confirmed=draft;run(ok?'stageSaved=confirmed;stageAutoFailed=false;stageSaving=false;stageQueueAutoSave()':'stageAutoFailed=true;stageSaving=false;stageQueueAutoSave()')};
 return {ctx,run,tick,store,done,get saves(){return saves},get timers(){return tasks.size},get opened(){return opened}};
}
const collection=pokemon=>({version:1,trainer:'Trainer',hunts:[],pokemon,community:[]});
const a={id:'test-a',name:'Eevee'},b={id:'test-b',name:'Chansey'};
test('explicit Pokémon additions/edits debounce three seconds and no-op or later edits do not duplicate saves',()=>{
 const f=fixture();f.store(collection([a]));assert.equal(f.timers,1);f.tick(2999);assert.equal(f.saves,0);
 f.store(collection([{...a,cp:500}]));f.tick(2999);assert.equal(f.saves,0);f.tick(1);assert.equal(f.saves,1);
 f.store(collection([{...a,cp:500},b]));f.tick(4000);assert.equal(f.saves,1,'no overlap');
 f.done(2);f.tick(3000);assert.equal(f.saves,2,'new edit after in-flight save');
 f.done(3);f.store(collection([{...a,cp:500},b]));f.tick(4000);assert.equal(f.saves,2);
});
test('hunts, profile, teams and community edits coalesce without opening Account',()=>{
 const f=fixture();f.store(collection([a]),false);
 f.tick(2000);
 f.store({...collection([a]),hunts:[{id:'hunt',name:'Eevee',normal:1}]},false);
 f.run(`storage.setItem("profile",JSON.stringify({name:"Trainer"}))`);
 f.run("storage.setItem('team:test','{}')");
 f.tick(2999);assert.equal(f.saves,0);assert.equal(f.opened,0);
 f.tick(1);assert.equal(f.saves,1);f.done(4);
 f.run("storage.removeItem('team:test')");f.tick(3000);assert.equal(f.saves,2);
 f.done(5);f.store({...collection([a]),hunts:[{id:'hunt',name:'Eevee',normal:1}],community:[{id:'meetup'}]},false);
 f.tick(3000);assert.equal(f.saves,3);assert.equal(f.opened,0);
});
test('unconfirmed destructive removal never autosaves; explicitly confirmed removal does',()=>{
 const f=fixture();f.store(collection([a,b]));f.tick(3000);f.done(1);
 f.store(collection([b]));f.tick(4000);assert.equal(f.saves,1);
 f.done(2);f.run("stageConfirmedPhotoDeletions.add('test-b')");f.store(collection([]),false);
 f.tick(3000);assert.equal(f.saves,2);assert.equal(f.opened,0);
});
test('background/offline gates, acknowledgement failure and photo validation delay fail safely',()=>{
 const f=fixture();f.store(collection([a]));f.ctx.document.hidden=true;f.run('stageCancelAutoSave()');f.tick(4000);assert.equal(f.saves,0);
 f.ctx.document.hidden=false;f.ctx.navigator.onLine=false;f.run('stageQueueAutoSave()');f.tick(4000);assert.equal(f.saves,0);
 f.ctx.navigator.onLine=true;f.ctx.stageReadingPhoto=1;f.run('stageQueueAutoSave()');f.tick(3000);assert.equal(f.saves,0);
 f.ctx.stageReadingPhoto=0;f.tick(3000);assert.equal(f.saves,1);
 f.done(1,false);f.store(collection([a,b]));f.tick(10000);assert.equal(f.saves,1,'failure blocks unattended retry');
 f.done(2);f.store(collection([a,{...b,cp:100}]));f.ctx.stageClosed=true;f.tick(4000);assert.equal(f.saves,1);
});
test('only valid collection changes and confirmed Pokémon removals are eligible',()=>{
 const f=fixture();
 const check=(before,after)=>{f.ctx.before=JSON.stringify(before);f.ctx.after=JSON.stringify(after);return f.run('stageCollectionAutoChange(before,after)')};
 assert.equal(check(collection([a]),collection([{...a,cp:101}])),true);
 assert.equal(check(collection([a]),collection([a,b])),true);
 assert.equal(check(collection([a]),collection([b])),false);
 assert.equal(check(collection([a]),{...collection([a,b]),hunts:[{}]}),true);
 f.run("stageConfirmedPhotoDeletions.add('test-a')");assert.equal(check(collection([a]),collection([])),true);
 assert.equal(check(collection([a]),collection([a,a])),false);
});

test('offline gate describes eligible autosave, receipt checking and manual review without opening Account',()=>{
 const gate={textContent:''},reopen={hidden:false},calls=[];
 const f=fixture(),ctx=f.ctx;
 const priorLookup=ctx.document.getElementById;
 ctx.document.getElementById=id=>id==='account-beta-reopen'?reopen:id==='stage-gate-text'?gate:priorLookup(id);
 ctx.document.dispatchEvent=event=>calls.push(event.type);
 ctx.document.documentElement={removeAttribute:name=>calls.push(name)};
 ctx.Event=class{constructor(type){this.type=type}};
 ctx.stageMetadataReceipt=null;ctx.stageAutoReceiptPending=null;
 f.run(extract('function stageCover(', 'function stageForget('));
 f.store(collection([a]));ctx.navigator.onLine=false;f.run('stageCover()');
 assert.match(gate.textContent,/Keep this tab open.*save automatically after reconnecting and verifying your sign-in/);
 assert.equal(reopen.hidden,true);assert.equal(f.timers,0);assert.equal(f.opened,0);
 ctx.stageAutoReceiptPending={};ctx.stageMetadataReceipt=ctx.stageAutoReceiptPending;ctx.stageSaveUnconfirmed=true;
 f.run('stageCover()');assert.match(gate.textContent,/check whether your last save succeeded/);
 ctx.stageNewerSave=true;f.run('stageCover()');assert.match(gate.textContent,/open Account to review your unsaved changes/);
 ctx.stageAutoReceiptPending=null;ctx.stageMetadataReceipt=null;ctx.stageNewerSave=false;ctx.stageSaveUnconfirmed=false;
 ctx.stageSaved=ctx.stageDraft;f.run('stageCover()');assert.match(gate.textContent,/Reconnect and try again to open your account collection/);
 assert.equal(f.opened,0);assert.ok(calls.includes('data-stage-open'));
});
