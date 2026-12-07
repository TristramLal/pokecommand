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
let fail=false,alertCount=0,renderCount=0,stored=null;
const ctx=vm.createContext({
 data,KEY:'pokecommand:data:v1',render:()=>renderCount++,alert:()=>alertCount++,
 localStorage:{setItem(key,value){
  assert.equal(key,'pokecommand:data:v1');
  if(fail)throw Error('quota');
  stored=JSON.parse(value);
 }}
});
vm.runInContext(html.slice(html.indexOf('function save(){'),html.indexOf('function card(')),ctx);
assert.equal(ctx.save(),true);
assert.deepEqual(stored,data);
fail=true;
assert.equal(ctx.save(),false,'Live importer depends on an explicit save failure');
assert.equal(alertCount,1);
assert.equal(renderCount,2);
assert.deepEqual(stored,data);
console.log('Live scanner, stable storage namespaces and cache integration checks passed');
