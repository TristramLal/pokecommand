const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');

let guardedPages=0;
for(const file of ['index.html','beta/index.html']){
 const page=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const start=page.indexOf('function clearBackupPreviewDetails(');
 if(start<0&&!page.includes('0.13.0-beta.203'))continue; // Previous unchanged stable during Beta validation.
 guardedPages++;
 const end=page.indexOf('\nfunction backup(){',start);
 assert.ok(start>=0&&end>start);
 assert.match(page,/data-backup-preview-file onchange="previewBackupFile\(this\)"/);
 test(file+' clears rendered and pending backup previews, not saved Pokémon',async()=>{
  const handlers={}, nodes={};
  const make=(selector)=>nodes[selector]??=( {textContent:'unchanged',hidden:false,onclick(){}});
  let selected=[{}],clears=0,show=0,pending,hide=false;
  const input={isConnected:true,get files(){return selected},set value(v){assert.equal(v,'');selected=[]},closest:()=>dialog};
  const dialog={open:true,addEventListener(){},querySelector:s=>s==='[data-backup-preview-file]'?input:make(s)};
  const document={get hidden(){return hide},querySelector:()=>dialog,addEventListener:(event,fn)=>handlers[event]=fn};
  const context={document,window:{addEventListener:(event,fn)=>handlers[event]=fn},resetBackupBrowse(){clears++},
   CollectionBackup:{unlockFile:async f=>f,preview:()=>new Promise(r=>pending=r),previewIndex:x=>x},backupCountsLabel:()=>'',showBackupBrowse(){show++},preparePokemonRecovery(){show++}};
  vm.createContext(context);vm.runInContext(page.slice(start,end),context);
  const task=context.previewBackupFile(input);await new Promise(setImmediate); assert.equal(typeof pending,'function');
  handlers.visibilitychange(); assert.equal(input.files.length,1);
  hide=true;handlers.visibilitychange();
  assert.equal(input.files.length,0);assert.equal(make('#pokemonRecoveryAction').hidden,true);
  assert.equal(make('#pokemonRecoveryAdd').onclick,null);
  assert.match(make('#backupPreview').textContent,/Backup preview cleared/);
  pending({counts:{},version:2});await task;
  assert.equal(show,0);assert.equal(clears,2);
  handlers.pagehide();assert.equal(clears,2);
  selected=[{}];handlers.pagehide();assert.equal(input.files.length,0);assert.equal(clears,3);
 });
}
assert.ok(guardedPages>0,'At least one app target must include the preview privacy guard.');
