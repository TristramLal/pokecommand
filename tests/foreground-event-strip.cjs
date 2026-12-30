const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8'),RaidSchedule=require('../raid-schedule.js');
const ctx=vm.createContext({URL,Date,RaidSchedule,esc:s=>String(s??'')});
vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
const at=s=>Date.parse(s+'+10:00');
test('foreground status selects exact current event and rejects unconfirmed, expired, distant, overseas or multi-day timing',()=>{
 const now=at('2027-01-06T18:20:00');
 assert.equal(ctx.foregroundEventStatus(now,null).title,'Mega Latios Raid Hour');
 assert.equal(ctx.foregroundEventStatus(at('2027-01-06T19:00:00'),null),null);
 assert.equal(ctx.foregroundEventStatus(at('2027-01-06T17:30:00'),null),null);
 assert.equal(ctx.foregroundEventStatus(at('2027-01-04T07:00:00'),null).title,'Dynamax Roggenrola during Max Monday');
 assert.equal(ctx.foregroundEventStatus(at('2027-01-23T14:05:00'),{checked:at('2027-01-23T14:05:00'),events:[{title:'Gigantamax Toxtricity Max Battle Day',category:'Max Battles',start:at('2027-01-23T14:00:00'),end:at('2027-01-23T17:00:00'),url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',timeZone:'Australia/Brisbane',weekendLocal:true}]}),null);
 const date=at('2027-03-03T18:10:00'),base={title:'Synthetic Raid Hour',category:'Raid Hour',start:date-600000,end:date+3000000,timeZone:'Australia/Brisbane',url:'https://leekduck.com/events/synthetic-raid-hour/'};
 assert.equal(ctx.foregroundEventStatus(date,{checked:date,events:[base]}).title,base.title);
 assert.equal(ctx.foregroundEventStatus(date,{checked:date-3600001,events:[base]}),null);
 assert.equal(ctx.foregroundEventStatus(date,{checked:date,events:[base]},'Offline'),null);
 for(const flags of [{approximate:true},{communityTiming:true},{claimOnly:true},{bonusOnly:true},{category:'Pokémon GO Tour',title:'Pokémon GO Tour: Alola - Los Angeles 2027'},{end:date+2*86400000},{timeZone:'Europe/London'}]){
  assert.equal(ctx.foregroundEventStatus(date,{checked:date,events:[{...base,...flags}]}),null);
 }
});
test('foreground strip updates existing elements and avoids duplicates on Today and weekends',()=>{
 const now=at('2027-01-06T18:20:00'),text={textContent:''},timer={textContent:''};
 let restored=0;
 const strip={hidden:true,querySelector:s=>s==='.foreground-event-name'?text:timer,set innerHTML(v){throw Error('strip rebuilt')}};
 ctx.document={getElementById:id=>id==='foregroundEventStrip'?strip:null,querySelector:()=>({focus(){restored++}}),activeElement:null};
 ctx.eventFeed=null;ctx.eventFeedError='Offline';ctx.tab='Raids';
 ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,false);assert.equal(text.textContent,'Raid Hour · Mega Latios');assert.equal(timer.textContent,'40m left');
 ctx.paintForegroundEventStrip(now+60000);assert.equal(timer.textContent,'39m left');
 ctx.tab='Today';ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,true);
 ctx.tab='Hunts';ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,false);
 ctx.document.activeElement=strip;ctx.paintForegroundEventStrip(now,true);assert.equal(strip.hidden,true);assert.equal(restored,1);
 ctx.document.activeElement=null;ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,false);
 ctx.paintForegroundEventStrip(at('2027-01-06T19:00:00'));assert.equal(strip.hidden,true);
});
test('weekend banner retains its controls and independently updates only the existing countdown text',()=>{
 const now=at('2027-01-02T14:30:00'),timer={textContent:'',hidden:true};
 const slot={dataset:{},hidden:true,querySelector:s=>s==='.weekend-live-timer'?timer:null};
 const body={dataset:{}},doc={body,getElementById:id=>id==='weekendHighlight'?slot:null,activeElement:null};
 ctx.document=doc;ctx.eventFeed=null;ctx.eventFeedError='Offline';
 ctx.showWeekendHighlight(now);
 assert.match(slot.innerHTML,/Treecko/);assert.match(slot.innerHTML,/Event pop-up/);
 assert.equal(timer.hidden,false);assert.equal(timer.textContent,'Live · 2h 30m left');
 const html=slot.innerHTML;ctx.showWeekendHighlight(now+60000);
 assert.equal(slot.innerHTML,html);assert.equal(timer.textContent,'Live · 2h 29m left');
 ctx.showWeekendHighlight(at('2027-01-02T17:00:00'));
 assert.ok(slot.hidden||timer.hidden);
});
