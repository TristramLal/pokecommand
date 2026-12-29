const vm=require('node:vm');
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
  assert.match(source,file.startsWith('beta')?/raid-parties\.js\?v=8/:/raid-parties\.js\?v=10/);
  assert.ok(source.includes(file.startsWith('beta')?beta:prefix));
 }
 assert.match(fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),/raid-parties\.js\?v=10/);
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

test('lineup searches forgive Latin accents and curly apostrophes without altering saved labels',()=>{
 const boss=parties.target('Zekrom','Standard');
 const lineup={boss,lineupName:'Café',members:[{id:'a',name:'Flabébé'},{id:'b',name:'Farfetch’d'}]};
 const other={boss,lineupName:'Other',members:[{id:'c',name:'Pikachu'}]};
 const list=[lineup,other],lookup=parties.ownedById([{id:'a',name:'Flabébé',nickname:'Poké'}]);
 const before=structuredClone(list);
 for(const query of ['cafe flabebe','CAFÉ poke',"farfetch'd",'farfetch‘d'])
  assert.deepEqual(parties.searchLineups(list,lookup,query),[lineup],query);
 assert.deepEqual(parties.searchLineups(list,lookup,'cafe pikachu'),[]);
 assert.deepEqual(list,before);
});

test('GO search represents only the first six distinct confirmed counters and pairs species with its own CP',()=>{
 const target=(id,dex,cp,group='Counters')=>({id,dex,cp,nickname:'Do not copy me & !25',counter:{group}});
 const rows=[target('unknown',29,27,'Needs move info'),target('id-1',25,100),target('id-1',25,999),
  target('id-2',25,200),target('id-3',26,100),target('id-4',150,300),target('id-5',888,400),
  target('id-6',889,500),target('id-7',11,600)];
 const top=parties.recommendRaidLineup(rows,[],[]);
 const {text,broad}=parties.goCounterSearch(top.map(x=>x.p),r=>r.dex);
 const matches=(dex,cp)=>text.split('&').every(clause=>clause.split(',').some(t=>t===String(dex)||t==='cp'+cp));
 assert.equal(broad,false);
 assert.deepEqual(rows.slice(0,-1).filter(r=>matches(r.dex,r.cp)).map(r=>r.cp),[100,200,100,300,400,500]);
 assert.equal(matches(26,200),false);
 assert.equal(matches(150,100),false);
 assert.equal(matches(11,600),false);
 assert.doesNotMatch(text,/id|nickname|999/);
 assert.ok(top.every(x=>x.kind==='moves'));
});
test('GO search includes species-only or CP-only when one input is missing',()=>{
 const rows=Array.from({length:6},(_,i)=>({id:String(i),dex:i===0?null:100+i,cp:i===1?null:300+i,counter:{group:'Counters'}}));
 const result=parties.goCounterSearch(rows,p=>p.dex);
 assert.ok(result.broad);
 assert.match(result.text,/^101,102,103,104,105,cp300&/);
 assert.match(result.text,/cp305/);
 assert.doesNotMatch(result.text,/undefined|NaN/);
 rows[0].cp='cp300&!4*';
 assert.equal(parties.goCounterSearch(rows,p=>p.dex).text,'');
});

test('a partially matched raid team fills with matching types before strongest CP backups',()=>{
 const row=(id,cp,types=[],group='No type match')=>({id,dex:Number(id),cp,typing:{types},counter:{group}});
 const confirmed=row('1',500,[], 'Counters'),double=row('2',700,['Water','Ground']),
  type=row('3',1100,['Water']),cp1=row('4',4300),cp2=row('5','3700'),
  cp3=row('6',3200,[],'Needs move info'),lower=row('7',2100),invalid=row('8','999&cp99');
 const rows=[cp1,invalid,type,cp2,confirmed,double,cp3,lower,cp3];
 const before=JSON.stringify(rows);
 const lineup=parties.recommendRaidLineup(rows,['Water','Ground'],['Ground']);
 assert.deepEqual(lineup.map(x=>[x.p.id,x.kind]),[['1','moves'],['2','type'],['3','type'],['4','cp'],['5','cp'],['6','cp']]);
 assert.equal(lineup[1].type,'Ground');
 const {text}=parties.goCounterSearch(lineup.map(x=>x.p),p=>p.dex);
 assert.equal(text.split('&')[0],'1,2,3,4,5,6');
 assert.equal(JSON.stringify(rows),before);
});
test('a short collection returns only usable owned entries without duplicate or invented picks',()=>{
 const type={id:'1',dex:9,typing:{types:['Water']}},cp={id:'2',dex:25,cp:800};
 const rows=[type,cp,cp,{id:'3',cp:-8},{id:'',cp:9000}];
 const lineup=parties.recommendRaidLineup(rows,['Water'],[]);
 assert.deepEqual(lineup.map(x=>x.p),[type,cp]);
 assert.equal(parties.goCounterSearch(lineup.map(x=>x.p),p=>p.dex).text,'9,25&9,cp800');
 assert.deepEqual(parties.recommendRaidLineup([],['Water'],[]),[]);
 assert.equal(parties.goCounterSearch([],p=>p.dex),null);
});

for(const filename of ['index.html','beta/index.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',filename),'utf8');
 const first=html.indexOf('function raidCoverageReadiness(');
 // Some account branches retain a historical beta shell.
 if(first<0&&filename==='beta/index.html'&&!html.includes('raidCoverageReadinessHTML'))continue;
 const last=html.indexOf('function team(){',first);
 assert.ok(first>=0&&last>first,filename+' must include the readiness helper');
 const ctx=vm.createContext({RaidMovesets:require('../raid-movesets.js'),esc:s=>String(s).replace(/</g,'&lt;')});
 vm.runInContext(html.slice(first,last),ctx);
 const p={id:'sample',name:'Houndoom',nickname:'<Sample>',cp:2400,fast:'Fire Fang',charged:'Flamethrower',typing:{types:['Dark','Fire']},counter:{known:2}};
 const owned={name:'Houndoom',form:'Normal',fast:['Fire Fang','Snarl'],charged:['Flamethrower','Foul Play','Elite fixture'],
  eliteFast:[],eliteCharged:['Elite fixture']};
 const ready=(rows,lo=()=>owned)=>ctx.raidCoverageReadiness(rows,['Dark','Bug'],['Dark'],lo,(p,slot,move)=>move==='Flamethrower'||move==='Fire Fang'?'Fire':'Dark');
 const testRows=[{kind:'cp',p},{kind:'moves',p:{...p,id:'another'}}];
 const coverage=ready(testRows);
 assert.equal(coverage.confirmed,1);
 assert.equal(coverage.unverified,1);
 assert.equal(coverage.empty,4);
 assert.equal(coverage.next.move,'Foul Play');
 assert.equal(coverage.next.slot,'charged');
 assert.match(ctx.raidCoverageReadinessHTML(coverage),/1 of 6.*1 backup.*4 empty slots.*&lt;Sample>.*Foul Play.*before using a TM/);
 assert.equal(ready(testRows,()=>null).next.kind,'search','Absent exact form must not recommend a move');
 assert.equal(ready([{kind:'cp',p:{...p,counter:{known:1}}}]).next.kind,'record','Unknown typing should be checked before move change');
 assert.notEqual(ready([{kind:'cp',p:{...p,charged:'Elite fixture'}}]).next.slot,'charged','Do not propose replacing a limited move');
 assert.equal(ready(Array.from({length:6},(_,i)=>({kind:'moves',p:{...p,id:'confirmed-'+i}}))).next,null);
 assert.equal(p.charged,'Flamethrower','Suggestions do not modify recorded attacks');
}
console.log('Raid readiness distinguishes gaps from unknowns and excludes limited move substitutions');

test('GO team searches produce the expected union of species/CP pairs across missing and repeated fields',()=>{
 // Interpret the documented app syntax: comma alternatives within each
 // clause, with every &-separated clause required. The expected result is
 // computed independently as the union of each selected roster record.
 const dexes=[25,26,150,249],powers=[100,200,300,400];
 let seed=20261219;
 const choose=items=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return items[(seed>>>16)%items.length]};
 for(let fixture=0;fixture<256;fixture++){
  const rows=Array.from({length:1+(fixture%6)},(_,i)=>{
   const kind=choose(['both','both','species','cp']);
   return {id:'synthetic-'+i,dex:kind==='cp'?null:choose(dexes),cp:kind==='species'?null:choose(powers)};
  });
  const result=parties.goCounterSearch(rows,p=>p.dex);
  assert.ok(result?.text&&result.text.length<=300);
  assert.equal(result.broad,rows.some(r=>!r.dex||!r.cp));
  const clauses=result.text.split('&').map(clause=>clause.split(','));
  assert.ok(clauses.every(tokens=>tokens.every(token=>/^(?:cp)?[1-9]\d*$/.test(token))));
  for(const dex of [...dexes,999])for(const cp of [...powers,999]){
   const a=clauses.every(tokens=>tokens.includes(String(dex))||tokens.includes('cp'+cp));
   const b=rows.some(r=>(r.dex===null||r.dex===dex)&&(r.cp===null||r.cp===cp));
   assert.equal(a,b,'Unexpected match on fixture '+fixture+' for #'+dex+' at CP '+cp+': '+result.text);
  }
  assert.deepEqual(parties.goCounterSearch([...rows].reverse(),r=>r.dex).text.split('&').map(s=>s.split(',').sort().join(',')).sort(),
    clauses.map(tokens=>[...tokens].sort().join(',')).sort(),'Search coverage must not depend on team ordering');
 }
});

test('saved lineup GO search follows the saved IDs and current collection stats without copying labels',()=>{
 const picks=[{id:'private-a',name:'Pikachu',nickname:'Not pasted',dex:25,cp:700},
  {id:'private-b',name:'Raichu',form:'Alola',dex:26,cp:1350}];
 const other={id:'unpicked',name:'Other Raichu',dex:26,cp:700};
 const party={boss:{name:'Fixture boss',kind:'Standard'},lineupName:'Custom saved team',
  members:[{id:picks[1].id,name:'Previous Raichu label',cp:111},{id:picks[0].id,name:'Previous Pikachu label'}]};
 const initial=structuredClone([party,picks,other]);
 const lookup=parties.ownedById([...picks,other]);
 const exact=parties.savedGoSearch(party,lookup,p=>p.dex);
 assert.deepEqual(exact,parties.goCounterSearch([picks[1],picks[0]],p=>p.dex));
 assert.match(exact.text,/cp1350/);
 assert.doesNotMatch(exact.text,/111|private|label|team|unpicked/);
 const accepts=(data,dex,cp)=>data.split('&').every(clause=>clause.split(',').some(t=>t===String(dex)||t==='cp'+cp));
 assert.equal(accepts(exact.text,26,700),false);
 assert.deepEqual([party,picks,other],initial);
 assert.match(parties.savedGoSearch(party,parties.ownedById([picks[0]]),p=>p.dex).reason,/replace missing Pokémon/);
 assert.match(parties.savedGoSearch(party,parties.ownedById([...picks,picks[0]]),p=>p.dex).reason,/replace missing Pokémon/);
 assert.equal(parties.savedGoSearch({members:[party.members[0],party.members[0]]},lookup,p=>p.dex).text,'');
 const noStats={id:picks[1].id,name:'Unknown'};
 assert.equal(parties.savedGoSearch(party,parties.ownedById([picks[0],noStats]),p=>p.dex).text,'');
});
