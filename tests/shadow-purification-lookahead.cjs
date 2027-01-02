const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const RaidSchedule=require('../raid-schedule.js');
const rows=RaidSchedule.lookahead(null,Date.parse('2027-01-02T18:00:00+10:00'),{goal:'hundo'});
const shadow=rows.filter(r=>['Shadow Dialga','Shadow Palkia'].includes(r.name));
test('purifiable hundo is a separate 27 in 1000 possibility for exact reviewed Shadow rotation only',()=>{
 assert.equal(shadow.length,2);
 for(const row of shadow){
  const actual=RaidSchedule.lookaheadPurifiableHundo(row);
  assert.deepEqual([actual.favorable,actual.total,actual.probability,actual.minimumIV],[27,1000,.027,13]);
  assert.equal(RaidSchedule.lookaheadHundoOdds(row).denominator,1000);
  assert.equal(RaidSchedule.lookaheadEncounterChances(row,'hundo').medianEncounters,693);
  assert.equal(RaidSchedule.lookaheadShundoOdds(row),null);
  for(const change of [{community:true},{communityShiny:true},{special:true},{start:row.start-1},{url:'https://example.test/'},{hundoFloor:7},{hundoFloor:10},{tier:'3'},{cp:null},{kind:'Standard'},{name:'Shadow Unknown'}])assert.equal(RaidSchedule.lookaheadPurifiableHundo({...row,...change}),null);
 }
 for(const row of rows.filter(r=>r.kind!=='Shadow'))assert.equal(RaidSchedule.lookaheadPurifiableHundo(row),null);
 assert.equal(RaidSchedule.lookaheadPurifiableHundo(null),null);
});
test('purifiable note is optional, cautionary, and isolated from ordinary/shiny goals and ranking',()=>{
 const source=fs.readFileSync('index.html','utf8');const ctx=vm.createContext({RaidSchedule,esc:String});
 vm.runInContext(source.slice(source.indexOf('function lookaheadPurifiableQuery('),source.indexOf('function lookaheadGroundSearchHTML(')),ctx);
 const html=ctx.lookaheadPurifiableHundoHTML(shadow[0],'hundo');
 assert.match(html,/2\.7% \(27 in 1,000\)/);assert.match(html,/Includes natural hundos/);assert.match(html,/13/);assert.match(html,/6\/6\/6/);assert.match(html,/removes the Shadow battle bonus/);assert.match(html,/not a natural Shadow hundo/);
 for(const goal of ['shiny','shundo','unknown'])assert.equal(ctx.lookaheadPurifiableHundoHTML(shadow[0],goal),'');
 assert.equal(ctx.lookaheadPurifiableHundoHTML({...shadow[0],community:true},'hundo'),'');
 assert.match(source,/lookaheadEncounterBudgetHTML\(r,lookaheadView.goal\)\+lookaheadPurifiableHundoHTML\(r,lookaheadView.goal\)/);
 assert.doesNotMatch(RaidSchedule.lookaheadReason(shadow[0],'hundo'),/purifi/i);
});
