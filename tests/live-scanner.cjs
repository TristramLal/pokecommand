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
   set innerHTML(value){assert.match(value,/bulkResults/);assert.match(value,/id="bulkAnalyseImages" disabled/);root=nextRoot();},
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
  state.file={name:'synthetic.mp4'};state.imageFiles=[{name:'synthetic.png'}];state.rows=[{name:'Sample Eevee'}];
  state.cancel=false;state.busy=true;
  let token;
  bulkContext.bulkTurnstileToken=()=>new Promise(resolve=>{token=resolve});
  const pending=bulkContext.bulkAutoReport();
  assert.equal(typeof token,'function');
  dialog.dispatch('cancel');
  assert.equal(state.cancel,true,'Native Escape cancels ongoing analysis immediately');
  assert.equal(released,1);
  dialog.open=false;dialog.dispatch('close');
  bulkContext.bulkGuide();
  assert.equal(state.file,null,'Reopening a blank picker must not keep the old video file');
  assert.equal(state.imageFiles.length,0,'Reopening clears hidden screenshot files');
  assert.equal(state.rows.length,0,'Reopening clears the previous review');
  state.cancel=false;
  token('synthetic pre-approved completion');
  await pending;
  assert.equal(posted,0,'A dismissed guide cannot begin its previously pending report');
  assert.equal(released,1,'Repeated close cleanup is idempotent');
  assert.equal((handlers.get('cancel')??[]).length,1,'Only the reopened guide remains bound');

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

  const progress=[];
  let unblockOCR,metadataReads=0,referenceReads=0,resetLoads=0;
  let attached=false,detachments=0;
  const video={style:{},setAttribute(key,value){assert.equal(key,'aria-hidden');assert.equal(value,'true')},
   load(){resetLoads++},pause(){},removeAttribute(){},remove(){assert.equal(attached,true);attached=false;detachments++}};
  dialog.append=node=>{assert.equal(node,video);assert.equal(attached,false);attached=true;};
  Object.assign(bulkContext,{
   URL:{createObjectURL:()=> 'blob:synthetic',revokeObjectURL:url=>progress.push(url)},
   bulkLoadOCR:()=>new Promise(resolve=>{unblockOCR=resolve}),
   bulkEnsureReferences:async()=>{referenceReads++},
   bulkVideoReady:async()=>{metadataReads++},
   document:{...bulkContext.document,createElement:tag=>{assert.equal(tag,'video');return video}},
  });
  vm.runInContext(script.slice(script.indexOf('function bulkCleanupVideo('),script.indexOf('function bulkReview(')),bulkContext);
  bulkContext.bulkGuide();
  state.busy=false;state.file={name:'sample.mov'};
  const scan=bulkContext.bulkAnalyse();
  assert.equal(state.busy,true);
  assert.equal(attached,true,'The decoder is attached while starting recognition');
  dialog.dispatch('cancel');dialog.open=false;dialog.dispatch('close');
  bulkContext.bulkGuide();
  unblockOCR();
  await scan;
  assert.equal(referenceReads,0,'Dismissal avoids the next recognition phase');
  assert.equal(metadataReads,0,'Dismissal must not start video decoding');
  assert.equal(resetLoads,1,'The only video load after cancellation is cleanup');
  assert.equal(detachments,1,'A cancelled decoder detaches exactly once');
  assert.equal(attached,false);
  assert.equal(state.busy,false);
  assert.deepEqual(progress,['blob:synthetic']);
 });
}

for(const target of ['index.html','beta/index.html'])require('node:test').test(target+' appraisal screenshot reports storage errors and leaves the original bytes unchanged on success',async()=>{
 const beta=read(target);
 const start=beta.indexOf('async function savePokemonPhoto('),end=beta.indexOf('async function showPokemonPhotos()',start);
 assert.ok(start>=0&&end>start);
 assert.match(beta,/Pokémon saved, but its appraisal screenshot could not be stored on this device/);
 for(const mode of ['saved','missing-error','interrupted']){
  let stored,closed=0;
  const photo=new Uint8Array([137,80,78,71]);
  const tx={error:null,objectStore(name){assert.equal(name,'photos');return {put(file,id){
   assert.equal(id,'synthetic-photo');
   queueMicrotask(()=>{
    if(mode==='missing-error')tx.onerror({target:{error:null}});
    else if(mode==='interrupted')tx.onabort();
    else{stored=file;tx.oncomplete();}
   });
  }}}};
  const local=vm.createContext({queueMicrotask,photoDatabase:async()=>({transaction(store,direction){
   assert.equal(store,'photos');assert.equal(direction,'readwrite');return tx;
  },close(){closed++;}})});
  vm.runInContext(beta.slice(start,end),local);
  const result=local.savePokemonPhoto('synthetic-photo',photo);
  if(mode==='saved'){await result;assert.equal(stored,photo);}
  else{await assert.rejects(result,/Screenshot storage (failed|was interrupted)/);assert.equal(stored,undefined);}
  assert.equal(closed,1);
 }
 assert.match(beta,/name="pokecommand-build" content="([^"]+)"/);
 const metadata=beta.match(/name="pokecommand-build" content="([^"]+)"/)[1];
 const visible=beta.match(/id="appVersionBadge">Version ([^<]+)</)?.[1];
 assert.equal(metadata,visible,'The version badge and update detector must identify this same build');
});

for(const target of ['index.html','beta/index.html'])require('node:test').test(target+' local photo replacement validates before writing and always releases its preview URL',async()=>{
 const beta=read(target);
 const start=beta.indexOf('const LOCAL_APPRAISAL_PHOTO_LIMIT'),end=beta.indexOf('function mountLocalPhotoEditor',start);
 assert.ok(start>=0&&end>start);
 const events=[];let corrupt=false;
 const ctx=vm.createContext({URL:{createObjectURL(file){events.push(file.type);return 'blob:fixture';},revokeObjectURL(url){events.push(url);}},
  Image:class {constructor(){this.naturalWidth=3;this.naturalHeight=2;} async decode(){if(corrupt)throw Error('Invalid fixture');}}});
 vm.runInContext(beta.slice(start,end),ctx);
 assert.match(ctx.localAppraisalPhotoControls(),/Change appraisal photo/);
 assert.match(ctx.localAppraisalPhotoControls(),/type="button"[^>]*data-local-photo-save disabled/);
 assert.equal(await ctx.canOpenLocalAppraisalPhoto({type:'image/png',size:0}),false);
 assert.equal(await ctx.canOpenLocalAppraisalPhoto({type:'image/svg+xml',size:50}),false);
 assert.equal(await ctx.canOpenLocalAppraisalPhoto({type:'image/png',size:8*1024*1024+1}),false);
 assert.deepEqual(events,[]);
 assert.equal(await ctx.canOpenLocalAppraisalPhoto({type:'image/png',size:8*1024*1024}),true);
 corrupt=true;
 assert.equal(await ctx.canOpenLocalAppraisalPhoto({type:'image/jpeg',size:50}),false);
 assert.deepEqual(events,['image/png','blob:fixture','image/jpeg','blob:fixture']);

 let writes=0,closed=0;
 const source=beta.slice(beta.indexOf('async function savePokemonPhoto('),beta.indexOf('async function showPokemonPhotos()'));
 const engine=vm.createContext({photoDatabase:async()=>({transaction(){writes++;throw Error('Unexpected photo write');},close(){closed++;}})});
 vm.runInContext(source,engine);
 await assert.rejects(engine.savePokemonPhoto('fixture',new Uint8Array([1]),()=>{throw Error('Stale data');}),/Stale data/);
 assert.deepEqual([writes,closed],[0,1]);
});

for(const shell of [html,read("beta/index.html")]){
 const appraisalGuide = shell.split("function importAppraisal(){", 2)[1].split("function previewAppraisal", 1)[0];
 assert.match(appraisalGuide, /appraisal button above More Options/);
 assert.match(appraisalGuide, /full screenshot.*name, CP, HP and all three IV bars/);
 assert.match(appraisalGuide, /Review all values before saving/);
}

// Synthetic pixels, not captured player data. These guard known rail geometry
// and conservative fallbacks; they do not certify any untested game layout.
const pixelChecks=require('node:test');
const scanners=vm.runInNewContext(scanner+'\n;[AppraisalScanner,BulkVideoAppraisalScanner]')
 .concat(vm.runInNewContext(betaScanner+'\n;[AppraisalScanner]'));
function appraisalFixture({width=390,height=844,values=[15,8,0],blank=false,drop=-1,gap=-1,dim=false,shift=0}={}){
 const pixels=new Uint8ClampedArray(width*height*4);pixels.fill(dim?143:222);
 const start=Math.round(width*.118),end=Math.round(width*.465),span=end-start;
 const grey=dim?[82,82,84,255]:[175,175,179,255];
 const orange=dim?[143,86,67,255]:[231,135,85,255];
 if(!blank)[.776,.818,.86].forEach((position,rail)=>{
  if(rail===drop)return;
  const y=Math.round(height*(position+shift)),half=Math.ceil(height*.0045);
  const fillWidth=Math.round(span*values[rail]/15);
  for(let row=y-half;row<=y+half;row++)for(let col=0;col<span;col++){
   const filled=col<fillWidth&&(rail!==gap||col>=span*.7);
   pixels.set(filled?orange:grey,4*(row*width+start+col));
  }
 });
 return {width,height,getContext:()=>({getImageData:()=>({data:pixels})})};
}
function actualIVs(result){return [result.atk,result.def,result.hp];}
for(const [i,name] of ['regular screenshot','regular video','beta screenshot/video'].entries()){
 const engine=scanners[i];
 pixelChecks.test(name+' reads complete synthetic IV rails in full, dim and scaled frames',()=>{
  for(const options of [{},{width:512,height:1112,values:[6,15,10],dim:true},{width:1170,height:2532,values:[0,4,15]}]){
   const res=engine.scan(appraisalFixture(options));
   assert.equal(res.reason,'');
   assert.deepEqual(actualIVs(res),options.values||[15,8,0]);
  }
 });
 pixelChecks.test(name+' leaves incomplete or unsupported synthetic frames for manual review',()=>{
  for(const options of [{blank:true},{values:[0,0,0]},{drop:1},{gap:0},{shift:-.030},{width:844,height:390,blank:true}]){
   const res=engine.scan(appraisalFixture(options));
   assert.ok(res.reason,'Expected a specific reason for '+JSON.stringify(options));
   assert.deepEqual(actualIVs(res),['','',''],'Do not prefill IVs when a frame cannot be verified');
  }
 });
}
