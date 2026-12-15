const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html=read('index.html');
const liveBulk=read('bulk-import.js'),betaBulk=read('beta/bulk-import.js');
const scanner=read('appraisal-scanner.js'),betaScanner=read('beta/appraisal-scanner.js');
const sw=read('sw.js');
assert.equal(liveBulk.replace('BulkVideoAppraisalScanner.scan(canvas)','AppraisalScanner.scan(canvas)'),betaBulk);
assert.ok(scanner.includes(betaScanner.replace('const AppraisalScanner=','const BulkVideoAppraisalScanner=')));
assert.match(html,/const KEY='pokecommand:data:v1'/);
assert.match(html,/const PHOTO_DB='pokecommand-photos-v1'/);
assert.doesNotMatch(html,/pokecommand-beta:data:v1|pokecommand-beta-photos-v1/);
assert.match(html,/readAppraisalBars\(file\)\{const result=await AppraisalScanner\.fromBlob\(file\)/);
for(const name of ['appraisal-scanner','bulk-import']){
 const src=html.match(new RegExp('src="(\\./'+name+'\\.js\\?v=[^"]+)"'))?.[1];
 assert.ok(src);
 assert.ok(sw.includes("'"+src+"'"),'Offline cache must match the live '+name+' script');
}
const data={pokemon:[{id:'live-existing'}],hunts:[{id:'live-hunt'}]};
let fail=false,alertCount=0,renderCount=0,stored=null,raw=null;
const warning={hidden:true,textContent:''};
const ctx=vm.createContext({
 data,KEY:'pokecommand:data:v1',loadedCollection:null,collectionReadable:true,collectionStale:false,
 render:()=>renderCount++,alert:()=>alertCount++,document:{getElementById:()=>warning},
 localStorage:{getItem:()=>raw,setItem(key,value){
  assert.equal(key,'pokecommand:data:v1');
  if(fail)throw Error('quota');
  raw=value;stored=JSON.parse(value);
 }}
});
vm.runInContext(html.slice(html.indexOf('function checkCollectionRevision(){'),html.indexOf('function card(')),ctx);
assert.equal(ctx.save(),true);
assert.deepEqual(stored,data);
fail=true;
assert.equal(ctx.save(),false,'Live importer depends on an explicit save failure');
assert.equal(alertCount,1);
assert.equal(renderCount,2);
assert.deepEqual(stored,data);
fail=false;
data.trainer='Next save in this tab';
assert.equal(ctx.save(),true,'Successful local saves advance the revision');
raw=JSON.stringify({...stored,trainer:'Saved by another tab'});
data.trainer='Stale edit';
assert.equal(ctx.save(),false,'A stale snapshot must not overwrite a newer stored change');
assert.equal(JSON.parse(raw).trainer,'Saved by another tab');
assert.match(warning.textContent,/Another PokéCommand tab/);
assert.equal(warning.hidden,false);
raw=ctx.loadedCollection;
assert.equal(ctx.save(),false,'Once stale, keep this tab blocked until it reloads');
assert.equal(JSON.parse(raw).trainer,'Next save in this tab');
ctx.collectionReadable=false;raw='{damaged';
assert.equal(ctx.save(),false,'Unreadable existing bytes must never be replaced by defaults');
assert.equal(raw,'{damaged');
console.log('Live scanner, stable storage namespaces and cache integration checks passed');

for(const [shell,bulk] of [[html,liveBulk],[read('beta/index.html'),betaBulk]]){
 assert.match(shell,/mountScanFormPicker\(form\.querySelector\('\[name="name"\]'\),form\.querySelector\('\[name="form"\]'\),'singleAppraisalFormPicker'\)/);
 assert.match(bulk,/mountScanFormPicker\(locate\('name'\),locate\('form'\),'bulkScanFormPicker-'\+i\)/);
 assert.match(bulk,/const expected=\['name','cp','atk','def','hp','currentHP','maxHP','form','flags'\]/);
 assert.match(shell,/Enter a form manually/);
}

for(const [filename,script] of [['bulk-import.js',liveBulk],['beta/bulk-import.js',betaBulk]]){
 const start=script.indexOf('function bulkCancelGuide('),end=script.indexOf('function bulkIsVideoFile(',start);
 assert.ok(start>=0&&end>start,filename+' must bind scan cancellation to the modal');
 require('node:test').test(filename+' native dismissal cancels the guide without leaving delayed work',async()=>{
  const events=[],handlers=new Map(),indicator={textContent:''};
  const state={cancel:false,busy:false,rows:[],logs:[],file:{name:'synthetic'},imageFiles:[]};
  let released=0,root,posted=0;
  function nextRoot(){let active=true;return {querySelectorAll:()=>[{bulkReleaseUrl(){if(active){active=false;released++;}}}]};}
  const dialog={
   open:false,showModal(){this.open=true},
   set innerHTML(value){assert.match(value,/bulkResults/);root=nextRoot();},
   querySelector:key=>key==='#bulkResults'?root:null,
   addEventListener(type,h,opts){const group=handlers.get(type)??[];group.push({h,once:!!opts?.once});handlers.set(type,group);},
   removeEventListener(type,h){handlers.set(type,(handlers.get(type)??[]).filter(item=>item.h!==h));},
   dispatch(type){for(const item of [...(handlers.get(type)??[])]){if(item.once)this.removeEventListener(type,item.h);item.h();}},
  };
  const bulkContext=vm.createContext({
   bulkState:state,bulkLog:s=>events.push(s),bulkLogButton:()=>'',bulkStatus:()=>{},
   document:{getElementById:id=>id==='modal'?dialog:id==='bulkResults'?root:id==='bulkDiagStatus'?indicator:null},
   BULK_DIAG_ENDPOINT:'https://example.test/no-network',bulkDiagnosticsVersion:()=> 'fixture',
   fetch:async()=>{posted++;return {ok:true}}
  });
  vm.runInContext(script.slice(start,end),bulkContext);
  const reportStart=script.indexOf('async function bulkAutoReport(){'),reportEnd=script.indexOf('function bulkStatus(',reportStart);
  vm.runInContext(script.slice(reportStart,reportEnd),bulkContext);
  bulkContext.bulkGuide();
  assert.equal(dialog.open,true);
  assert.equal((handlers.get('cancel')??[]).length,1,'Guide must actually wire the native cancel event');
  state.cancel=false;state.busy=true;
  let token;
  bulkContext.bulkTurnstileToken=()=>new Promise(resolve=>{token=resolve});
  const pending=bulkContext.bulkAutoReport();
  assert.equal(typeof token,'function');
  dialog.dispatch('cancel');
  assert.equal(state.cancel,true,'Native Escape cancels ongoing analysis immediately');
  assert.equal(released,1);
  dialog.open=false;dialog.dispatch('close');
  token('synthetic pre-approved completion');
  await pending;
  assert.equal(posted,0,'A dismissed guide cannot begin its previously pending report');
  assert.equal(released,1,'Repeated close cleanup is idempotent');
  assert.equal((handlers.get('cancel')??[]).length,0);

  bulkContext.bulkGuide();
  state.cancel=false;
  dialog.open=false;dialog.dispatch('close');
  assert.equal(state.cancel,true,'Programmatic close also stops analysis');
  assert.equal(released,2);
  assert.ok(events.includes('dialog-closed-during-analysis'));

  bulkContext.bulkGuide();
  state.cancel=false;
  root=nextRoot();
  dialog.dispatch('cancel');
  assert.equal(state.cancel,false,'An unrelated dialog body is not treated as the captured guide');
  dialog.open=false;dialog.dispatch('close');
  assert.equal(released,2,'Do not release frames from a replacement');
  assert.equal((handlers.get('cancel')??[]).length,0);
 });
}
