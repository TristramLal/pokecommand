const {test}=require('node:test');
const assert=require('node:assert/strict');
const GO=require('../pokedex.js');
const dex=require('../pokedex-data.json');
const glalie=dex.species.find(p=>p.n===362);
const mega=glalie.forms.find(f=>f.id==='mega'),normal=glalie.forms.find(f=>f.id==='normal');
const starts=Date.parse('2026-12-22T10:00:00+10:00');
test('Ice Beam+ reference is exact-form and date-aware without changing the TM pool',()=>{
 assert.equal(GO.additionalMegaAttack(glalie,normal,starts),null);
 assert.equal(GO.additionalMegaAttack({n:460},mega,starts),null);
 assert.equal(GO.additionalMegaAttack(glalie,{id:'mega',c:'Costume'},starts),null);
 assert.equal(GO.additionalMegaAttack(glalie,mega,NaN),null);
 const upcoming=GO.additionalMegaAttack(glalie,mega,starts-1);
 assert.equal(upcoming.upcoming,true);
 const live=GO.additionalMegaAttack(glalie,mega,starts);
 assert.deepEqual(live,{name:'Ice Beam+',raidPower:170,trainerPower:80,startsAt:starts,
  source:'https://pokemongo.com/news/winter-holiday-2026',mechanic:'https://pokemongo.com/news/more-mega-updates-2026',upcoming:false});
 assert.equal(GO.additionalMegaAttack(glalie,mega,starts+30*86400000).upcoming,false);
 for(const form of [normal,mega]){
  const groups=GO.attacks(dex,glalie,form);
  assert.deepEqual(groups.find(g=>g.name==='Standard Charged Attacks').moves.map(m=>m.name),['Avalanche','Gyro Ball','Shadow Ball']);
  assert.ok(!groups.some(g=>g.moves.some(m=>m.name==='Ice Beam+')));
 }
 assert.ok(!Object.hasOwn(dex.moves,'charged:Ice Beam+'));
});
