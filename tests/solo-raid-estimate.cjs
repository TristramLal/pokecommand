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
