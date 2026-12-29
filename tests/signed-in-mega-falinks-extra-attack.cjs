const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const GO=require('../pokedex.js');
const dex=require('../pokedex-data.json');
const {artwork}=require('../pokemon-artwork.js');
const raids=require('../raid-schedule.js');
const falinks=dex.species.find(p=>p.n===870);
const mega=falinks.forms.find(f=>f.id==='mega'),normal=falinks.forms.find(f=>f.id==='normal');
const dynamax=falinks.forms.find(f=>f.id==='dynamax'),costume=falinks.forms.find(f=>f.c==='Costume');
const now=Date.parse('2026-12-25T19:00:00+10:00');
test('Mega Falinks is a verified distinct Fighting form, with separate base catch CP',()=>{
 assert.deepEqual(GO.search(dex,'Mega Falinks').map(r=>[r.p.n,r.form.id]),[[870,'mega']]);
 assert.equal(mega.s,'verified');
 assert.deepEqual(GO.dataOf(falinks,mega).stats,[267,229,163]);
 assert.equal(GO.cp(mega.b,dex.cp['40']),3670);
 assert.deepEqual(GO.dataOf(falinks,mega).types,['Fighting']);
 assert.deepEqual(GO.defensives(dex.typeTable,['Fighting']).weak.map(x=>x.type),['Fairy','Flying','Psychic']);
 assert.deepEqual(raids.catchCP('Mega Falinks','Mega'),{normal:1347,boosted:1683,weather:['Cloudy'],encounter:'Falinks'});
 const boss=raids.lookahead(null,Date.parse('2026-12-23T07:00:00+10:00'),{week:1,resource:'raid'}).find(r=>r.name==='Mega Falinks');
 assert.equal(boss.kind,'Mega');
 assert.equal(boss.cp.normal,1347);
 assert.equal(boss.cp.boosted,1683);
 assert.deepEqual(GO.dataOf(falinks,normal).stats,[193,170,163]);
});
test('Brick Break+ is reference-only for the exact Mega form, not ordinary TM pools',()=>{
 assert.equal(GO.additionalMegaAttack(falinks,mega,now).name,'Brick Break+');
 assert.equal(GO.additionalMegaAttack(falinks,mega,now).upcoming,false);
 assert.equal(GO.additionalMegaAttack(falinks,mega,NaN),null);
 assert.equal(GO.additionalMegaAttack(falinks,{...mega,c:'Costume'},now),null);
 assert.equal(GO.additionalMegaAttack({n:6},mega,now),null);
 for(const f of [normal,dynamax,costume])assert.equal(GO.additionalMegaAttack(falinks,f,now),null);
 for(const f of [normal,mega,dynamax,costume]){
  const names=GO.attacks(dex,falinks,f).find(g=>g.name==='Standard Charged Attacks').moves.map(m=>m.name);
  assert.deepEqual(names,['Super Power','Brick Break','Megahorn']);
 }
 assert.equal(Object.hasOwn(dex.moves,'charged:Brick Break+'),false);
});
test('actual Dex panel and artwork render exact Mega information without invented power',()=>{
 const document={currentScript:{src:'https://fixture.invalid/pokedex.js'},createElement:tag=>({
  tag,children:[],attrs:{},textContent:'',append(...xs){this.children.push(...xs)},setAttribute(k,v){this.attrs[k]=v},addEventListener(){}
 })};
 const context=vm.createContext({document,URL,PokemonArtwork:{artwork},Date});
 const code=fs.readFileSync(require.resolve('../pokedex.js'),'utf8').replace('root.GoPokedex={mount,load};','root.GoPokedex={additionalMegaSection,art};');
 vm.runInContext(code,context);
 const {additionalMegaSection,art}=context.GoPokedex;
 function full(x){return typeof x==='string'?x:[x.textContent,...x.children.map(full)].join(' ')}
 const panel=full(additionalMegaSection(falinks,mega));
 assert.match(panel,/Brick Break\+/);
 assert.match(panel,/any Mega Level while Falinks is Mega Evolved/);
 assert.match(panel,/not a TM option/);
 assert.match(panel,/Power scales with Mega Level/);
 assert.doesNotMatch(panel,/undefined|NaN|Published power/);
 assert.equal(additionalMegaSection(falinks,normal),null);
 assert.equal(additionalMegaSection(falinks,dynamax),null);
 const glalie=dex.species.find(p=>p.n===362);
 const existing=full(additionalMegaSection(glalie,glalie.forms.find(f=>f.id==='mega')));
 assert.match(existing,/170 in Raid Battles.*80 in Trainer Battles/);
 const image=(p,f)=>art(p,f).children.find(x=>x.tag==='img')?.attrs.src;
 assert.match(image(falinks,mega),/10303\.png$/);
 assert.match(image(falinks,normal),/870\.png$/);
 assert.match(image(falinks,dynamax),/870\.png$/);
 const charizard=dex.species.find(p=>p.n===6);
 assert.match(image(charizard,charizard.forms.find(f=>f.id==='megax')),/10034\.png$/);
 assert.match(image(charizard,charizard.forms.find(f=>f.id==='megay')),/10035\.png$/);
});
