const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const a=src.indexOf(' function openEventPlanHunt('),b=src.indexOf(' function eventCardKey(',a);
assert.ok(a>=0&&b>a);
test('event plan reveals an existing hunt before rendering and never starts a duplicate',()=>{
 const existing={id:'fixture',goal:'hundo'};
 const log=[];
 const c=vm.createContext({tab:'News',data:{hunts:[existing]},eventPlanEvent:()=>({}),eventPlanHunt:()=>({}),
  huntSuggestionActive:()=>existing,revealActiveHuntGoal:h=>log.push(['reveal',h.goal]),
  render:()=>log.push(['render']),huntHeadingId:id=>'active-hunt-'+id,
  focusHuntHeading:id=>{log.push(['focus',id]);return true},beginSuggestedHunt:()=>assert.fail('Duplicate hunt')});
 vm.runInContext(src.slice(a,b),c);
 c.openEventPlanHunt('event',{close:()=>log.push(['close'])});
 assert.equal(c.tab,'Hunts');
 assert.deepEqual(log,[['close'],['reveal','hundo'],['render'],['focus','active-hunt-fixture']]);
});
test('Winter Holiday card distinguishes Mega Evolved Ice Beam+ from Super Max requirements',()=>{
 assert.match(src,/Ice Beam\+ while Mega Evolved\. To reach Super Max, get to Max Level first, then spend Glalie Mega Energy/);
 assert.match(src,/Some tasks and the free GO Pass also reward Glalie Mega Energy/);
});
