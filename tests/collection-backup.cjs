const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {legacySnapshot,build,preview,validate,combine,previewIndex,searchPreview}=require('../collection-backup.js');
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
 assert.deepEqual(opened.counts,{pokemon:2,hunts:1,community:0,photos:1,teams:0});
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
 assert.throws(()=>validate({...backup([]),version:4}),/not supported/);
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
  assert.match(source,/src="\.\.??\/collection-backup\.js\?v=9"/);
  assert.match(source,/previewBackupFile\(this\)/);
  assert.match(source,/replace|replaces/i);
 }
 assert.match(fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),/collection-backup\.js\?v=9/);
});

test('combines legacy and photo backups without changing them',async()=>{
 const incoming={...records,trainer:'Other trainer',pokemon:[{name:'Eevee',id:'b'},{id:'c',name:'Heatran'}],hunts:[{id:'hunter',name:'Reshiram'}],community:[{id:'new-event',name:'Raid hour'}]};
 const before=structuredClone(incoming);
 const result=await combine(json({...records,trainer:'Keep this trainer'}),json({format:'pokecommand-backup',version:1,records:incoming,photos:[{id:'b',type:'image/png',data:'ASr/'}]}));
 assert.deepEqual(result.conflicts,[]);
 assert.deepEqual(result.counts,{pokemon:3,hunts:2,community:1,photos:1,teams:0});
 const output=await preview(result.file);
 assert.equal(output.records.trainer,'Keep this trainer');
 assert.deepEqual(output.records.pokemon.map(x=>x.id),['a','b','c']);
 assert.deepEqual(output.photos,[{id:'b',type:'image/png',data:'ASr/'}]);
 assert.deepEqual(incoming,before);
});

test('keeps primary conflicts including photo bytes and never attaches a conflicting Pokémon photo',async()=>{
 const primary={format:'pokecommand-backup',version:1,records,photos:[{id:'b',type:'image/png',data:'ASr/'}]};
 const secondary={format:'pokecommand-backup',version:1,records:{...records,pokemon:[{id:'a',name:'Other Pikachu'},records.pokemon[1]],hunts:[{id:'hunt',history:[{shiny:true}]}]},photos:[{id:'a',type:'image/png',data:'AQID'},{id:'b',type:'image/png',data:'AQID'}]};
 const result=await combine(json(primary),json(secondary));
 assert.deepEqual(result.conflicts,[
  {kind:'Pokémon',primary:'Pikachu',secondary:'Other Pikachu'},
  {kind:'hunt',primary:'hunt',secondary:'hunt'},
  {kind:'photo',primary:'Eevee',secondary:'Eevee'},
 ]);
 const output=await preview(result.file);
 assert.deepEqual(output.records,records);
 assert.deepEqual(output.photos,primary.photos);
});

test('refuses ambiguous local IDs and oversized inputs before producing a file',async()=>{
 await assert.rejects(combine(json(records),json({...records,pokemon:[records.pokemon[0],records.pokemon[0]]})),/repeated Pokémon IDs/);
 await assert.rejects(combine(json({...records,hunts:[{name:'No id'}]}),json(records)),/Primary backup has a hunt entry with no ID/);
 const tooLarge={size:25*1024*1024,text(){assert.fail('size check must run before reading')}};
 await assert.rejects(combine(tooLarge,tooLarge),/48 MB/);
});

const team=(kind,ids=['a'],boss='Heatran')=>({boss:{name:boss,kind},members:ids.map(id=>({id,name:'Member '+id}))});
const v2=(r,teams,photos=[])=>json({format:'pokecommand-backup',version:2,records:r,photos,teams});

test('version 2 preserves saved teams and flags unresolved members without changing the source',async()=>{
 const teams=[team('Standard'),team('Mega',['missing'])],saved=structuredClone(teams);
 const b=await build(records,async()=>[photo,undefined],encode,teams);
 const result=await preview(b.file);
 assert.equal(result.version,2);
 assert.equal(result.counts.teams,2);
 assert.equal(result.unresolvedTeams,1);
 assert.deepEqual(result.teams,saved);
 assert.deepEqual(teams,saved);
 await assert.rejects(preview(json({format:'pokecommand-backup',version:1,records,photos:[],teams})),/not supported/);
 await assert.rejects(preview(v2(records,[teams[0],team('Standard',['a'],'HEATRAN')])),/duplicate saved raid teams/);
 await assert.rejects(preview(v2(records,[team('Max')])),/invalid/);
});

test('combining teams cannot rebind members to a different Pokémon on the other side',async()=>{
 const other={...records,pokemon:[{id:'a',name:'Eevee'},{id:'new',name:'Rotom'}]};
 const primary=v2(records,[team('Standard'),team('Shadow',['new'])]);
 const secondary=v2(other,[team('Mega',['a']),team('Shadow',['new']),team('Standard',['b'],'Mewtwo')]);
 const {file,omittedTeams}=await combine(primary,secondary);
 assert.deepEqual((await preview(file)).teams,[team('Standard'),team('Shadow',['new'])]);
 assert.deepEqual(omittedTeams.map(t=>[t.source,t.name]),[
  ['Primary backup','Heatran · Shadow'],['Second backup','Heatran · Mega'],['Second backup','Mewtwo · Standard'],
 ]);
});

test('keeps lineup conflicts separate by exact boss and raid type and accepts old inputs',async()=>{
 const {file,conflicts,omittedTeams}=await combine(v2(records,[team('Standard')]),v2(records,[team('Standard',['b']),team('Shadow',['b']),team('Standard',['b'],'Landorus (Therian)')]));
 const result=await preview(file);
 assert.deepEqual(result.teams,[team('Standard'),team('Shadow',['b']),team('Standard',['b'],'Landorus (Therian)')]);
 assert.equal(conflicts[0].kind,'raid team');
 assert.deepEqual(omittedTeams,[]);
 assert.equal((await preview((await combine(json(records),v2(records,[team('Standard')]))).file)).counts.teams,1);
 assert.equal((await preview((await combine(json(records),json(records))).file)).version,1);
});

test('projects searchable backup names, photo coverage and unresolved team IDs without exposing bytes',async()=>{
 const source={...records,pokemon:[
  {id:'a',name:'Necrozma',nickname:'Sun',form:'Dusk Mane',cp:'3000'},
  {id:'b',name:'Rotom',form:'Wash',cp:1200},
  {id:'b',name:'Other Rotom'},
 ]};
 const backed=await preview(v2(source,[team('Shadow',['a','b','missing'])],[
  {id:'a',type:'image/png',data:'ASr/'},{id:'b',type:'image/png',data:'AQID'},
 ]));
 const index=previewIndex(backed);
 assert.deepEqual(index.pokemon[0],{name:'Necrozma',nickname:'Sun',form:'Dusk Mane',cp:3000,photo:'Photo included'});
 assert.equal(index.pokemon[1].photo,'Photo ID is ambiguous');
 assert.deepEqual(index.teams[0].members.map(m=>m.issue),['','Ambiguous Pokémon ID','Not in this backup']);
 assert.doesNotMatch(JSON.stringify(index),/image\/png|ASr\/|AQID/);
 const match=searchPreview(index,'sun Dusk');
 assert.equal(match.pokemon.length,1);assert.equal(match.teams.length,1);
 assert.equal(searchPreview(index,'Heatran shadow').teams.length,1);
 assert.deepEqual(searchPreview(index,'not-a-match'),{pokemon:[],teams:[]});
 assert.equal(previewIndex(await preview(json(records))).pokemon[0].photo,'Photos not supported by this file');
});

test('version 3 exports and searches named lineups while retaining legacy and default teams',async()=>{
 const teams=[team('Standard'),{...team('Standard',['b']),lineupName:'Solo'},{...team('Standard',['b','a']),lineupName:'Group'}];
 const result=await preview((await build(records,async()=>[photo,undefined],encode,teams)).file);
 assert.equal(result.version,3);
 assert.deepEqual(result.teams,teams);
 assert.equal(result.counts.photos,1);
 assert.equal(result.unresolvedTeams,0);
 assert.deepEqual(searchPreview(previewIndex(result),'heatran solo').teams.map(t=>t.lineupName),['Solo']);
 assert.deepEqual(searchPreview(previewIndex(result),'heatran default').teams.map(t=>t.lineupName),['Default']);
 await assert.rejects(preview(v2(records,[teams[1]])),/lineup name/);
 assert.throws(()=>validate({...result,format:'pokecommand-backup',teams:[teams[1],{...teams[2],lineupName:'sOlO'}]}),/duplicate saved raid teams/);
});

test('combines named variants independently without rebinding a conflicting member ID',async()=>{
 const primary=await build(records,async()=>[undefined,undefined],encode,[team('Standard'),{...team('Standard',['a']),lineupName:'Solo'}]);
 const otherRecords={...records,pokemon:[records.pokemon[0],records.pokemon[1]]};
 const secondary=await build(otherRecords,async()=>[undefined,undefined],encode,[
  {...team('Standard',['b']),lineupName:'sOLO'},{...team('Standard',['b']),lineupName:'Group'}
 ]);
 const combined=await combine(primary.file,secondary.file);
 assert.deepEqual((await preview(combined.file)).teams.map(t=>[t.lineupName,t.members[0].id]),[[undefined,'a'],['Solo','a'],['Group','b']]);
 assert.deepEqual(combined.conflicts,[{kind:'raid team',primary:'Heatran · Standard · Solo',secondary:'Heatran · Standard · sOLO'}]);
 const conflicting={...otherRecords,pokemon:[{...records.pokemon[0],name:'Wrong ID'},records.pokemon[1]]};
 const conflict=await build(conflicting,async()=>[undefined,undefined],encode,[{...team('Standard',['a']),lineupName:'Carry'}]);
 const dropped=await combine(primary.file,conflict.file);
 assert.deepEqual(dropped.omittedTeams.map(t=>t.name),['Heatran · Standard · Carry']);
 assert.deepEqual((await preview(dropped.file)).teams,(await preview(primary.file)).teams);
 assert.equal((await preview((await combine(v2(records,[team('Standard')]),secondary.file)).file)).version,3);
});

test('legacy export uses newer saved records instead of stale tab changes',()=>{
 const loaded=JSON.stringify(records),newer={...records,trainer:'Saved in another tab'};
 const unsaved={...records,trainer:'Only on screen'};
 const result=legacySnapshot({saved:JSON.stringify(newer),loaded,records:unsaved,readable:true});
 assert.deepEqual(result,{records:newer,useSaved:true});
 assert.deepEqual(legacySnapshot({saved:loaded,loaded,records:unsaved,readable:true}),{records:unsaved,useSaved:false});
 assert.deepEqual(legacySnapshot({saved:loaded,loaded,records:unsaved,readable:true,stale:true}),{records,useSaved:true});
 assert.throws(()=>legacySnapshot({saved:null,loaded,records:unsaved,readable:true}),/no longer available/);
 assert.throws(()=>legacySnapshot({saved:'{bad',loaded,records:unsaved,readable:true}),SyntaxError);
 assert.throws(()=>legacySnapshot({saved:'{bad',loaded:'{bad',records:unsaved,readable:false}),/could not be read/);
});

test('plans a Pokémon-only recovery that never replaces same-ID entries',()=>{
 const current=structuredClone(records);
 const source={...records,pokemon:[{id:'a',name:'Edited offline'},{id:'new',name:'Gengar',cp:2400,form:'Mega'}]};
 const before=JSON.stringify(current);
 assert.deepEqual(require('../collection-backup.js').planPokemonRecovery(current,source),
  {add:[source.pokemon[1]],skipped:1});
 assert.equal(JSON.stringify(current),before);
 assert.throws(()=>require('../collection-backup.js').planPokemonRecovery(current,{...source,pokemon:[source.pokemon[1],source.pokemon[1]]}),/repeated/);
 assert.throws(()=>require('../collection-backup.js').planPokemonRecovery(current,{...source,pokemon:[{id:'bad',name:'Gengar',cp:{malformed:1}}]}),/not safe/);
});

test('opens a fixed synthetic v1 download from published 0.13.81',async()=>{
 const {createHash}=require('node:crypto');
 const {protectedKind,unprotect}=require('../collection-backup.js');
 // Frozen output from release 8367410, using entirely fictional records and a public test password.
 // Do not regenerate with the current writer: this catches paired reader/writer incompatibilities.
 const golden=
  'UENCQUNLVVAxCkw+roHXlM3QSzWf2r/LxvOd76wbMpXbXEbUrqBqtvk+zCVUhXeFjkU1kVM9uUL+uyCnyac6xtg6' +
  '5z1Hc4aLW8ETUdS7TnoW2VADrpaKijFs1jrpjxgd9lblbx/KWyxSqVKumTu3EjeGCkus7Argmp7i9w2vBlFpaXgC' +
  'pzYS9zmRvh9E/FK0bc1knbfcoXk7IJ4GndxzlNN2qep7qvWL+2g71r/AgyIu+kWMcMWRHADu41hBl4ctBkT9aOpc' +
  'GQ5PmzDe6sQ4mstzYSzN6LmhEcHOYd0GnCmjuQ0F7RdKIMpEtRmFjSAAQSc7jKm7JSOwSS4/rtILo5CG0BgTkMu0' +
  'FSGcSUZ8PA==';
 const file=new Blob([Buffer.from(golden,'base64')],{type:'application/octet-stream'});
 assert.equal(await protectedKind(file),1);
 const opened=await unprotect(file,'Public test fixture only');
 const digest=createHash('sha256').update(Buffer.from(await opened.arrayBuffer())).digest('hex');
 assert.equal(digest,'4f49a4a35b86b1d7da6733376f4b79ba2a43b3c227a3072fcda1b11615dbf343');
 const sample=await preview(opened);
 assert.deepEqual(sample.records.pokemon,[{id:'synthetic-1',name:'Eevee'}]);
 assert.deepEqual(sample.photos,[{id:'synthetic-1',type:'image/png',data:'ASr/'}]);
});

test('protected backups preserve exact bytes and fail closed on wrong passwords or altered bytes',async()=>{
 const api=require('../collection-backup.js'),pass='Synthetic passphrase for backup testing',versioned={...records,trainer:'Fixture Sky',hunts:[{id:'hunt',name:'Private fixture hunt'}]};
 const team={boss:{kind:'Standard',name:'Fixture boss'},members:[{id:'a',name:'Pikachu'}],lineupName:'Fixture lineup'};
 const {file}=await api.build(versioned,async()=>[photo,undefined],encode,[team],{version:1,name:'Synthetic trainer',level:40});
 const first=await api.formatDownload(file,{password:pass},'fixture');
 assert.equal(first.name,'fixture.pcbackup');
 assert.equal(first.file.type,'application/octet-stream');
 const next=await api.protect(file,pass);
 const bytes=new Uint8Array(await first.file.arrayBuffer());
 assert.equal(await api.protectedKind(first.file),1);
 assert.equal(await api.protectedKind(file),0);
 assert.equal(bytes.length,file.size+54);
 assert.notDeepEqual(bytes,new Uint8Array(await next.arrayBuffer()),'The salt and IV are random');
 const asText=new TextDecoder().decode(bytes);
 for(const secret of ['Fixture Sky','Private fixture hunt','Fixture lineup','Synthetic trainer','ASr/',pass])assert.ok(!asText.includes(secret));
 const opened=await api.unprotect(first.file,pass);
 assert.deepEqual(Buffer.from(await opened.arrayBuffer()),Buffer.from(await file.arrayBuffer()));
 assert.deepEqual((await api.preview(opened)).records,versioned);
 assert.deepEqual((await api.preview(opened)).teams,[team]);
 await assert.rejects(api.unprotect(first.file,'Different synthetic password'),/Wrong password.*Nothing was changed/);
 for(const position of [10,26,bytes.length-1]){
  const changed=Uint8Array.from(bytes);changed[position]^=1;
  await assert.rejects(api.unprotect(new Blob([changed]),pass),/Wrong password.*Nothing was changed/);
 }
 const unsupported=Uint8Array.from(bytes);unsupported[8]=50;
 assert.equal(await api.protectedKind(new Blob([unsupported])),-1);
 await assert.rejects(api.unprotect(new Blob([unsupported]),pass),/not supported/);
 await assert.rejects(api.protect(file,'too short'),/at least 12 characters/);
 const plain=await api.formatDownload(file,{password:null},'fixture');
 assert.equal(plain.name,'fixture.json');assert.equal(plain.file,file);
});

test('combining backups keeps trainer name and level without mixing two profiles',async()=>{
 const api=require('../collection-backup.js');
 const {file}=await build(records,async()=>[photo,undefined],encode,[]);
 const base=JSON.parse(await file.text());
 const p1={version:1,name:'Synthetic primary',level:80};
 const p2={version:1,name:'Synthetic second',level:41};
 const primary=json({...base,stagingProfile:p1});
 const second=json({...base,stagingProfile:p2});
 const fixtures=[
  [primary,second,p1,'primary',1],
  [primary,file,p1,'primary',0],
  [file,second,p2,'secondary',0],
  [file,file,undefined,null,0],
  [primary,json({...base,stagingProfile:{name:p1.name,level:p1.level,version:1}}),p1,'primary',0],
  [json({...base,stagingProfile:{version:1,name:'',level:null}}),second,p2,'secondary',0],
  [json({...base,stagingProfile:null}),second,p2,'secondary',0],
 ];
 for(const [first,next,expected,from,conflictCount] of fixtures){
  const before=await Promise.all([first.text(),next.text()]);
  const result=await api.combine(first,next);
  const previewed=await api.preview(result.file);
  assert.deepEqual(previewed.stagingProfile,expected);
  assert.deepEqual(previewed.records,records);
  assert.deepEqual(previewed.photos,[{id:'a',type:'image/png',data:'ASr/'}]);
  assert.equal(result.profileSource,from);
  assert.equal(result.conflicts.filter(c=>c.kind==='trainer profile').length,conflictCount);
  assert.deepEqual(await Promise.all([first.text(),next.text()]),before);
 }
 const invalid=json({...base,stagingProfile:{version:1,name:'Broken fixture',level:81}});
 await assert.rejects(api.combine(primary,invalid),/Second backup has an unreadable trainer profile.*no combined file/);
 assert.deepEqual((await api.preview(invalid)).records,records,'The file can still be previewed and records recovered without a trainer profile');
 const pass='Fixture Backup Passphrase Only';
 const locked=await api.protect(primary,pass);
 const mixed=await api.combine(await api.unprotect(locked,pass),file);
 const protectedResult=await api.formatDownload(mixed.file,{password:pass},'fixture');
 assert.deepEqual((await api.preview(await api.unprotect(protectedResult.file,pass))).stagingProfile,p1);
});

function manualBackupFormHarness(filename){
 const vm=require('node:vm');
 const source=fs.readFileSync(path.join(__dirname,'..',filename),'utf8');
 const start=source.indexOf('const combineRequests=new WeakMap();');
 const end=source.indexOf('function backupBrowseControls()',start);
 assert.ok(start>=0&&end>start);
 const api={...require('../collection-backup.js')};
 const data=structuredClone(records),saved=new Map([['collection',JSON.stringify(data)],['profile',JSON.stringify({version:1,name:'Synthetic trainer',level:30})]]);
 let teams=[];
 const nodes=new Map(),downloads=[],revoked=[],writes=[],onClose=[];
 const link=()=>({hidden:true,href:'',download:'',hasAttribute(attr){return attr==='href'&&Boolean(this.href)},
  removeAttribute(attr){assert.equal(attr,'href');this.href='';}});
 const node=(key,value={})=>{nodes.set(key,value);return value};
 node('#combinePrimary',{files:[]});node('#combineSecondary',{files:[]});node('#combineStatus',{textContent:''});
 node('#combineConflicts',{hidden:true,replaceChildren(){},append(){}});
 node('#combineDownload',link());node('#photoBackupDownload',link());node('#photoBackupStatus',{textContent:''});
 const dialog={open:true,querySelector:key=>nodes.get(key),querySelectorAll:()=>[nodes.get('[data-backup-prepare]')],
  addEventListener(event,fn){assert.equal(event,'close');onClose.push(fn)}};
 for(const key of ['#combinePrimary','#combineSecondary'])nodes.get(key).closest=()=>dialog;
 const button=()=>({isConnected:true,disabled:false,closest:()=>dialog});
 node('#combinePrepare',button());node('[data-backup-prepare]',button());
 const context=vm.createContext({Blob,data,encode,CollectionBackup:api,KEY:'collection',PARTIES_KEY:'teams',TRAINER_PROFILE_KEY:'profile',
  MAX_TRAINER_LEVEL:80,trainerName:name=>name.trim().slice(0,48),
  RaidParties:{list:()=>teams},
  localStorage:{getItem:k=>saved.get(k)??null,setItem(k,v){writes.push(k);saved.set(k,v)}},
  document:{createElement:()=>({textContent:''})},
  URL:{createObjectURL(file){downloads.push(file);return 'blob:fixture-'+downloads.length},revokeObjectURL:v=>revoked.push(v)}});
 vm.runInContext(source.slice(start,end),context,{filename});
 return {context,api,dialog,nodes,saved,downloads,revoked,writes,data,onClose,setTeams(value){teams=value}};
}
function backupDeferred(){
 let resolve;
 const promise=new Promise(r=>{resolve=r});
 return {resolve,promise};
}

for(const filename of ['index.html','beta/index.html']){
 test(filename+' refuses a stale download while preparing a collection backup',async()=>{
  const variants=[
   [h=>h.saved.set('collection',JSON.stringify({...records,trainer:'Newer fictional collection'})),/collection or a team changed/],
   [h=>h.saved.set('profile',JSON.stringify({version:1,name:'Newer fictional trainer',level:31})),/trainer profile changed/],
   [h=>h.setTeams([{boss:{name:'Arcanine',kind:'Standard'},members:[{id:'a',name:'Pikachu'}]}]),/collection or a team changed/],
   [h=>{h.dialog.open=false},null]
  ];
  for(const [interrupt,warning] of variants){
   const h=manualBackupFormHarness(filename),entered=backupDeferred(),finish=backupDeferred();
   h.api.askBackupPassword=async()=>({password:'Synthetic backup exercise'});
   h.api.formatDownload=async(file,choice,base)=>{entered.resolve();await finish.promise;return require('../collection-backup.js').formatDownload(file,choice,base);};
   const preparing=h.context.preparePhotoBackup(h.nodes.get('[data-backup-prepare]'),false);
   await entered.promise;
   interrupt(h);const savedAfterInterrupt=[...h.saved];
   finish.resolve();await preparing;
   if(warning)assert.match(h.nodes.get('#photoBackupStatus').textContent,warning);
   assert.equal(h.nodes.get('#photoBackupDownload').hidden,true);
   assert.equal(h.nodes.get('#photoBackupDownload').href,'');
   assert.equal(h.nodes.get('[data-backup-prepare]').disabled,false);
   assert.deepEqual(h.downloads,[]);
   assert.deepEqual(h.writes,[]);
   assert.deepEqual([...h.saved],savedAfterInterrupt,'Newer synthetic values are left alone');
   assert.deepEqual(h.data,records);
  }
 });
 test(filename+' cannot publish an old combined download after selected backups change',async()=>{
  const h=manualBackupFormHarness(filename);
  const [first,second,changed]=[json(records),json(records),json({...records,trainer:'New selection'})];
  h.nodes.get('#combinePrimary').files=[first];
  h.nodes.get('#combineSecondary').files=[second];
  const link=h.nodes.get('#combineDownload');
  link.href='blob:previous-download';link.hidden=false;
  h.api.unlockFile=async file=>file;
  h.api.askBackupPassword=async()=>({password:'Synthetic backup exercise'});
  const entered=backupDeferred(),finish=backupDeferred();
  h.api.formatDownload=async(file,choice,base)=>{entered.resolve();await finish.promise;return require('../collection-backup.js').formatDownload(file,choice,base)};
  const preparing=h.context.prepareCombinedBackup(h.nodes.get('#combinePrepare'));
  await entered.promise;
  h.nodes.get('#combineSecondary').files=[changed];
  h.context.clearCombinedBackup(h.nodes.get('#combineSecondary'));
  finish.resolve();await preparing;
  assert.deepEqual(h.revoked,['blob:previous-download']);
  assert.equal(link.hidden,true);
  assert.equal(link.href,'');
  assert.deepEqual(h.downloads,[],'Old encrypted output never gets a URL');
  assert.equal(h.nodes.get('#combinePrepare').disabled,false,'New inputs remain operable');
  assert.deepEqual(h.writes,[]);
  h.api.askBackupPassword=async()=>null;
  await h.context.prepareCombinedBackup(h.nodes.get('#combinePrepare'));
  assert.match(h.nodes.get('#combineStatus').textContent,/No combined backup was downloaded/);
  assert.equal(link.hidden,true);
  assert.deepEqual(h.downloads,[]);
  assert.deepEqual(h.data,records);
  h.api.askBackupPassword=async()=>({password:'Synthetic backup exercise'});
  await h.context.prepareCombinedBackup(h.nodes.get('#combinePrepare'));
  assert.equal(link.hidden,false,'An explicit retry creates one new download');
  assert.match(link.download,/\.pcbackup$/);
  assert.equal(h.downloads.length,1);
  const opened=await require('../collection-backup.js').unprotect(h.downloads[0],'Synthetic backup exercise');
  assert.deepEqual((await preview(opened)).records,records);
  h.onClose.forEach(callback=>callback());
  assert.deepEqual(h.revoked,['blob:previous-download','blob:fixture-1']);
  assert.deepEqual(h.writes,[]);
 });
}

for(const scanner of ['bulk-import.js','beta/bulk-import.js']){
 test(scanner+' review, image-save interruption and protected recovery use the same Pokémon IDs',async()=>{
  const vm=require('node:vm');
  const backup=require('../collection-backup.js');
  const src=fs.readFileSync(path.join(__dirname,'..',scanner),'utf8');
  const start=src.indexOf('function bulkDuplicateKey(');
  const end=src.indexOf('function bulkSelectReview(',start);
  assert.ok(start>=0&&end>start,scanner+' must use the versioned review and commit path');

  const screenshots=[new Blob(['generated proof A'],{type:'image/png'}),new Blob(['generated proof B'],{type:'image/png'})];
  const existing={id:'saved-1',name:'Eevee',form:'',cp:'512',atk:'12',def:'11',hp:'10',nickname:'Keep this local edit'};
  const data={version:1,pokemon:[structuredClone(existing)],hunts:[{id:'example-hunt'}],community:[{id:'example-meetup'}]};
  const original=structuredClone(data);
  const review=[
   {name:'Eevee',form:'',flags:'',cp:'512',currentHP:'70',maxHP:'90',atk:'12',def:'11',hp:'10'},
   {name:'Gengar',form:'',flags:'',cp:'1620',currentHP:'105',maxHP:'101',atk:'15',def:'13',hp:'10'}
  ];
  const photos=new Map([['saved-1',photo]]),messages=[],confirmations=[],events=[];
  let accept=false,canWrite=true,storageAvailable=true,revision=0,assigned=0,photoAttempts=0,closed=0,persisted=structuredClone(data);
  const root={querySelectorAll(selector){
   if(selector==='[data-bulk-include]:checked')return [0,1].map(i=>({dataset:{bulkInclude:String(i)}}));
   const index=selector.match(/^\[data-bulk-row="(\d+)"\]$/)?.[1];
   return Object.entries(review[index]??{}).map(([field,value])=>({dataset:{bulkField:field},value}));
  }};
  const ctx=vm.createContext({
   bulkState:{busy:false,rows:screenshots.map(blob=>({blob}))},data,
   uid:()=> 'candidate-'+(++assigned),dexMap:{eevee:133,gengar:94},
   alert:message=>messages.push(message),confirm:message=>{confirmations.push(message);return accept},
   collectionCanWrite:()=>canWrite,render:()=>{},bulkLog:stage=>events.push(stage),
   document:{getElementById:id=>id==='bulkResults'?root:id==='modal'?{close(){closed++}}:null},
   save:()=>{if(!storageAvailable)throw Error('Synthetic storage full');persisted=structuredClone(data);revision++;return true},
   savePokemonPhoto:async(id,frame)=>{photoAttempts++;if(frame===screenshots[1])throw Error('Synthetic image save interrupted');photos.set(id,frame);}
  });
  vm.runInContext(src.slice(src.indexOf('function bulkCancelGuide('),src.indexOf('function bulkBindGuideDialog(')),ctx,{filename:scanner+' cleanup'});
  vm.runInContext(src.slice(start,end),ctx,{filename:scanner});

  await ctx.bulkCommit();
  assert.match(messages.at(-1),/invalid maximum HP/);
  assert.equal(confirmations.length,0);
  assert.deepEqual(data,original);
  review[1].currentHP='98';
  await ctx.bulkCommit();
  assert.match(confirmations.at(-1),/1 already in your collection/);
  assert.deepEqual(data,original,'Cancelling an ambiguous import must not add or replace records');

  accept=true;canWrite=false;
  await ctx.bulkCommit();
  assert.equal(revision,0);
  assert.equal(photoAttempts,0);
  assert.deepEqual(data,original,'A newer saved revision holds both record and photo writes');
  canWrite=true;storageAvailable=false;
  await ctx.bulkCommit();
  assert.ok(events.includes('import-rolled-back'));
  assert.equal(revision,0);
  assert.equal(photoAttempts,0);
  assert.deepEqual(data,original,'Storage failure restores the original in-memory collection');
  assert.equal(ctx.bulkState.rows.length,2,'Failed save retains the review and original images');

  storageAvailable=true;
  await ctx.bulkCommit();
  assert.equal(revision,1);
  assert.equal(closed,1);
  assert.equal(ctx.bulkState.rows.length,0,'Confirmed import releases its review even without a close event');
  assert.equal(ctx.bulkState.file,null);
  assert.equal(photoAttempts,2);
  assert.equal(ctx.bulkState.busy,false);
  assert.match(messages.at(-1),/Imported 2 Pokémon.*1 appraisal image\(s\) could not be saved/);
  assert.deepEqual(persisted.pokemon[0],existing);
  assert.deepEqual(persisted.hunts,original.hunts);
  assert.deepEqual(persisted.community,original.community);
  const [copiedStats,added]=persisted.pokemon.slice(1);
  assert.equal(copiedStats.name,'Eevee');
  assert.equal(added.name,'Gengar');
  assert.equal(photos.get(copiedStats.id),screenshots[0]);
  assert.equal(photos.has(added.id),false);
  assert.equal(photos.get(existing.id),photo);

  const exportFile=await backup.build(persisted,async ids=>ids.map(id=>photos.get(id)),encode,[]);
  const password='Public synthetic recovery fixture';
  const protectedFile=await backup.protect(exportFile.file,password);
  const decoded=await backup.preview(await backup.unprotect(protectedFile,password));
  assert.deepEqual(decoded.records,persisted);
  assert.deepEqual(decoded.photos,[{id:'saved-1',type:'image/png',data:await encode(photo)},
    {id:copiedStats.id,type:'image/png',data:await encode(screenshots[0])}]);
  const recovery=backup.planPokemonRecovery(original,decoded.records);
  assert.equal(recovery.skipped,1);
  assert.deepEqual(recovery.add,[copiedStats,added]);
  assert.deepEqual(original.pokemon,[existing],'Recovery planning never rewrites the older collection');
 });
}
