const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const schedule=require('../raid-schedule.js'),html=fs.readFileSync('index.html','utf8');
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ctx=vm.createContext({URL,Date,RaidSchedule:schedule,newsEventNorm:norm,eventSafeDetail:s=>s});
vm.runInContext(html.slice(html.indexOf("const chinglingEventId="),html.indexOf(" function openVerifiedHatchPlan(")),ctx);
vm.runInContext(html.slice(html.indexOf('const huntSuggestionSources='),html.indexOf('function paintHuntSuggestions(')),ctx);
const at=s=>Date.parse(s+'+10:00');
const rows=(time,goal,nowOnly=false,order='rare',feed=null)=>Array.from(ctx.huntSuggestionData(schedule,feed,at(time),goal,nowOnly,order)).filter(r=>r.kind.includes('Community Day'));
test('only confirmed January main wild Community Day windows receive an explicit historical shiny estimate',()=>{
 const tree=rows('2027-01-02T08:00:00','shiny');
 assert.equal(tree.length,1);assert.equal(tree[0].name,'Treecko');
 assert.equal(tree[0].den,25);assert.equal(tree[0].start,at('2027-01-02T14:00:00'));assert.equal(tree[0].end,at('2027-01-02T17:00:00'));
 assert.match(tree[0].odds,/historical estimate/);assert.match(tree[0].note,/not a measured rate.*Main hours only.*not extended/);
 assert.equal(ctx.huntSuggestionLink(tree[0].source),tree[0].source);
 assert.equal(ctx.originalHuntSuggestion(tree[0]).odds,tree[0].odds);
 assert.deepEqual(rows('2027-01-02T13:59:59','shiny',true),[]);
 assert.equal(rows('2027-01-02T14:00:00','shiny',true)[0].name,'Treecko');
 assert.equal(rows('2027-01-02T17:00:00','shiny').some(r=>r.name==='Treecko'),false);
 assert.deepEqual(rows('2027-01-02T18:30:00','shiny',true),[]);
 const char=rows('2027-01-16T14:00:00','shiny',true,'best');
 assert.equal(char.length,1);assert.equal(char[0].name,'Charcadet');assert.equal(char[0].end,at('2027-01-16T17:00:00'));
 assert.equal(rows('2027-01-16T17:00:00','shiny').length,0);
});
test('wild Hundo suggestions are conditional, not research floor or unsupported Shundo projection',()=>{
 const tree=rows('2027-01-02T14:30:00','hundo',true)[0];
 assert.equal(tree.den,4096);assert.match(tree.odds,/not weather boosted/);assert.match(tree.note,/1 in 1,728/);
 assert.equal(tree.cp,null);
 assert.equal(rows('2027-01-02T14:30:00','shundo',true).length,0);
});
test('fresh unverified feed events cannot inherit the Community Day numerical benchmark',()=>{
 const now='2027-01-02T14:00:00';
 const feed={checked:at(now),events:[{title:'Eevee Community Day',category:'Community Day',start:at(now),end:at('2027-01-02T17:00:00'),wild:[{name:'Eevee',shiny:true}],shinyBoostHint:true,url:'https://leekduck.com/events/fixture/'}]};
 assert.deepEqual(rows(now,'shiny',true,'best',feed).map(r=>r.name),['Treecko']);
 assert.deepEqual(rows(now,'hundo',true,'best',feed).map(r=>r.name),['Treecko']);
});
