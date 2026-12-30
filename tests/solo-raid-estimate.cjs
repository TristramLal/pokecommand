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
