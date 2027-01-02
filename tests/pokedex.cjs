const assert=require('node:assert/strict');
const fs=require('node:fs');
const GO=require('../pokedex.js');
const dex=require('../pokedex-data.json');
const p=n=>dex.species.find(x=>x.n===n);
const f=(n,id)=>p(n).forms.find(x=>x.id===id);
const active=p=>p.released==='listed';
assert.ok(dex.species.length>=1000&&dex.species.filter(active).length>=930);
assert.equal(new Set(dex.species.map(x=>x.n)).size,dex.species.length);
for(const p of dex.species){
 assert.ok(p.forms.some(f=>f.id===p.base));
 assert.equal(p.forms.length,new Set(p.forms.map(f=>f.id)).size);
 for(const f of p.forms){
  const ref=GO.dataOf(p,f);
  assert.ok(ref.types.every(t=>Object.hasOwn(dex.typeTable,t)));
  if(f.inherit)assert.ok(p.forms.some(x=>x.id===f.inherit));
  if(f.x)assert.ok(Object.hasOwn(dex.moves,'charged:'+f.x));
 }
}
for(const [n,id,move,types] of [
 [646,'black','Freeze Shock',['Dragon','Ice']],[646,'white','Ice Burn',['Dragon','Ice']],
 [800,'dawnwings','Moongeist Beam',['Psychic','Ghost']],[800,'duskmane','Sunsteel Strike',['Psychic','Steel']],
 [888,'crownedsword','Behemoth Blade',['Fairy','Steel']],[889,'crownedshield','Behemoth Bash',['Fighting','Steel']]
]){
 const form=f(n,id);assert.equal(form.s,'verified');assert.equal(form.x,move);
 assert.deepEqual([...GO.dataOf(p(n),form).types].sort(),types.sort());
 assert.ok(!GO.attacks(dex,p(n),form).some(group=>group.moves.some(m=>m.name===move)));
}
const dawn=GO.defensives(dex.typeTable,f(800,'dawnwings').t);
assert.deepEqual(dawn.weak.filter(x=>x.mult===2.56).map(x=>x.type),['Dark','Ghost']);
const sword=GO.defensives(dex.typeTable,f(888,'crownedsword').t);
assert.equal(sword.resist.find(x=>x.type==='Poison').mult,.625);
assert.ok(![...sword.weak,...sword.resist].some(x=>x.type==='Fighting'));
assert.equal(f(890,'eternamax').s,'boss');
assert.equal(f(800,'ultra').s,'unverified');
assert.equal(f(150,'a').l,'Armored Mewtwo');
assert.equal(f(201,'a').l,'A');
assert.equal(p(201).forms.length,28);
assert.equal(GO.search(dex,'#0800').length,1);
assert.equal(GO.search(dex,'Dawn Wings Necrozma')[0].form.id,'dawnwings');
assert.equal(GO.search(dex,'Crowned Shield')[0].p.n,889);
assert.equal(GO.search(dex,'Black Kyurem')[0].p.n,646);
assert.equal(GO.search(dex,'Shadow Rider','','',true)[0].p.n,898);
assert.equal(GO.search(dex,'Calyrex').length,0);
assert.ok(GO.search(dex,'Calyrex','','',true).length);
assert.equal(GO.search(dex,'Shadow Bulbasaur')[0].p.n,1);
const exactRegional = [
 ['Sandshrew',27,['Ice','Steel']],
 ['Vulpix',37,['Ice']],
 ['Diglett',50,['Ground','Steel']]
];
for(const [name,n,types] of exactRegional){
 for(const variant of ['Shadow','Purified']){
  const results=GO.search(dex,variant+' Alolan '+name);
  assert.equal(results.length,1);
  const {p,form,variants}=results[0];
  assert.equal(p.n,n);
  assert.equal(form.id,'alola');
  assert.equal(variants,variant);
  assert.deepEqual(GO.dataOf(p,form).types,types);
  assert.match(GO.shadowFormEvidence(p,form)[1],/^https:\/\/pokemongo\.com\//);
  assert.ok(GO.search(dex,name,types[0],variant).some(r=>r.form.id==='alola'));
 }
}
const regionalSandshrew=GO.search(dex,'Purified Alolan Sandshrew')[0];
assert.deepEqual(GO.defensives(dex.typeTable,GO.dataOf(regionalSandshrew.p,regionalSandshrew.form).types).weak.filter(x=>x.mult===2.56).map(x=>x.type),['Fighting','Fire']);
const noVariantClaim={...dex,species:[{...p(27),n:9999,shadow:true}]};
assert.equal(GO.search(noVariantClaim,'Alolan Sandshrew','','Shadow',true).length,0);
assert.equal(GO.search(dex,'Alolan Vulpix','','Regional')[0].form.id,'alola');
assert.ok(GO.search(dex,'Charizard','','Max battle').some(r=>r.form.id==='gigantamax'));
assert.ok(GO.search(dex,'Pikachu','','Costume').length>20);
assert.equal(GO.cp([277,220,200],dex.cp['40']),4099);
assert.deepEqual(f(818,'gigantamax').g,['G-Max Hydrosnipe','Water']);
assert.deepEqual(f(25,'gigantamax').g,['G-Max Volt Crash','Electric']);
assert.equal(f(25,'gigantamax').s,'verified');assert.match(f(25,'gigantamax').n,/28 March 2026.*cannot evolve/);
for(const file of ['index.html','beta/index.html','sw.js'])assert.match(fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8'),file.startsWith('beta')?/pokedex\.js\?v=3/:/pokedex\.js\?v=4/);
console.log('Pokédex coverage, exact forms, separate special moves, release uncertainty, matchup multipliers, CP and search passed');

assert.equal(GO.search(dex,'Shiny Pikachu')[0].p.n,25);
// Official Winter Holiday shiny debut: https://pokemongo.com/news/winter-holiday-2026
assert.deepEqual(GO.search(dex,'Shiny Rolycoly').map(row=>[row.p.n,row.form.id]),[[837,'normal']]);
assert.ok(GO.search(dex,'','Electric','',false,true).every(x=>x.p.shiny));
assert.equal(GO.search(dex,'Bulbasaur','','Shadow')[0].variants,'Shadow');
assert.equal(GO.search(dex,'Bulbasaur','','Purified')[0].variants,'Purified');
assert.ok(GO.search(dex,'Shiny Charizard','','Max battle').every(x=>x.p.shiny));
assert.equal(GO.observationFor(150,'normal')[0].hits,21);
assert.equal(GO.observationFor(150,'a').length,0);
assert.match(GO.exceptionFor(150,'a').note,/19 December 2026/);
assert.equal(GO.exceptionFor(150,'normal'),undefined);
assert.equal(GO.shinyBenchmarks.find(o=>o.id==='shadow').den,null);
assert.ok(Math.abs(GO.atLeastOne(20,20)-.6415140775914581)<1e-12);
assert.ok(Math.abs(GO.atLeastOne(1,512)-1/512)<1e-12);
assert.equal(GO.atLeastOne(0,20),0);
assert.equal(GO.atLeastOne(10,null),null);
assert.equal(GO.atLeastOne(-1,20),null);
const interval=GO.shinyInterval(21,400);
assert.ok(interval[0]<.0525&&interval[1]>.0525&&interval[0]>.03&&interval[1]<.09);
console.log('Shiny filters, measured samples, exact-form exception and odds math passed');

// Exact-form collection browse expands a species name or Dex number, but
// excludes boss-only and unverified appearances from the missing list.
const exactForms=(q,n)=>GO.search(dex,q,'','',false,false,true).filter(row=>row.p.n===n).map(row=>row.form.id);
assert.deepEqual(exactForms('Necrozma',800),['normal','dawnwings','duskmane']);
assert.deepEqual(exactForms('800',800),['normal','dawnwings','duskmane']);
assert.deepEqual(exactForms('Zacian',888),['hero','crownedsword']);
assert.ok(GO.search(dex,'','','',false,false,true).every(row=>row.form.s!=='boss'));

require('node:test').test('Wishiwashi battle-state default is not evidence of a captured exact form',()=>{
 const species=p(746);
 assert.equal(species.base,'school');
 for(const record of [{name:'Wishiwashi'},{name:'Wishiwashi',form:'Standard'},{name:'Wishiwashi',form:'Normal'},{name:'Wishiwashi',flags:'Shiny'}]){
  const before=JSON.stringify(record);
  const got=GO.collectionIndex(dex,[record]).get(746);
  assert.deepEqual([...got.keys()],['species']);
  assert.equal(JSON.stringify(record),before);
 }
 const explicitSchool=GO.collectionIndex(dex,[{name:'Wishiwashi',form:'School'}]).get(746);
 assert.deepEqual([...explicitSchool.keys()],['species','school']);
 const explicitSolo=GO.collectionIndex(dex,[{name:'Wishiwashi (Solo)'}]).get(746);
 assert.deepEqual([...explicitSolo.keys()],['species','solo']);
 const conflicting=GO.collectionIndex(dex,[{name:'Wishiwashi (Solo)',form:'School'}]).get(746);
 assert.deepEqual([...conflicting.keys()],['species']);
 const normal=GO.collectionIndex(dex,[{name:'Pikachu'}]).get(25);
 assert.deepEqual([...normal.keys()],['species',p(25).base]);
 // Even when the species is confirmed at debut, neither form is a required
 // exact-form catch until independent encounter evidence is established.
 assert.equal(GO.search(dex,'Wishiwashi','','',true,false,true).length,0);
 const future={...dex,species:[{...species,released:'listed'}]};
 assert.equal(GO.search(future,'Wishiwashi','','',false,false,true).length,0);
 assert.match(GO.wishiwashiBattleNote(species).text,/25% HP or higher.*below 25%.*catch CP are not yet confirmed/);
 assert.equal(GO.wishiwashiBattleNote(p(25)),null);
 assert.match(GO.wishiwashiBattleNote(species).source,/pokemongo\.com\/news\/gone-fishing-2027/);
 const src=fs.readFileSync('pokedex.js','utf8');
 assert.match(src,/const speciesRow=[^;]*!explicitWishiwashiSchool/);
 assert.match(src,/heading\('Battle forms and encounter'\)/);
});

// A Max flag is orthogonal to an ordinary saved form; it must not incorrectly
// satisfy the normal form or guess one of the two Toxtricity variants.
{
 const get=(species,record)=>GO.collectionIndex(dex,[record]).get(species);
 const p=get(25,{name:'Pikachu',form:'Standard',flags:'Gigantamax'});
 assert.ok(p.has('gigantamax'));assert.ok(!p.has('normal'));
 const i=get(818,{name:'Gigantamax Inteleon',form:'Standard',flags:'Shiny'});
 assert.ok(i.get('gigantamax').has('shiny'));assert.ok(!i.has('normal'));
 const a=get(849,{name:'Toxtricity',form:'Amped',flags:'Gigantamax'});
 assert.ok(a.has('gigantamaxamped'));assert.ok(!a.has('amped'));assert.ok(!a.has('gigantamaxlowkey'));
 const b=get(849,{name:'Gigantamax Toxtricity (Low Key)',flags:'Shiny Gigantamax'});
 assert.ok(b.get('gigantamaxlowkey').has('shiny'));assert.ok(!b.has('lowkey'));assert.ok(!b.has('gigantamaxamped'));
 const ambiguous=get(849,{name:'Toxtricity',form:'Standard',flags:'Gigantamax'});
 assert.deepEqual([...ambiguous.keys()],['species']);
 const conflict=get(6,{name:'Charizard',form:'Mega X',flags:'Gigantamax'});
 assert.deepEqual([...conflict.keys()],['species']);
 const mixed=get(25,{name:'Pikachu',form:'Dynamax',flags:'Gigantamax'});
 assert.deepEqual([...mixed.keys()],['species']);
 const shadow=get(25,{name:'Pikachu',flags:'Gigantamax Shadow'});
 assert.deepEqual([...shadow.keys()],['species']);
 const dyn=get(849,{name:'Toxtricity',form:'Low Key',flags:'Dynamax'});
 assert.ok(dyn.has('dynamaxlowkey'));assert.ok(!dyn.has('lowkey'));
 console.log('Exact Max ownership matches recorded status/form, excludes ambiguous or contradictory records, preserves species recognition.');
}

require('node:test').test('official Shadow releases fill exact ordinary form gaps without implying alternate forms or live availability',()=>{
 const groups=[[[95,177,320,622],'greedy-gluttons'],[[484,276,495,498,501,568,659],'fashion-week-taken-over-by-TGR'],[[483,287,686,696,698],'crown-clash-tgr-2025']];
 for(const [numbers,slug] of groups)for(const n of numbers){
  const species=p(n),ordinary=f(n,'normal');
  assert.equal(species.shadow,undefined,'Source map fills missing snapshot flag, not blanket upgrade');
  assert.equal(GO.shadowFormEvidence(species,ordinary)[1],'https://pokemongo.com/news/'+slug);
  for(const variant of ['Shadow','Purified']){
   const hits=GO.search(dex,variant+' '+species.name).filter(r=>r.p.n===n);
   assert.deepEqual(hits.map(r=>[r.form.id,r.variants]),[['normal',variant]]);
   assert.deepEqual(GO.search(dex,String(n),'',variant).map(r=>[r.form.id,r.variants]),[['normal',variant]]);
  }
  for(const variant of species.forms.filter(form=>form.id!=='normal'))assert.equal(GO.shadowFormEvidence(species,variant),undefined);
  assert.deepEqual(GO.dataOf(species,ordinary).types,ordinary.t);
  assert.ok(GO.attacks(dex,species,ordinary).length>=2);
 }
 for(const name of ['Shadow Origin Dialga','Shadow Origin Palkia','Purified Origin Dialga','Purified Origin Palkia'])assert.equal(GO.search(dex,name,'','',true).length,0);
 assert.ok(GO.search(dex,'Origin Palkia').some(r=>r.form.id==='origin'));
 assert.ok(GO.search(dex,'Origin Dialga').some(r=>r.form.id==='origin'));
 const saved=[{name:'Dialga',form:'normal',flags:'Shadow'},{name:'Palkia',form:'normal',flags:'Purified'}];
 const owned=GO.collectionIndex(dex,saved);assert.ok(owned.get(483).get('normal').has('shadow'));assert.ok(!owned.get(483).has('origin'));assert.ok(owned.get(484).get('normal').has('purified'));assert.ok(!owned.get(484).has('origin'));
});

require('node:test').test('Origin adventure moves are displayed separately and searchable only for exact forms',()=>{
 for(const [n,name,move] of [[483,'Dialga','Roar Of Time'],[484,'Palkia','Spacial Rend']]){
  assert.equal(GO.originAdventureAttack(p(n),f(n,'origin')).name,move);
  assert.equal(GO.originAdventureAttack(p(n),f(n,'normal')),null);assert.equal(GO.originAdventureAttack(p(n),f(n,'dynamax')),null);
  assert.equal(dex.moves['charged:'+move].r[0],160);assert.equal(dex.moves['charged:'+move].t,'Dragon');
  assert.ok(!GO.attacks(dex,p(n),f(n,'origin')).some(group=>group.moves.some(m=>m.name===move)));
  assert.equal(GO.specialAttackStatus(dex,{name,form:'origin',charged:move},['charged']),true);
  assert.equal(GO.specialAttackStatus(dex,{name:'Origin Forme '+name,charged:move},['charged']),true);
  assert.equal(GO.specialAttackStatus(dex,{name,form:'normal',charged:move},['charged']),null);
  assert.equal(GO.specialAttackStatus(dex,{name,form:'origin',flags:'Shadow',charged:move},['charged']),null);
  assert.equal(GO.specialAttackStatus(dex,{name,form:'origin',charged:move==='Roar Of Time'?'Spacial Rend':'Roar Of Time'},['charged']),null);
 }
});
