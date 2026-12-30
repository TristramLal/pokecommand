const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8'),RaidSchedule=require('../raid-schedule.js');
test('tap never redirects to another overlapping event after the displayed event expires or changes',()=>{
 let now=Date.parse('2027-03-03T18:10:00+10:00');
 const at=s=>Date.parse('2027-03-03T'+s+'+10:00');
 const a={title:'Synthetic Early Raid Hour',category:'Raid Hour',start:at('18:00:00'),end:at('18:15:00'),timeZone:'Australia/Brisbane'};
 const b={title:'Synthetic Later Raid Hour',category:'Raid Hour',start:at('18:00:00'),end:at('19:00:00'),timeZone:'Australia/Brisbane'};
 const name={textContent:''},timer={textContent:''},strip={hidden:true,dataset:{},querySelector:s=>s==='.foreground-event-name'?name:timer};
 let focused=[],renders=0;
 const heading={closest:()=>null,focus:()=>focused.push('exact'),scrollIntoView:()=>focused.push('scrolled')};
 const nav={focus:()=>focused.push('nav')};
 const first={querySelectorAll:()=>[],querySelector:()=>({focus:()=>focused.push('wrong')})};
 const rest={querySelectorAll:()=>[]};
 const ctx=vm.createContext({URL,RaidSchedule,Date:class extends Date{static now(){return now}},eventFeed:{checked:now,events:[a,b]},eventFeedError:'',tab:'Raids',esc:String,
  document:{getElementById:id=>id==='foregroundEventStrip'?strip:id==='todayEvent'?first:id==='liveEvents'?rest:null,activeElement:null,querySelector:()=>nav}});
 vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
 ctx.render=()=>{renders++;ctx.paintForegroundEventStrip(now)};
 ctx.renderLiveEvents=()=>{};
 ctx.showWeekendHighlight=()=>ctx.paintForegroundEventStrip(now);
 ctx.paintForegroundEventStrip(now);assert.equal(name.textContent,'Raid Hour · Synthetic Early');assert.equal(strip.hidden,false);
 now=at('18:15:01');ctx.openForegroundEvent();assert.equal(ctx.tab,'Raids');assert.equal(renders,0);
 assert.equal(name.textContent,'Raid Hour · Synthetic Later');assert.equal(strip.hidden,false);
 rest.querySelectorAll=()=>[{dataset:{eventCardKey:ctx.eventCardKey(b)},querySelector:()=>heading}];
 ctx.openForegroundEvent();assert.equal(ctx.tab,'Today');assert.equal(renders,1);
 assert.deepEqual(focused,['exact','scrolled']);assert.equal(strip.hidden,true);assert.equal(strip.dataset.foregroundEventIdentity,undefined);
 // A missing exact card must not focus an unrelated event heading.
 ctx.tab='Raids';ctx.paintForegroundEventStrip(now);rest.querySelectorAll=()=>[];focused=[];
 ctx.openForegroundEvent();assert.equal(ctx.tab,'Today');assert.deepEqual(focused,['nav']);
 // Expired last timer disappears without jumping to Today.
 ctx.tab='Raids';ctx.paintForegroundEventStrip(now);now=at('19:00:01');ctx.openForegroundEvent();
 assert.equal(ctx.tab,'Raids');assert.equal(strip.hidden,true);assert.equal(strip.dataset.foregroundEventIdentity,undefined);
});
