const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const RaidSchedule=require('../raid-schedule.js');
const source=fs.readFileSync('index.html','utf8');
const now=Date.parse('2027-01-01T08:00:00+10:00');
const rows=RaidSchedule.lookahead(null,now,{goal:'hundo'});
const therian=rows.find(r=>r.name==='Tornadus (Therian)');
const shadow=rows.find(r=>r.name==='Shadow Dialga');
test('encounter budgets use only reviewed numerical evidence and independent odds',()=>{
 const shiny=RaidSchedule.lookaheadEncounterChances(therian,'shiny');
 assert.equal(shiny.denominator,20);
 assert.deepEqual(shiny.values.map(x=>x.encounters),[5,10,20]);
 assert.ok(Math.abs(shiny.values[2].probability-(1-.95**20))<1e-12);
 assert.equal(RaidSchedule.lookaheadEncounterChances(therian,'hundo').denominator,216);
 assert.ok(Math.abs(RaidSchedule.lookaheadEncounterChances(therian,'hundo').values[0].probability-(1-(215/216)**5))<1e-12);
 assert.equal(RaidSchedule.lookaheadEncounterChances(shadow,'hundo').denominator,1000);
 assert.equal(RaidSchedule.lookaheadEncounterChances(shadow,'shiny'),null);
 for(const changes of [{community:true},{special:true},{url:'https://example.invalid'},{start:therian.start-1}])for(const goal of ['shiny','hundo'])assert.equal(RaidSchedule.lookaheadEncounterChances({...therian,...changes},goal),null);
 assert.equal(RaidSchedule.lookaheadEncounterChances({...therian,boosted:true},'shiny'),null);
 assert.equal(RaidSchedule.lookaheadEncounterChances({...therian,kind:'Max'},'hundo'),null);
 assert.equal(RaidSchedule.lookaheadEncounterChances(therian,'unknown'),null);
});
test('budget projection renders compact options, clear assumptions and no invented rate',()=>{
 const ctx=vm.createContext({RaidSchedule,esc:String});
 vm.runInContext(source.slice(source.indexOf('function lookaheadEncounterBudgetHTML('),source.indexOf('function renderRaidLookahead(')),ctx);
 const shiny=ctx.lookaheadEncounterBudgetHTML(therian,'shiny');
 assert.match(shiny,/Historical ~1 in 20/);
 assert.match(shiny,/22\.6%.*5 encounters.*40\.1%.*10 encounters.*64\.2%.*20 encounters/);
 assert.match(shiny,/not passes spent.*event rates can differ.*No guarantee/);
 const hundo=ctx.lookaheadEncounterBudgetHTML(therian,'hundo');
 assert.match(hundo,/Usual 1 in 216/);
 assert.match(hundo,/2\.3%.*5 encounters.*4\.5%.*10 encounters.*8\.9%.*20 encounters/);
 assert.match(hundo,/usual equally likely IV floor/);
 assert.equal(ctx.lookaheadEncounterBudgetHTML({...therian,community:true},'hundo'),'');
 assert.match(source,/lookaheadEncounterBudgetHTML\(r,lookaheadView.goal\)/);
});

test('Shundo encounter budget uses simultaneous reviewed estimates, not one rate or an inferred boost',()=>{
 const odds=RaidSchedule.lookaheadShundoOdds(therian);
 assert.equal(odds.denominator,4320);
 assert.equal(odds.shiny.denominator,20);
 assert.equal(odds.hundo.denominator,216);
 assert.ok(odds.source&&odds.ivSource&&odds.source!==odds.ivSource);
 const budget=RaidSchedule.lookaheadEncounterChances(therian,'shundo');
 assert.equal(budget.denominator,4320);
 for(const v of budget.values)assert.ok(Math.abs(v.probability-(1-(4319/4320)**v.encounters))<1e-12);
 for(const change of [{community:true},{communityShiny:true},{special:true},{boosted:true},{shiny:false},{shinyUnavailable:true},{hundoFloor:undefined},{url:'https://example.invalid'},{end:therian.end-1},{kind:'Max'},{kind:'Mega'},{tier:'3'}]){
  assert.equal(RaidSchedule.lookaheadShundoOdds({...therian,...change}),null);
  assert.equal(RaidSchedule.lookaheadEncounterChances({...therian,...change},'shundo'),null);
 }
 assert.equal(RaidSchedule.lookaheadShundoOdds(shadow),null);
 const ctx=vm.createContext({RaidSchedule,esc:String});
 vm.runInContext(source.slice(source.indexOf('function lookaheadEncounterBudgetHTML('),source.indexOf('function renderRaidLookahead(')),ctx);
 const html=ctx.lookaheadEncounterBudgetHTML(therian,'shundo');
 assert.match(html,/Conditional ~1 in 4,320/);
 assert.match(html,/0\.1%.*5 encounters.*0\.2%.*10 encounters.*0\.5%.*20 encounters/);
 assert.match(html,/independent shiny and IV rolls.*not a measured rate.*No guarantee/);
 assert.equal(ctx.lookaheadEncounterBudgetHTML(shadow,'shundo'),'');
});

test('minimum encounters for an even chance are computed only from reviewed odds',()=>{
 for(const [row,goal,expected] of [[therian,'shiny',14],[therian,'hundo',150],[shadow,'hundo',693],[therian,'shundo',2995]]){
  const budget=RaidSchedule.lookaheadEncounterChances(row,goal);
  assert.equal(budget.medianEncounters,expected);
  const chance=n=>-Math.expm1(n*Math.log1p(-1/budget.denominator));
  assert.ok(chance(expected)>=.5);
  assert.ok(chance(expected-1)<.5);
 }
 const ctx=vm.createContext({RaidSchedule,esc:String});
 vm.runInContext(source.slice(source.indexOf('function lookaheadEncounterBudgetHTML('),source.indexOf('function renderRaidLookahead(')),ctx);
 assert.match(ctx.lookaheadEncounterBudgetHTML(therian,'shiny'),/At least 50% chance:<\/strong> 14 encounters/);
 assert.match(ctx.lookaheadEncounterBudgetHTML(therian,'hundo'),/At least 50% chance:<\/strong> 150 encounters/);
 assert.match(ctx.lookaheadEncounterBudgetHTML(shadow,'hundo'),/At least 50% chance:<\/strong> 693 encounters/);
 assert.match(ctx.lookaheadEncounterBudgetHTML(therian,'shundo'),/At least 50% chance:<\/strong> 2,995 encounters/);
 assert.equal(ctx.lookaheadEncounterBudgetHTML({...therian,community:true},'shiny'),'');
});
