const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const parties=require('../raid-parties.js');
const prefix='pokecommand:raid-party:v1:',beta='pokecommand-beta:raid-party:v1:';
const owned=[{id:'a',name:'Pikachu'},{id:'b',name:'Eevee'},...Array.from({length:6},(_,i)=>({id:String(i),name:'Counter '+i}))];
const storage=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i],setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)}};

test('keeps a local lineup for each exact form and raid type without changing the collection',()=>{
 const s=storage(),snapshot=structuredClone(owned);
 const heatran=parties.target('Heatran','Standard'),shadow=parties.target('Heatran','Shadow'),therian=parties.target('Landorus (Therian)','Standard');
 parties.save(s,prefix,heatran,['b','a'],owned);
 parties.save(s,prefix,shadow,['a'],owned);
 parties.save(s,prefix,therian,['0'],owned);
 assert.deepEqual(parties.list(s,prefix).map(p=>[p.boss.name,p.boss.kind,p.members.map(m=>m.id)]),[
  ['Heatran','Shadow',['a']],['Heatran','Standard',['b','a']],['Landorus (Therian)','Standard',['0']]
 ]);
 assert.deepEqual(owned,snapshot);
 assert.equal(parties.list(s,beta).length,0);
 parties.remove(s,prefix,heatran);
 assert.equal(parties.list(s,prefix).length,2);
});

test('requires one to six unique, owned, unambiguous members and excludes Max',()=>{
 const s=storage(),boss=parties.target('Heatran','Standard');
 for(const ids of [[],['a','a'],['lost'],['a','b','0','1','2','3','4']])assert.throws(()=>parties.save(s,prefix,boss,ids,owned));
 assert.throws(()=>parties.save(s,prefix,boss,['a'],[...owned,{id:'a',name:'Other Pikachu'}]),/ambiguous/);
 assert.throws(()=>parties.target('Heatran','Max'),/Standard, Shadow or Mega/);
 assert.equal(s.length,0);
});

test('reports invalid saves without erasing a prior lineup and tolerates corrupted unrelated storage',()=>{
 const s=storage(),boss=parties.target('Heatran','Standard');
 parties.save(s,prefix,boss,['a'],owned);
 s.setItem(prefix+'broken','invalid');
 s.setItem=()=>{throw Error('quota')};
 assert.throws(()=>parties.save(s,prefix,boss,['b'],owned),/quota/);
 assert.deepEqual(parties.list(s,prefix)[0].members,[{id:'a',name:'Pikachu'}]);
});

test('stable and beta keep separate keys and cache the shared party module',()=>{
 for(const file of ['index.html','beta/index.html']){
  const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  assert.match(source,/raid-parties\.js\?v=5/);
  assert.ok(source.includes(file.startsWith('beta')?beta:prefix));
 }
 assert.match(fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),/raid-parties\.js\?v=5/);
});

test('formats the exact boss and raid type, order, forms and missing members without private record fields',()=>{
 const collection=[
  {id:'secret-id-1',name:'Necrozma',form:'Dusk Mane',nickname:'Moon\n Blade',photo:'hidden-photo'},
  {id:'secret-id-2',name:'Tornadus (Therian)',form:'Therian'},
  {id:'duplicate-id',name:'First'},{id:'duplicate-id',name:'Second'}
 ];
 const party={boss:parties.target('Landorus (Therian)','Shadow'),members:[
  {id:'secret-id-2',name:'Older name'},{id:'secret-id-1',name:'Older nickname'},
  {id:'gone',name:'Glaceon\u2028'},{id:'duplicate-id',name:'Zekrom'}
 ]};
 const before=structuredClone({party,collection});
 const text=parties.lineupText(party,parties.ownedById(collection),p=>p.form);
 assert.equal(text,[
  'Landorus (Therian) · Shadow raid lineup','1. Tornadus (Therian)','2. Necrozma (Dusk Mane) · Moon Blade',
  '3. Glaceon (missing from collection)','4. Zekrom (missing from collection)'
 ].join('\n'));
 assert.deepEqual({party,collection},before);
});

test('saves named variants without moving the default key or overwriting a duplicate',()=>{
 const s=storage(),boss=parties.target('Landorus (Therian)','Standard');
 const shadow=parties.target('Landorus (Therian)','Shadow');
 const originalKey=prefix+'["Standard","landorus (therian)"]';
 parties.save(s,prefix,boss,['a'],owned);
 const defaultBytes=s.getItem(originalKey);
 parties.save(s,prefix,boss,['b'],owned,' Solo  team ',true);
 parties.save(s,prefix,boss,['0','a'],owned,'Group',true);
 parties.save(s,prefix,shadow,['b'],owned,'Group',true);
 assert.throws(()=>parties.save(s,prefix,boss,['a'],owned,'soLO TEAM',true),/already exists/);
 for(const invalid of ['', 'Default', 'X'.repeat(49)])assert.throws(()=>parties.save(s,prefix,boss,['a'],owned,invalid,true),/lineup name/);
 const named=parties.list(s,prefix).find(p=>p.lineupName==='Solo team');
 assert.equal(parties.lineupText(named,parties.ownedById(owned)),'Landorus (Therian) · Standard raid lineup (Solo team)\n1. Eevee');
 parties.save(s,prefix,boss,['a','b'],owned,'Group');
 parties.remove(s,prefix,boss,'solo team');
 assert.deepEqual(parties.list(s,prefix).map(p=>[p.boss.kind,p.lineupName,p.members.map(m=>m.id)]),[
  ['Shadow','Group',['b']],['Standard',undefined,['a']],['Standard','Group',['a','b']]
 ]);
 assert.equal(s.getItem(originalKey),defaultBytes);
 assert.deepEqual(parties.list(s,beta),[]);
});

test('reorders adjacent members without mutating the saved order or changing membership',()=>{
 const original=['a','b','c'];
 const draft=parties.moveMember(original,0,1);
 assert.deepEqual(draft,['b','a','c']);
 assert.deepEqual(original,['a','b','c']);
 assert.deepEqual(parties.moveMember(draft,2,-1),['b','c','a']);
 for(const [index,direction] of [[0,-1],[2,1],[1,50],[1,0],[-1,1],[0.5,1]]){
  assert.equal(parties.moveMember(original,index,direction),original);
 }
});

test('searches lineups by exact display labels and member information, not private IDs',()=>{
 const boss=parties.target('Tornadus (Therian)','Shadow');
 const legacy={boss,members:[{id:'a',name:'Stale display'}]};
 const group={boss,lineupName:'Group',members:[{id:'private-record-id',name:'Missing Zekrom'}]};
 const list=[legacy,group],live=parties.ownedById([{id:'a',name:'Necrozma',nickname:'Moon',form:'Dusk Mane'}]);
 assert.deepEqual(parties.searchLineups(list,live,'therian DEFAULT moon dusk'),[legacy]);
 assert.deepEqual(parties.searchLineups(list,live,'group zekrom shadow'),[group]);
 assert.deepEqual(parties.searchLineups(list,live,'private-record-id'),[]);
 assert.deepEqual(parties.searchLineups(list,live,'mega'),[]);
 assert.deepEqual(parties.searchLineups(list,live,'   '),list);
});
