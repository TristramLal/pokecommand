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
 const strip={hidden:true,dataset:{},querySelector:s=>s==='.foreground-event-name'?text:timer,set innerHTML(v){throw Error('strip rebuilt')}};
 ctx.document={getElementById:id=>id==='foregroundEventStrip'?strip:null,querySelector:()=>({focus(){restored++}}),activeElement:null};
 ctx.eventFeed=null;ctx.eventFeedError='Offline';ctx.tab='Raids';
 ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,false);assert.equal(text.textContent,'Raid Hour · Mega Latios');assert.equal(timer.textContent,'40m left');
 ctx.paintForegroundEventStrip(now+60000);assert.equal(timer.textContent,'39m left');
 ctx.tab='Today';ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,true);
 ctx.tab='Hunts';ctx.paintForegroundEventStrip(now);assert.equal(strip.hidden,false);
 ctx.document.activeElement=strip;ctx.paintForegroundEventStrip(now,ctx.eventCardKey(ctx.foregroundEventStatus(now,null)));assert.equal(strip.hidden,true);assert.equal(restored,1);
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

test('a different weekend highlight does not hide an exact active session',()=>{
 const now=at('2027-01-02T14:30:00'),bannerTime={textContent:'',hidden:true},text={textContent:''},timer={textContent:''};
 const weekend={dataset:{},hidden:true,querySelector:s=>s==='.weekend-live-timer'?bannerTime:null};
 const strip={hidden:true,dataset:{},querySelector:s=>s==='.foreground-event-name'?text:timer};
 ctx.document={body:{dataset:{}},getElementById:id=>id==='weekendHighlight'?weekend:id==='foregroundEventStrip'?strip:null,activeElement:null};
 ctx.eventFeedError='';ctx.tab='Raids';
 const other={title:'Synthetic Raid Day',category:'Raid Day',start:at('2027-01-02T14:00:00'),end:at('2027-01-02T15:00:00'),timeZone:'Australia/Brisbane',url:'https://leekduck.com/events/synthetic-raid-day/'};
 ctx.eventFeed={checked:now,events:[other]};
 ctx.showWeekendHighlight(now);
 assert.match(weekend.innerHTML,/Treecko/);
 assert.equal(bannerTime.textContent,'Live · 2h 30m left');
 assert.equal(strip.hidden,false);assert.equal(text.textContent,'Raid Day · Synthetic');assert.equal(timer.textContent,'30m left');
 ctx.showWeekendHighlight(at('2027-01-02T15:00:00'));
 assert.equal(strip.hidden,true);assert.equal(bannerTime.hidden,false);
 ctx.eventFeed=null;
});

test('cached known weekday session can trigger bounded revalidation without showing stale time',()=>{
 const date=at('2027-03-03T18:10:00'),base={title:'Synthetic Raid Hour',category:'Raid Hour',start:date-600000,end:date+3000000,timeZone:'Australia/Brisbane',url:'https://leekduck.com/events/synthetic-raid-hour/'};
 const feed=(row,checked=date-3600000)=>({checked,events:[row]});
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed(base)),true);
 assert.equal(ctx.foregroundEventStatus(date,feed(base)),null);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed(base,date-3599999)),false);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed(base,date),'Offline'),true);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed({...base,start:date+60000})),true);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed({...base,start:date+60001})),false);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed({...base,end:date})),false);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed(base,date-86400000)),false);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed(base,date+60001),'Offline'),false);
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,null),false);
 for(const flags of [{newsOnly:true},{communityTiming:true},{dateOnly:true},{approximate:true},{claimOnly:true},{bonusOnly:true},{category:'Event',title:'Season'},{timeZone:'Europe/London'},{end:date+86400000}]){
  assert.equal(ctx.foregroundEventFeedNeedsRefresh(date,feed({...base,...flags})),false);
 }
 const maxDate=at('2027-01-04T07:05:00'),max={title:'Dynamax Roggenrola during Max Monday',category:'Max Mondays',start:at('2027-01-04T06:00:00'),end:at('2027-01-04T21:00:00'),timeZone:'Australia/Brisbane',weekendLocal:true,url:'https://leekduck.com/events/max-mondays-2027-01-04/'};
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(maxDate,feed(max,maxDate-3600000)),false);
 const toxDate=at('2027-01-23T14:05:00'),tox={title:'Gigantamax Toxtricity Max Battle Day',category:'Max Battles',start:at('2027-01-23T14:00:00'),end:at('2027-01-23T17:00:00'),url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',timeZone:'Australia/Brisbane',weekendLocal:true};
 assert.equal(ctx.foregroundEventFeedNeedsRefresh(toxDate,feed(tox,toxDate-3600000)),false);
});
test('passive refresh coalesces pending requests, retains existing cooldown and never polls hidden or unrelated views',()=>{
 const now=at('2027-03-03T18:10:00'),base={title:'Synthetic Raid Hour',category:'Raid Hour',start:now-600000,end:now+3000000,timeZone:'Australia/Brisbane'};
 ctx.eventFeed={checked:now-3600000,events:[base]};ctx.eventFeedError='';
 ctx.document={hidden:false,getElementById:()=>null};
 let requests=0;ctx.refreshLiveEvents=()=>requests++;
 const set=(pending,attempt)=>vm.runInContext('eventFeedPending='+pending+';eventFeedAttemptedAt='+attempt,ctx);
 set(false,null);ctx.refreshForegroundEventFeed(now);assert.equal(requests,1);
 set(true,null);ctx.refreshForegroundEventFeed(now);assert.equal(requests,1);
 set(false,now-119999);ctx.refreshForegroundEventFeed(now);assert.equal(requests,1);
 set(false,now-120000);ctx.refreshForegroundEventFeed(now);assert.equal(requests,2);
 ctx.document.hidden=true;ctx.refreshForegroundEventFeed(now);assert.equal(requests,2);
 ctx.document.hidden=false;ctx.eventFeed.checked=now;ctx.refreshForegroundEventFeed(now);assert.equal(requests,2);
 ctx.eventFeed.checked=now-3600000;ctx.document.getElementById=id=>id==='stage-gate'?{}:null;ctx.document.documentElement={hasAttribute:()=>false};
 ctx.refreshForegroundEventFeed(now);assert.equal(requests,2);
 ctx.eventFeed=null;set(false,null);
});


test('a multi-day weekend popup gets a new daily key at local midnight without reloading',()=>{
 const source=src.slice(src.indexOf(' const weekendPopupSeen='),src.indexOf(' function replayWeekendPopup('));
 const make=()=>({focus(){}}),controls=Object.fromEntries(['close','dismiss','details','optout'].map(k=>['.weekend-popup-'+k,make()]));
 const modal={open:false,dataset:{},innerHTML:'',querySelector:key=>controls[key]||null,querySelectorAll:()=>[],close(){this.open=false},showModal(){this.open=true}};
 const storage=new Map(),body={dataset:{weekendPreview:'true'}};
 const popupCtx=vm.createContext({Date,URL,document:{hidden:false,body,getElementById:id=>id==='weekendEventPopup'?modal:null,querySelector:()=>null},
  window:{localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}},location:{pathname:'/'},
  esc:s=>String(s??''),eventArtwork:()=>({kind:'research',svg:''}),cloneEveningFeatureId:'never',eventRange:()=>'',openWeekendHighlights:()=>{}});
 vm.runInContext(source,popupCtx);
 const row={id:'multi',title:'Synthetic Weekend Research',category:'Research Day',start:at('2027-01-02T10:00:00'),end:at('2027-01-03T17:00:00')};
 const saturday=at('2027-01-02T23:59:59'),sunday=at('2027-01-03T00:00:00');
 popupCtx.syncWeekendPopup([row],saturday);assert.equal(modal.open,true);const first=modal.weekendPopupKey;
 controls['.weekend-popup-dismiss'].onclick();assert.equal(modal.open,false);
 popupCtx.syncWeekendPopup([row],saturday);assert.equal(modal.open,false,'no repeated popup in same visit/day');
 vm.runInContext("weekendPopupPreference={day:'2027-01-02',hidden:true}",popupCtx);
 popupCtx.syncWeekendPopup([row],saturday,true);assert.equal(modal.open,true,'explicit replay works while hidden for that day');
 modal.close();popupCtx.syncWeekendPopup([row],sunday);assert.equal(modal.open,true,'Sunday gets its own popup in same page');
 assert.notEqual(modal.weekendPopupKey,first);assert.match(modal.innerHTML,/Hide pop-ups for today/);
 controls['.weekend-popup-dismiss'].onclick();popupCtx.syncWeekendPopup([row],sunday+1000);assert.equal(modal.open,false);
 popupCtx.syncWeekendPopup([],row.end);assert.equal(modal.open,false);
});

test('first January weekend highlights Treecko only during the local Saturday and keeps bonus hours separate',()=>{
 const rows=(time)=>{const now=at(time);return ctx.weekendHighlights(now,null,ctx.featuredRaidEvents(now));};
 assert.deepEqual(Array.from(rows('2027-01-01T23:59:59'),x=>x.title),[]);
 assert.deepEqual(Array.from(rows('2027-01-02T00:00:00'),x=>x.title),['Treecko Community Day Classic']);
 assert.equal(rows('2027-01-02T13:59:59')[0].start,at('2027-01-02T14:00:00'));
 assert.equal(ctx.foregroundEventStatus(at('2027-01-02T13:59:59'),null),null);
 const start=ctx.foregroundEventStatus(at('2027-01-02T14:00:00'),null);
 assert.equal(start.title,'Treecko Community Day Classic');assert.equal(start.end,at('2027-01-02T17:00:00'));
 assert.equal(ctx.foregroundEventStatus(at('2027-01-02T16:59:59'),null).title,start.title);
 for(const time of ['2027-01-02T17:00:00','2027-01-02T21:00:00','2027-01-03T00:00:00']){
  assert.equal(rows(time).length,0);assert.equal(ctx.foregroundEventStatus(at(time),null),null);
 }
});
