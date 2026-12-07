const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {build,preview,validate}=require('../collection-backup.js');
const records={version:1,pokemon:[{id:'a',name:'Pikachu'},{id:'b',name:'Eevee'}],hunts:[{id:'hunt',history:[]}],community:[]};
const photo=new Blob([Uint8Array.of(1,42,255)],{type:'image/png'});
const encode=async blob=>Buffer.from(await blob.arrayBuffer()).toString('base64');
const json=x=>new Blob([JSON.stringify(x)],{type:'application/json'});

test('exports records and raw photo bytes without mutating the collection',async()=>{
 const snapshot=structuredClone(records);
 const result=await build(records,async ids=>{assert.deepEqual(ids,['a','b']);return [photo,undefined]},encode);
 assert.equal(result.photoCount,1);
 const opened=await preview(result.file);
 assert.deepEqual(opened.records,snapshot);
 assert.deepEqual(opened.counts,{pokemon:2,hunts:1,community:0,photos:1});
 assert.deepEqual(opened.photos,[{id:'a',type:'image/png',data:'ASr/'}]);
 assert.deepEqual(records,snapshot);
});

test('reads an existing records-only backup with no photo claims',async()=>{
 const opened=await preview(json(records));
 assert.equal(opened.legacy,true);
 assert.equal(opened.counts.photos,0);
});

test('rejects missing, duplicate, invalid and unassociated photo entries',()=>{
 const entry={id:'a',type:'image/png',data:'ASr/'};
 const backup=photos=>({format:'pokecommand-backup',version:1,records,photos});
 for(const photos of [undefined,[entry,entry],[{...entry,id:'unknown'}],[{...entry,data:'A===AAAA'}],[{...entry,data:'AS?='}]]){
  assert.throws(()=>validate(backup(photos)),/photo/i);
 }
 assert.throws(()=>validate({...backup([]),version:2}),/not supported/);
});

test('handles corrupt files or blocked photo access without claiming success',async()=>{
 await assert.rejects(preview(new Blob(['{broken'])),/readable JSON/);
 await assert.rejects(preview({size:37*1024*1024,text(){assert.fail('must check size before reading')}}),/limit/);
 await assert.rejects(build(records,async()=>{throw Error('storage unavailable')},encode),/storage unavailable/);
 await assert.rejects(build(records,async()=>[{size:25*1024*1024},undefined],()=>assert.fail('must check size before encoding')),/limit/);
});

test('stable and beta load the backup API and stable precaches it',()=>{
 for(const file of ['index.html','beta/index.html']){
  const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  assert.match(source,/src="\.\.??\/collection-backup\.js\?v=1"/);
  assert.match(source,/previewBackupFile\(this\)/);
  assert.match(source,/replace|replaces/i);
 }
 assert.match(fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),/collection-backup\.js\?v=1/);
});
