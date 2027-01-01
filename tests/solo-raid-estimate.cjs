const test=require('node:test');
const assert=require('node:assert/strict');
const {soloRaidEstimate}=require('../raid-parties.js');
const reference=require('../pokedex-data.json');
const plan={name:'Lugia',kind:'Standard',tier:'5',title:'Lugia in 5-star Raid Battles'};
// Species, forms and CP from the layout example; IVs and attacks are invented.
const members=[
 ['Xurkitree','',4372,'Thunder Shock','Discharge'],
 ['Kyurem','White',4073,'Dragon Breath','Ice Burn'],
 ['Kyurem','White',4029,'Dragon Breath','Ice Burn'],
 ['Kyurem','Black',4498,'Shadow Claw','Freeze Shock'],
 ['Necrozma','Dawn_wings',4326,'Shadow Claw','Moongeist Beam'],
 ['Kyurem','Black',4161,'Shadow Claw','Freeze Shock']
].map(([name,form,cp,fast,charged],i)=>({id:'sample-'+i,name,form,cp,fast,charged,atk:15,def:13,hp:14}));
test('Lugia estimates a solo HP range with six exact forms and standard tier timing',()=>{
 const before=JSON.stringify(members);
 const range=soloRaidEstimate(reference,plan,members);
 assert.equal(range.status,'ready');
 assert.equal(range.size,6);
 assert.equal(range.hp,15000);
 assert.equal(range.seconds,300);
 assert.ok(range.low>20&&range.high<60&&range.low<range.high,JSON.stringify(range));
 assert.equal(range.approximateIV,false);
 assert.equal(JSON.stringify(members),before);
 const smaller=soloRaidEstimate(reference,plan,[members[0]]);
 assert.ok(smaller.high<range.high);
 const plain=soloRaidEstimate(reference,plan,[{...members[0],cp:800}]);
 assert.ok(plain.high<smaller.high);
});
test('does not fabricate unknown raid tiers, Shadow or special raid scenarios',()=>{
 for(const p of [{tier:undefined},{kind:'Shadow'},{kind:'Max'},{kind:'Mega'},{title:'Elite Raid'},{title:'Clone Special Raid Day'}]){
  assert.equal(soloRaidEstimate(reference,{...plan,...p},members).status,'unsupported');
 }
 assert.equal(soloRaidEstimate(reference,{...plan,name:'Unlisted Boss'},members).status,'boss');
 assert.equal(soloRaidEstimate(null,plan,members).status,'reference');
 assert.equal(soloRaidEstimate(reference,plan,[]).status,'empty');
});
test('requests any missing battle inputs instead of silently dropping team members',()=>{
 for(const p of [{fast:''},{fast:'Hidden Power'},{cp:''},{form:'Unknown Form'}]){
  const missing={...members[1],...p};
  const result=soloRaidEstimate(reference,plan,[members[0],missing]);
  assert.equal(result.status,'team');
  assert.deepEqual(result.missing,[missing]);
 }
 assert.equal(soloRaidEstimate(reference,plan,[{...members[0],def:''}]).approximateIV,true);
});
test('caps HP dealt at 100% and does not assume rejoin time is free',()=>{
 const low={...plan,name:'Squirtle',tier:1};
 const result=soloRaidEstimate(reference,low,[members[0]]);
 assert.equal(result.low,100);
 assert.equal(result.high,100);
 assert.equal(result.seconds,180);
 const harder=soloRaidEstimate(reference,plan,[members[0]]);
 assert.ok(harder.high<100);
});

test('globally valid but unconfirmed exact-form attacks do not produce a solo percentage',()=>{
 const boss={name:'Landorus (Therian)',kind:'Standard',tier:5};
 const garchomp={id:'synthetic-garchomp',name:'Garchomp',cp:3800,fast:'Dragon Tail',charged:'Outrage',atk:15,def:15,hp:15};
 assert.equal(soloRaidEstimate(reference,boss,[garchomp]).status,'ready');
 const wrong={...garchomp,fast:'Powder Snow',charged:'Avalanche'};
 const before=JSON.stringify(wrong);
 const result=soloRaidEstimate(reference,boss,[wrong]);
 assert.equal(result.status,'team');
 assert.deepEqual(result.unverifiedAttacks.map(({kind,move})=>[kind,move]),[['fast','Powder Snow'],['charged','Avalanche']]);
 assert.equal(result.high,undefined);
 assert.equal(result.low,undefined);
 assert.equal(JSON.stringify(wrong),before);
 assert.equal(soloRaidEstimate(reference,boss,[{...garchomp,charged:'Earth Power'}]).status,'ready');
});
test('exact mega, regional and signature forms keep verified and legacy moves',()=>{
 const p=(name,form,fast,charged,flags='')=>({name,form,fast,charged,flags,cp:2000,atk:15,def:15,hp:15});
 for(const member of [
  p('Tyranitar','','Dragon Breath','Brutal Swing'),
  p('Tyranitar','Mega','Dragon Breath','Stone Edge'),
  p('Tyranitar','','Smack Down','Frustration','Shadow'),
  p('Tyranitar','','Bite','Return','Purified'),
  p('Clefable','','Fairy Wind','Mystical Fire'),
  p('Raichu','Alolan','Volt Switch','Psychic'),
  p('Necrozma','Dusk Mane','Shadow Claw','Sunsteel Strike'),
  p('Kyurem','White','Dragon Breath','Ice Burn')
 ]) assert.equal(soloRaidEstimate(reference,plan,[member]).status,'ready',JSON.stringify(member));
 for(const member of [
  p('Raichu','','Volt Switch','Psychic'),
  p('Raichu','Alolan','Charm','Psychic'),
  p('Necrozma','Dawn Wings','Shadow Claw','Sunsteel Strike'),
  p('Kyurem','Black','Shadow Claw','Ice Burn'),
  p('Tyranitar','','Bite','Return','Shadow'),
  p('Tyranitar','','Bite','Frustration','Purified'),
  p('Lugia','','Dragon Tail','Aeroblast+')
 ]) {
  const result=soloRaidEstimate(reference,plan,[member]);
  assert.equal(result.status,'team',JSON.stringify(member));
  assert.ok(result.unverifiedAttacks.length,JSON.stringify(member));
 }
});
test('missing move pools or newly absent reference entries are unverified, never silently changed',()=>{
 const garchomp={name:'Garchomp',cp:3000,fast:'Dragon Tail',charged:'Earth Power',atk:15,def:15,hp:15};
 const missing={...reference,species:reference.species.map(s=>s.name==='Garchomp'?{...s,forms:s.forms.map(f=>f.id==='normal'?{...f,m:undefined}:f)}:s)};
 const result=soloRaidEstimate(missing,plan,[garchomp]);
 assert.equal(result.status,'team');
 assert.deepEqual(result.unverifiedAttacks.map(a=>a.move),['Dragon Tail','Earth Power']);
 assert.equal(result.low,undefined);
 assert.equal(garchomp.charged,'Earth Power');
});
test('solo result explains the exact unconfirmed attack and clears the warning after correction',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const start=source.indexOf('function mountSoloRaidEstimate('),end=source.indexOf('\nfunction ',start+1);
 assert.ok(start>=0&&end>start);
 const resultNode={textContent:''},hint={hidden:true,textContent:''},retry={hidden:true};
 const node={isConnected:true,querySelector:s=>({'[data-solo-result]':resultNode,'[data-solo-hint]':hint,'[data-solo-retry]':retry})[s]};
 const members=[{name:'Garchomp',nickname:'Synthetic',cp:3000,fast:'Powder Snow',charged:'Avalanche',atk:15,def:15,hp:15}];
 const before=JSON.stringify(members);
 const ctx=vm.createContext({RaidParties:{soloRaidEstimate},GoPokedex:{load:async()=>reference}});
 vm.runInContext(source.slice(start,end),ctx);
 ctx.mountSoloRaidEstimate(node,plan,members,{lazy:false});
 await new Promise(setImmediate);
 assert.match(resultNode.textContent,/Check the form, CP and both attacks for Synthetic/);
 assert.equal(hint.hidden,false);
 assert.match(hint.textContent,/Synthetic — Powder Snow; Synthetic — Avalanche/);
 assert.match(hint.textContent,/reference may be incomplete; nothing was changed/);
 assert.doesNotMatch(resultNode.textContent,/%/);
 assert.equal(JSON.stringify(members),before);
 members[0].fast='Dragon Tail'; members[0].charged='Outrage';
 await retry.onclick();
 assert.match(resultNode.textContent,/% of Lugia’s HP/);
 assert.doesNotMatch(hint.textContent,/Not confirmed/);
});

test('explicit special battle mode cannot fall through to a standard solo estimate and Super Mega explains shields',async()=>{
 const special={...plan,special:true,title:'Limited Lugia return',url:'https://pokemongo.com/news/limited-lugia-return'};
 assert.equal(soloRaidEstimate(reference,special,members).status,'unsupported');
 assert.equal(soloRaidEstimate(reference,plan,members).status,'ready');
 const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync('index.html','utf8');
 const start=source.indexOf('function mountSoloRaidEstimate('),end=source.indexOf('\nfunction ',start+1);
 const resultNode={textContent:''},hint={hidden:true,textContent:''},retry={hidden:true};
 const node={isConnected:true,querySelector:s=>({'[data-solo-result]':resultNode,'[data-solo-hint]':hint,'[data-solo-retry]':retry})[s]};
 let loads=0;
 const ctx=vm.createContext({RaidParties:{soloRaidEstimate},GoPokedex:{load:async()=>{loads++;return reference}}});
 vm.runInContext(source.slice(start,end),ctx);
 ctx.mountSoloRaidEstimate(node,{name:'Mega Froslass',kind:'Mega',special:true,battleMode:'super-mega'},members,{lazy:false});
 await new Promise(setImmediate);
 assert.match(resultNode.textContent,/Super Mega shields require teamwork/);
 assert.doesNotMatch(resultNode.textContent,/%/);assert.equal(loads,0);
});

test('solo estimator supports exact named Crowned/Fusion/regional identities and rejects contradictory form or Dex numbers',()=>{
 const p={name:'Zacian',form:'Crowned Sword',dexNumber:888,cp:3500,fast:'Metal Claw',charged:'Behemoth Blade',atk:15,def:15,hp:15};
 const before=JSON.stringify(p),expected=soloRaidEstimate(reference,plan,[p]);
 assert.equal(expected.status,'ready');
 for(const row of [
  {...p,name:'Crowned Sword Zacian',form:''},
  {...p,name:'Crowned Zacian',form:'Crowned'},
  {...p,name:'Zacian (Crowned Sword)',form:''},
  {...p,name:'Crowned Sword Zacian (Crowned Sword)',form:''}
 ])assert.deepEqual(soloRaidEstimate(reference,plan,[row]),expected);
 for(const row of [
  {...p,dexNumber:889},{...p,pokedexNumber:889},{...p,dexNumber:'0x378'},
  {...p,name:'Zacian (Crowned Sword)',form:'Normal'},
  {...p,name:'Crowned Sword Zacian (Hero of Many Battles)',form:''},
  {...p,name:'Crowned Sword Zacian',form:'Normal'}
 ])assert.equal(soloRaidEstimate(reference,plan,[row]).status,'team',JSON.stringify(row));
 const kyurem={...members[1],name:'Black Kyurem',form:'Fused',dexNumber:646,fast:'Shadow Claw',charged:'Freeze Shock'};
 assert.deepEqual(soloRaidEstimate(reference,plan,[kyurem]),soloRaidEstimate(reference,plan,[{...kyurem,name:'Kyurem',form:'Black'}]));
 assert.equal(soloRaidEstimate(reference,plan,[{...kyurem,name:'Kyurem',form:'Fused'}]).status,'team');
 const raichu={name:'Raichu',form:'Alolan',cp:2000,fast:'Volt Switch',charged:'Psychic',atk:15,def:15,hp:15};
 assert.deepEqual(soloRaidEstimate(reference,plan,[{...raichu,name:'Alolan Raichu',form:''}]),soloRaidEstimate(reference,plan,[raichu]));
 assert.equal(JSON.stringify(p),before);
});
test('gendered Nidoran identity and contradictory Shadow/Purified flags cannot silently use the wrong stats',()=>{
 const female=reference.species.find(s=>s.n===29),male=reference.species.find(s=>s.n===32);
 for(const sp of [female,male]){
  const f=sp.forms[0],row={name:sp.name,dexNumber:sp.n,cp:500,fast:f.m[0][0],charged:f.m[1][0],atk:15,def:15,hp:15};
  const expected=soloRaidEstimate(reference,plan,[row]);
  assert.equal(expected.status,'ready',JSON.stringify(row));
  assert.deepEqual(soloRaidEstimate(reference,plan,[{...row,name:sp.n===29?'Nidoran F':'Nidoran M'}]),expected);
  assert.equal(soloRaidEstimate(reference,plan,[{...row,dexNumber:sp.n===29?32:29}]).status,'team');
  assert.equal(soloRaidEstimate(reference,plan,[{...row,name:'Nidoran'}]).status,'team');
 }
 const garchomp={name:'Garchomp',cp:3000,fast:'Dragon Tail',charged:'Earth Power',atk:15,def:15,hp:15};
 assert.deepEqual(soloRaidEstimate(reference,plan,[{...garchomp,flags:'Shiny Shadow'}]),soloRaidEstimate(reference,plan,[{...garchomp,flags:'Shiny; Shadow'}]));
 assert.equal(soloRaidEstimate(reference,plan,[{...garchomp,flags:'Shadow Purified'}]).status,'team');
});
test('Darmanitan ordinary identity never defaults to the Galarian battle data and Unown punctuation is not silently erased',()=>{
 const species=reference.species.find(s=>s.n===555);
 const f=species.forms.find(f=>f.id==='standard'),g=species.forms.find(f=>f.id==='galarianstandard');
 const row={name:'Darmanitan',dexNumber:555,cp:2200,fast:f.m[0][0],charged:f.m[1][0],atk:15,def:15,hp:15};
 const exact=soloRaidEstimate(reference,plan,[{...row,form:'standard'}]);
 assert.equal(exact.status,'ready');
 assert.deepEqual(soloRaidEstimate(reference,plan,[row]),exact);
 assert.deepEqual(soloRaidEstimate(reference,plan,[{...row,form:'Normal'}]),exact);
 const regional={...row,fast:g.m[0][0],charged:g.m[1][0]};
 assert.deepEqual(soloRaidEstimate(reference,plan,[{...regional,name:'Galarian Standard Darmanitan'}]),soloRaidEstimate(reference,plan,[{...regional,form:'Galarian Standard'}]));
 assert.equal(soloRaidEstimate(reference,plan,[{...regional,name:'Galarian Standard Darmanitan',form:'Normal'}]).status,'team');
 const unown={name:'Unown (!)',form:'Normal',dexNumber:201,cp:500,fast:'Hidden Power',charged:'Struggle'};
 const result=soloRaidEstimate(reference,plan,[unown]);
 assert.equal(result.status,'team');assert.deepEqual(result.unverifiedIdentity,[unown]);
 const pika={name:'Pikachu',dexNumber:25,cp:500,fast:'Thunder Shock',charged:'Thunderbolt'};
 assert.equal(soloRaidEstimate(reference,plan,[{...pika,form:'gofest2022'}]).status,'ready');
 assert.equal(soloRaidEstimate(reference,plan,[{...pika,form:'Gofest 2022'}]).status,'team');
});

test('solo estimate considers either verified charged slot without mixing cycles or changing collection',()=>{
 const boss={name:'Aggron',kind:'Standard',tier:3};
 const garchomp={id:'synthetic-dual',name:'Garchomp',cp:3800,fast:'Dragon Tail',charged:'Outrage',atk:15,def:15,hp:15};
 const single=soloRaidEstimate(reference,boss,[garchomp]),ground=soloRaidEstimate(reference,boss,[{...garchomp,charged:'Earth Power'}]);
 function range(x){assert.equal(x.status,'ready');return [x.low,x.high]}
 assert.ok(ground.low>single.high);
 const dual=Object.freeze({...garchomp,charged2:'Earth Power'}),before=JSON.stringify(dual);
 const both=soloRaidEstimate(reference,boss,[dual]);
 assert.deepEqual(range(both),range(ground));assert.equal(both.secondChargedMode,true);
 assert.deepEqual(range(soloRaidEstimate(reference,boss,[{...dual,charged:'Earth Power',charged2:'Outrage'}])),range(ground));
 assert.deepEqual(range(soloRaidEstimate(reference,boss,[{...dual,charged:''}])),range(ground));
 assert.deepEqual(range(soloRaidEstimate(reference,boss,[{...dual,charged2:' outrage '} ])),range(single));
 assert.deepEqual(soloRaidEstimate(reference,boss,[{...dual,charged2:''}]),single);
 assert.equal(JSON.stringify(dual),before);
 for(const team of [[dual,members[0]],[members[0],dual],[dual,dual,dual]]){
  const r=soloRaidEstimate(reference,boss,team),first=soloRaidEstimate(reference,boss,team.map(p=>({...p,charged2:''})));
  const second=soloRaidEstimate(reference,boss,team.map(p=>p.id===dual.id?{...p,charged:'Earth Power',charged2:''}:p));
  for(const k of ['low','high'])assert.ok(r[k]>=Math.max(first[k],second[k])-1e-10);
 }
});

test('unverified optional slot is omitted and explained, while any exact verified slot stays usable',()=>{
 const boss={name:'Aggron',kind:'Standard',tier:3};
 const p={name:'Garchomp',cp:3800,fast:'Dragon Tail',charged:'Outrage',atk:15,def:15,hp:15};
 const baseline=soloRaidEstimate(reference,boss,[p]);
 for(const move of ['Avalanche','Sunsteel Strike','Imaginary attack']){
  const invalid={...p,charged2:move,charged2Type:'Ground'};
  const result=soloRaidEstimate(reference,boss,[invalid]);
  assert.equal(result.status,'ready');assert.equal(result.low,baseline.low);assert.equal(result.high,baseline.high);
  assert.deepEqual(result.skippedCharged,[{pokemon:invalid,kind:'charged2',move}]);
  assert.equal(result.secondChargedMode,undefined);
 }
 const secondary={...p,charged:'Avalanche',charged2:'Earth Power'};
 const result=soloRaidEstimate(reference,boss,[secondary]);
 assert.equal(result.status,'ready');assert.equal(result.secondChargedMode,true);
 assert.deepEqual(result.skippedCharged,[{pokemon:secondary,kind:'charged',move:'Avalanche'}]);
 assert.equal(soloRaidEstimate(reference,boss,[{...secondary,charged2:'Sunsteel Strike'}]).status,'team');
 assert.equal(soloRaidEstimate(reference,boss,[{...secondary,fast:'Powder Snow'}]).status,'team');
 assert.equal(soloRaidEstimate(reference,boss,[{...secondary,form:'unknown'}]).status,'team');
 // An exact-form listed attack without valid raid statistics cannot contribute.
 const missing={...reference,moves:{...reference.moves,'charged:Earth Power':{...reference.moves['charged:Earth Power'],r:null}}};
 const absent=soloRaidEstimate(missing,boss,[{...p,charged2:'Earth Power'}]);
 assert.equal(absent.low,baseline.low);assert.equal(absent.high,baseline.high);
 assert.equal(absent.skippedCharged[0].move,'Earth Power');
 // Shadow and Purified-only exact-form move restrictions apply on either slot.
 const tyr={name:'Tyranitar',cp:2500,fast:'Bite',charged:'Brutal Swing',charged2:'Return',flags:'Shadow',atk:15,def:15,hp:15};
 assert.equal(soloRaidEstimate(reference,boss,[tyr]).skippedCharged[0].move,'Return');
 assert.equal(soloRaidEstimate(reference,boss,[{...tyr,flags:'Purified'}]).secondChargedMode,true);
});

test('estimated damage card describes optional slot model and omitted moves, then clears stale caveats',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync('index.html','utf8');
 const start=source.indexOf('function mountSoloRaidEstimate('),end=source.indexOf('\nfunction ',start+1);
 const resultNode={textContent:''},hint={hidden:true,textContent:''},retry={hidden:true};
 const node={isConnected:true,querySelector:s=>({'[data-solo-result]':resultNode,'[data-solo-hint]':hint,'[data-solo-retry]':retry})[s]};
 const boss={name:'Aggron',kind:'Standard',tier:3};
 const p={name:'Garchomp',cp:3800,fast:'Dragon Tail',charged:'Outrage',charged2:'Earth Power',atk:15,def:15,hp:15};
 const ctx=vm.createContext({RaidParties:{soloRaidEstimate},GoPokedex:{load:async()=>reference}});
 vm.runInContext(source.slice(start,end),ctx);
 ctx.mountSoloRaidEstimate(node,boss,[p],{lazy:false});await new Promise(setImmediate);
 assert.match(resultNode.textContent,/70%–91% of Aggron’s HP/);
 assert.match(hint.textContent,/stronger single attack cycle.*does not combine/);
 p.charged2='Avalanche';await retry.onclick();
 assert.match(resultNode.textContent,/26%–35% of Aggron’s HP/);
 assert.match(hint.textContent,/Unverified charged attacks not used: Garchomp — Avalanche/);
 assert.doesNotMatch(hint.textContent,/stronger single attack cycle/);
 p.charged2='';await retry.onclick();assert.doesNotMatch(hint.textContent,/Unverified charged attacks|stronger single attack cycle/);
});
