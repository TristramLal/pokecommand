'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {exactForm,cyclePowerPerSecond,evaluate}=require('../raid-movesets.js');
const fast={type:'Steel',power:10,energy:50,duration:1000};
const charged={type:'Steel',power:30,energy:-100,duration:1000};
const record={name:'Tinkaton',form:'Normal',fast:['Test Fast'],charged:['Test Charged','Second Charged'],eliteFast:[],eliteCharged:[]};
const stats={fast:{'test fast':fast},charged:{'test charged':charged,'second charged':{...charged,power:20}}};

test('estimates a repeatable fast/charged energy cycle with STAB, carrying energy but not exceeding the cap',()=>{
 assert.equal(cyclePowerPerSecond(fast,charged,['Fairy','Steel']),20);
 assert.equal(cyclePowerPerSecond(fast,charged,['Fairy']),50/3);
 assert.equal(cyclePowerPerSecond({...fast,energy:60},charged,['Steel']),20,'Energy above the cap does not survive');
 assert.equal(cyclePowerPerSecond({...fast,energy:0},charged,['Steel']),null);
 assert.equal(cyclePowerPerSecond(fast,{...charged,energy:100},['Steel']),null);
});

test('rates pairs independently, normalizes to the strongest regular pair, and does not cap verified legacy at 100%',()=>{
 const pokemon={name:'Tinkaton',fast:'Test Fast',charged:'Gigaton Hammer'};
 const before=structuredClone({pokemon,record,stats});
 const result=evaluate({pokemon,species:[record],types:['Steel'],stats});
 assert.equal(result.status,'ready');
 assert.equal(result.benchmark.charged,'Test Charged');
 assert.equal(result.pairs.find(x=>x.charged==='Test Charged').percent,100);
 assert.equal(result.pairs.find(x=>x.charged==='Second Charged').percent,80);
 assert.equal(result.selected.limited,true);
 assert.ok(result.selected.percent>100);
 assert.deepEqual({pokemon,record,stats},before);
 assert.equal(evaluate({pokemon:{...pokemon,charged:'unlisted'},species:[record],types:['Steel'],stats}).selected,undefined);
 assert.equal(evaluate({pokemon,species:[record],types:['Steel'],stats:{...stats,charged:{'test charged':charged}}}).status,'data');
});
test('never uses a move to infer the form and refuses conflicting exact forms',()=>{
 const species=['Incarnate','Therian'].map(form=>({...record,name:'Thundurus',form}));
 assert.equal(exactForm({name:'Thundurus',fast:'Test Fast'},species).record,null);
 assert.equal(exactForm({name:'Thundurus (Therian)',form:'Incarnate'},species).record,null);
 assert.equal(exactForm({name:'Thundurus (Incarnate)'},species).record.form,'Incarnate');
});
test('loads rating helper in stable and Beta and caches it in the stable worker',()=>{
 for(const source of ['index.html','beta/index.html','sw.js']){
  assert.match(fs.readFileSync(path.join(__dirname,'..',source),'utf8'),/raid-movesets\.js\?v=7/);
 }
});
test('plain legendary moves do not use Apex stats or match a plus variant',()=>{
 for(const [name,move,type,basePower,apexPower,duration] of [
  ['Lugia','Aeroblast','Flying',180,225,3500],
  ['Ho-Oh','Sacred Fire','Fire',120,155,2500],
 ]){
  const entry={...record,name,eliteCharged:[move]};
  const base={type,power:basePower,energy:-100,duration};
  // PoGoAPI labels the base, +, and ++ rows identically. A legacy
  // name-only cache picks the last (++), not the ordinary move.
  const cache={...stats,charged:{...stats.charged,[move.toLowerCase()]:{...base,power:apexPower}}};
  const pokemon={name,fast:'Test Fast',charged:move};
  const input={pokemon,species:[entry],types:[type],stats:cache};
  const result=evaluate(input);
  assert.equal(result.selected.dps,cyclePowerPerSecond(fast,base,[type]));
  assert.equal(evaluate({...input,pokemon:{...pokemon,charged:move+'++'}}).selected,undefined);
 }
});
test('canonicalizes known Apex reference rows without relabeling the plain moves',()=>{
 const {chargedReferenceName}=require('../raid-movesets.js');
 for(const [name,ids] of [['Aeroblast',[335,360,361]],['Sacred Fire',[358,362,363]]]){
  const [plain,apex,purified]=ids;
  assert.equal(chargedReferenceName(name,plain),name);
  assert.equal(chargedReferenceName(name,apex),name+'+');
  assert.equal(chargedReferenceName(name,purified),name+'++');
  assert.equal(chargedReferenceName(name+'++',purified),name+'++');
 }
 assert.equal(chargedReferenceName('Fly',360),'Fly');
});
test('editor can get known moves before battle stats arrive without mutating the form',()=>{
 const {referenceMoves}=require('../raid-movesets.js');
 const before=structuredClone(record);
 const result=referenceMoves(record);
 assert.deepEqual(result.fast,['Test Fast']);
 assert.deepEqual(result.charged,['Test Charged','Second Charged']);
 assert.deepEqual(result.eliteCharged,['Gigaton Hammer']);
 assert.deepEqual(record,before);
});
test('derives both Pokémon types only for the exact form, preserving applicable saved fallback',()=>{
 const {pokemonTyping}=require('../raid-movesets.js');
 const rows=[{name:'Raichu',form:'Normal',types:['Electric']},{name:'Raichu',form:'Alola',types:['Electric','Psychic']}];
 const recorded={name:'Raichu',form:'Normal',type1:'Electric',type2:'Water'};
 assert.deepEqual(pokemonTyping(recorded,recorded,rows),{types:['Electric'],source:'reference'});
 assert.deepEqual(pokemonTyping({...recorded,form:'Alola'},recorded,rows),{types:['Electric','Psychic'],source:'reference'});
 assert.deepEqual(pokemonTyping({name:'Raichu (Alola)'},null,rows).types,['Electric','Psychic']);
 assert.deepEqual(pokemonTyping({name:'Raichu (Alola)',form:'Normal'},recorded,rows).types,[]);
 assert.deepEqual(pokemonTyping({...recorded,form:'unknown'},recorded,rows).types,[]);
 assert.deepEqual(pokemonTyping(recorded,recorded,undefined).types,['Electric','Water']);
});
test('derives move type by slot, does not assume Hidden Power type or carry an unrelated override',()=>{
 const {attackTyping}=require('../raid-movesets.js');
 const original={name:'Raichu',form:'Normal',fast:'Hidden Power',fastType:'Ice',charged:'Thunder Punch',chargedType:'Dragon'};
 const stats={fast:{'hidden power':{type:'Normal'},'volt switch':{type:'Electric'}},charged:{'thunder punch':{type:'Electric'},'psychic':{type:'Psychic'},'aura wheel electric':{type:'Dark'}}};
 assert.equal(attackTyping(original,original,'fast',stats),'Ice');
 assert.equal(attackTyping({...original,form:'Alola'},original,'fast',stats),'');
 assert.equal(attackTyping({...original,fast:'Volt Switch'},original,'fast',stats),'Electric');
 assert.equal(attackTyping(original,original,'charged',stats),'Electric');
 assert.equal(attackTyping({...original,charged:'Future move'},original,'charged',stats),'');
 assert.equal(attackTyping({...original,charged:'Aura Wheel Electric'},original,'charged',stats),'Electric');
 assert.equal(attackTyping({...original,charged:'Gigaton Hammer'},original,'charged',stats),'Steel');
 assert.equal(attackTyping({charged:'Psychic'},null,'fast',stats),'');
});
test('fusion signatures appear only for the exact fused form without changing its regular benchmark',()=>{
 const input=[
  ['Necrozma','Dusk_mane','Dusk Mane Necrozma','Sunsteel Strike','Steel'],
  ['Necrozma','Dawn_wings','Dawn Wings Necrozma','Moongeist Beam','Ghost'],
  ['Kyurem','Black','Black Kyurem','Freeze Shock','Ice'],
  ['Kyurem','White','White Kyurem','Ice Burn','Ice'],
 ];
 const species=input.map(([name,form])=>({...record,name,form})).concat(['Necrozma','Kyurem'].map(name=>({...record,name})));
 for(const [name,form,alias,move,type] of input){
  const pokemon={name,form,fast:'Test Fast',charged:move};
  const args={pokemon,species,types:[type],stats};
  const result=evaluate(args);
  assert.equal(result.status,'ready');
  assert.equal(result.selected?.signature,'Fusion signature');
  assert.equal(result.benchmark.charged,'Test Charged');
  assert.equal(evaluate({...args,pokemon:{...pokemon,name:alias,form:''}}).selected?.signature,'Fusion signature');
  assert.equal(evaluate({...args,pokemon:{...pokemon,name:alias,form:'Normal'}}).status,'form');
  assert.equal(evaluate({...args,pokemon:{...pokemon,form:'Normal'}}).selected,undefined);
 }
 const black=species.find(r=>r.form==='Black');
 black.charged.push('Freeze Shock','Ice Burn');
 const result=evaluate({pokemon:{name:'Black Kyurem',fast:'Test Fast',charged:'Freeze Shock'},species,types:['Ice'],stats});
 assert.equal(result.charged.filter(m=>m.name==='Freeze Shock').length,1);
 assert.equal(result.charged.some(m=>m.name==='Ice Burn'),false);
 assert.equal(result.benchmark.charged,'Test Charged');
});
test('Crowned signature moves appear only on matching Crowned forms under all supported name spellings',()=>{
 const defs=[['Zacian','Crowned_sword','Behemoth Blade'],['Zamazenta','Crowned_shield','Behemoth Bash']];
 const rows=defs.flatMap(([name,form])=>[{...record,name,form},{...record,name,form:'Hero'}]);
 for(const [name,form,charged] of defs){
  const args={species:rows,types:['Steel'],stats};
  const fast='Test Fast';
  for(const pokemon of [{name,form},{name:'Crowned '+name},{name:form.replace('_',' ')+' '+name},{name:name+' (Crowned)'}]){
   const result=evaluate({...args,pokemon:{...pokemon,fast,charged}});
   assert.equal(result.selected?.signature,'Crowned signature');
   assert.equal(result.benchmark.charged,'Test Charged');
  }
  for(const pokemon of [{name,form:'Hero'},{name:'Crowned '+name,form:'Hero'},{name}]){
   assert.equal(evaluate({...args,pokemon:{...pokemon,fast,charged}}).selected,undefined);
  }
 }
});
test('form choices use only the named species, combine caches and deduplicate reference spellings',()=>{
 const {formChoices,formSubject}=require('../raid-movesets.js');
 const moves=[{name:'Necrozma',form:'Dawn_wings'},{name:'Necrozma',form:'Normal'},{name:'Kyurem',form:'White'}];
 const types=[{name:'Necrozma',form:'Dawn Wings'},{name:'Necrozma',form:'Dusk_mane'},{name:'Kyurem',form:'Black'}];
 assert.deepEqual(formChoices('Dawn Wings Necrozma',moves,types),['Dawn_wings','Normal','Dusk_mane']);
 assert.deepEqual(formChoices('Kyurem (White)',moves,types),['White','Black']);
 assert.deepEqual(formChoices('Kyur',moves,types),[]);
 assert.deepEqual(formChoices('Raichu'),[]);
 assert.equal(formSubject('Crowned Sword Zacian').species,'Zacian');
 assert.equal(formSubject('Black Kyurem (White)').conflict,true);
 assert.equal(formSubject('Zamazenta (Crowned)').implied,'crowned shield');
});

test('Tyranitar includes the officially added Dragon Breath in stale standard and Mega records',()=>{
 const dex=require('../pokedex-data.json');
 const {referenceMoves}=require('../raid-movesets.js');
 const t=dex.species.find(p=>p.n===248);
 const base=t.forms.find(f=>f.id==='normal');
 const pool=base.m;
 const source={name:'Tyranitar',form:'Normal',fast:['Bite','Iron Tail'],charged:pool[1],eliteFast:['Smack Down'],eliteCharged:[]};
 const tab=slot=>Object.fromEntries(Object.entries(dex.moves).filter(([key,row])=>key.startsWith(slot+':')&&row.r).map(([key,row])=>[key.split(':')[1].toLowerCase(),{type:row.t,power:row.r[0],energy:row.r[1],duration:row.r[2]}]));
 const metrics={fast:tab('fast'),charged:tab('charged')};
 const before=structuredClone(source);
 for(const form of ['Normal','Mega']){
  const row={...source,form};
  const fixed=referenceMoves(row);
  assert.deepEqual(fixed.fast,['Bite','Iron Tail','Dragon Breath']);
  assert.deepEqual(fixed.eliteFast,['Smack Down']);
  const result=evaluate({pokemon:{name:'Tyranitar',form,fast:'Dragon Breath',charged:'Brutal Swing'},species:[row],types:['Rock','Dark'],stats:metrics});
  assert.equal(result.status,'ready');
  assert.ok(result.selected.percent>0);
  assert.equal(result.selected.limited,false);
 }
 assert.deepEqual(source,before);
 assert.deepEqual(referenceMoves({...source,fast:[...source.fast,'Dragon Breath']}).fast,['Bite','Iron Tail','Dragon Breath']);
 assert.deepEqual(referenceMoves({...source,eliteFast:['Dragon Breath']}).fast,source.fast);
 assert.deepEqual(referenceMoves({...source,name:'Larvitar'}).fast,source.fast);
 assert.deepEqual(referenceMoves({...source,form:'Unknown'}).fast,source.fast);
 assert.deepEqual(pool[0],['Bite','Iron Tail','Dragon Breath']);
 assert.deepEqual(pool[2],['Smack Down']);
 assert.equal(t.forms.find(f=>f.id==='mega').inherit,'normal');
});

// Official Daydream Destinations: https://pokemongo.com/news/go-battle-league-daydream-destinations
test('Daydream availability is included in exact Pokédex forms and stale reference options',()=>{
 const dex=require('../pokedex-data.json'),{referenceMoves}=require('../raid-movesets.js');
 const rows=[["Eelektrik","normal","charged","Lunge"],["Eelektross","normal","charged","Lunge"],["Flaaffy","normal","fast","Thunder Shock"],["Eelektrik","normal","fast","Volt Switch"],["Boltund","normal","fast","Volt Switch"],["Electabuzz","normal","charged","Wild Charge"],["Golem","alola","charged","Brick Break"],["Beartic","normal","charged","Brick Break"],["Electabuzz","normal","charged","Cross Chop"],["Garganacl","normal","charged","Dynamic Punch"],["Electabuzz","normal","fast","Karate Chop"],["Sudowoodo","normal","fast","Low Kick"],["Carracosta","normal","fast","Low Kick"],["Staraptor","normal","charged","Blaze Kick"],["Drampa","normal","charged","Heat Wave"],["Boltund","normal","charged","Dig"],["Graveler","alola","charged","Earth Power"],["Regice","normal","charged","Ice Beam"],["Starmie","normal","charged","Triple Axel"],["Flamigo","normal","charged","Triple Axel"],["Litleo","normal","charged","Swift"],["Pyroar","normal","charged","Swift"],["Pyroar","female","charged","Swift"],["Eelektross","normal","charged","Psychic Fangs"],["Tyrunt","normal","charged","Psychic Fangs"],["Boltund","normal","charged","Psychic Fangs"],["Regirock","normal","charged","Meteor Beam"],["Graveler","alola","charged","Rock Slide"],["Golem","alola","charged","Rock Slide"],["Armaldo","normal","charged","Rock Slide"],["Carracosta","normal","charged","Rock Slide"],["Eelektrik","normal","charged","Aqua Tail"],["Hariyama","normal","charged","Chilling Water"],["Abomasnow","normal","charged","Chilling Water"],["Avalugg","normal","charged","Chilling Water"],["Palossand","normal","charged","Chilling Water"],["Omastar","normal","charged","Scald"],["Wartortle","normal","fast","Waterfall"]];
 for(const [name,form,slot,move] of rows){
  const species=dex.species.find(v=>v.name===name),entry=species.forms.find(v=>v.id===form);
  const n=slot==='fast'?0:1,legacy=n?'eliteCharged':'eliteFast';
  assert.ok(entry.m[n].includes(move),name+' '+form+' '+move);
  assert.ok(dex.moves[slot+':'+move].r.length===3);
  const stale={name,form:form==='alola'?'Alola':form==='female'?'Female':'Normal',fast:[],charged:[],eliteFast:[],eliteCharged:[]};
  assert.ok(referenceMoves(stale)[slot].includes(move),name+' '+move);
  assert.deepEqual(stale[slot],[]);
  const already={...stale,[slot]:[move]},elite={...stale,[legacy]:[move]};
  assert.equal(referenceMoves(already)[slot].filter(v=>v===move).length,1);
  assert.ok(!referenceMoves(elite)[slot].includes(move));
  assert.ok(!referenceMoves({...stale,form:'Unknown'})[slot].includes(move));
  if(form==='alola'){
   assert.ok(!referenceMoves({...stale,form:'Normal'})[slot].includes(move));
   assert.ok(!species.forms.find(v=>v.id==='normal').m[n].includes(move)||move==='Rock Slide');
  }
 }
 assert.ok(!referenceMoves({name:'Avalugg',form:'Hisuian',fast:[],charged:[]}).charged.includes('Chilling Water'));
 assert.ok(referenceMoves({name:'Electabuzz',form:'Dynamax',fast:[],charged:[]}).charged.includes('Wild Charge'));
 assert.ok(referenceMoves({name:'Abomasnow',form:'Mega',fast:[],charged:[]}).charged.includes('Chilling Water'));
});

// Official Precious Paths: https://pokemongo.com/news/go-battle-league-precious-paths
test('Precious Paths availability is included in exact Pokédex forms and stale reference options',()=>{
 const dex=require('../pokedex-data.json'),{referenceMoves}=require('../raid-movesets.js');
 const rows=[["Ursaluna","normal","fast","Smack Down"],["Ursaluna","normal","charged","Play Rough"],["Gogoat","normal","charged","Rock Slide"],["Dhelmise","normal","charged","Brutal Swing"],["Tentacruel","normal","charged","Payback"],["Houndstone","normal","charged","Play Rough"],["Doublade","normal","fast","Shadow Claw"],["Doublade","normal","charged","Sacred Sword"],["Ludicolo","normal","fast","Astonish"],["Samurott","hisuian","charged","Sacred Sword"],["Kartana","normal","charged","Sacred Sword"],["Kartana","normal","fast","Fury Cutter"],["Blaziken","normal","charged","Aura Sphere"],["Blaziken","normal","fast","Ember"],["Regidrago","normal","charged","Vice Grip"],["Milotic","normal","charged","Aqua Tail"],["Lumineon","normal","charged","Aqua Tail"],["Suicune","normal","fast","Water Gun"],["Hydreigon","normal","charged","Fly"],["Glalie","normal","fast","Powder Snow"],["Kyogre","normal","charged","Avalanche"],["Cetitan","normal","charged","Icicle Spear"],["Aerodactyl","normal","fast","Dragon Breath"],["Lucario","normal","charged","Meteor Mash"],["Dachsbun","normal","fast","Fire Fang"],["Ludicolo","normal","charged","Weather Ball Water"],["Bronzong","normal","charged","Weather Ball Water"],["Lunatone","normal","charged","Weather Ball Ice"],["Solrock","normal","charged","Weather Ball Fire"],["Cetitan","normal","charged","Super Power"],["Dudunsparce","two","fast","Dragon Tail"],["Dudunsparce","two","charged","Body Slam"],["Dudunsparce","three","fast","Dragon Tail"],["Dudunsparce","three","charged","Body Slam"],["Gourgeist","average","fast","Incinerate"],["Gourgeist","large","fast","Incinerate"],["Gourgeist","small","fast","Incinerate"],["Gourgeist","super","fast","Incinerate"]];
 for(const [name,form,slot,move] of rows){
  const species=dex.species.find(v=>v.name===name),entry=species.forms.find(v=>v.id===form);
  const n=slot==='fast'?0:1,legacy=n?'eliteCharged':'eliteFast';
  assert.ok(entry.m[n].includes(move),name+' '+form+' '+move);
  assert.ok(dex.moves[slot+':'+move].r.length===3);
  const stale={name,form:form==='normal'?'Normal':form,fast:[],charged:[],eliteFast:[],eliteCharged:[]};
  assert.ok(referenceMoves(stale)[slot].includes(move),name+' '+move);
  assert.deepEqual(stale[slot],[]);
  const already={...stale,[slot]:[move]},elite={...stale,[legacy]:[move]};
  assert.equal(referenceMoves(already)[slot].filter(v=>v===move).length,1);
  assert.ok(!referenceMoves(elite)[slot].includes(move));
  assert.ok(!referenceMoves({...stale,form:'Unknown'})[slot].includes(move));
  if(form==='hisuian'){
   assert.ok(!referenceMoves({...stale,form:'Normal'})[slot].includes(move));
   assert.ok(!species.forms.find(v=>v.id==='normal').m[n].includes(move));
  }
 }
 assert.ok(referenceMoves({name:'Kyogre',form:'Primal',fast:[],charged:[]}).charged.includes('Avalanche'));
 assert.ok(referenceMoves({name:'Aerodactyl',form:'Mega',fast:[],charged:[]}).fast.includes('Dragon Breath'));
});

test('typed Weather Ball and Super Power retain their exact public reference names',()=>{
 const {referenceMoves,attackTyping,moveKey}=require('../raid-movesets.js');
 const rows=[['Ludicolo','Weather Ball Water','Water'],['Bronzong','Weather Ball Water','Water'],['Lunatone','Weather Ball Ice','Ice'],['Solrock','Weather Ball Fire','Fire'],['Cetitan','Super Power','Fighting']];
 for(const [name,move,type] of rows){
  const record={name,form:'Normal',fast:['Test Fast'],charged:['Test Charged'],eliteFast:[],eliteCharged:[]};
  const dex=require('../pokedex-data.json');
  const variables={fast:{...stats.fast},charged:{...stats.charged}};
  for(const [key,v] of Object.entries(dex.moves))if(v.r){
   const [kind,...parts]=key.split(':');variables[kind]??={};
   variables[kind][parts.join(':').toLowerCase()]={type:v.t,power:v.r[0],energy:v.r[1],duration:v.r[2]};
  }
  const selected=evaluate({pokemon:{name,fast:'Test Fast',charged:move},species:[record],types:['Steel'],stats:variables});
  assert.equal(selected.status,'ready');
  assert.equal(selected.selected.charged,move);
  if(move.startsWith('Weather Ball')){
   assert.ok(!selected.pairs.some(p=>p.charged==='Weather Ball'));
   assert.equal(evaluate({pokemon:{name,fast:'Test Fast',charged:'Weather Ball'},species:[record],types:['Steel'],stats:variables}).selected,undefined);
  } else {
   assert.equal(moveKey('Superpower'),moveKey('Super Power'));
   assert.equal(attackTyping({name,charged:'Superpower'},null,'charged',variables),type);
   assert.equal(evaluate({pokemon:{name,fast:'Test Fast',charged:'Superpower'},species:[record],types:['Steel'],stats:variables}).selected.charged,'Super Power');
   assert.equal(referenceMoves({...record,charged:['Superpower']}).charged.length,2);
  }
 }
});
