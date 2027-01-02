const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8'),ctx=vm.createContext({
 huntCompleted:h=>Boolean(h?.completedAt&&Number.isFinite(Date.parse(h.completedAt))),
 huntGoal:h=>['shiny','hundo','shundo'].includes(h?.goal)?h.goal:'shiny'
});
vm.runInContext(src.slice(src.indexOf('function lookaheadActiveHunt('),src.indexOf('function raidLookaheadOwnedRows(')),ctx);
const match=(r,h,g='shiny')=>ctx.lookaheadActiveHunt(r,g,[h]);
const h=(name,kind,goal='shiny')=>({name,id:'fixture',goal,originalSuggestion:{name,kind,goal}});
test('only exact active saved suggestion and selected goal qualify for direct navigation',()=>{
 const row={kind:'Standard',name:'Landorus (Therian)'},exact=h(row.name,'5★ raid');
 assert.equal(match(row,exact),exact);
 for(const changed of [{...exact,completedAt:'2027-01-01T00:00:00Z'},{...exact,goal:'hundo'},
  {...exact,name:'Landorus (Incarnate)'},{...exact,originalSuggestion:undefined},
  {...exact,originalSuggestion:{...exact.originalSuggestion,name:'Landorus (Incarnate)'}},
  {...exact,originalSuggestion:{...exact.originalSuggestion,kind:'Field Research'}},
  {...exact,id:{toString:null}},{...exact,originalSuggestion:{...exact.originalSuggestion,kind:{toString:null}}},
  {...exact,originalSuggestion:{...exact.originalSuggestion,goal:'hundo'}}])assert.equal(match(row,changed),null);
 assert.equal(match(row,exact,'shundo'),null);
 assert.equal(match({kind:'Standard',name:'Nidoran♀'},h('Nidoran♂','3★ raid')),null);
});
test('raid and Max encounter methods, including Mega catch names, remain separate',()=>{
 for(const [r,name,kind] of [
  [{kind:'Mega',name:'Mega Falinks',cp:{encounter:'Falinks'}},'Falinks','Mega raid catch'],
  [{kind:'Shadow',name:'Shadow Dialga'},'Shadow Dialga','Shadow raid'],
  [{kind:'Max',name:'Dynamax Beldum'},'Dynamax Beldum','Max Battle']]){
  const exact=h(name,kind,'hundo');
  assert.equal(match(r,exact,'hundo'),exact);
  assert.equal(match(r,h(name,'5★ raid','hundo'),'hundo'),null);
 }
 assert.equal(match({kind:'Mega',name:'Mega Falinks'},h('Falinks','Mega raid catch','hundo'),'hundo'),null);
 assert.equal(match({kind:'Standard',name:'Beldum'},h('Dynamax Beldum','Max Battle')),null);
});
