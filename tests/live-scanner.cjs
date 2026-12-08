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
