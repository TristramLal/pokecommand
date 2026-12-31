const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 for(const match of source.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(match[1],{filename:file});
 // Keep the generic empty-feed fixture outside all verified fallback windows.
 const now=Date.parse('2026-11-10T06:00:00Z');
 const nodes={todayEvent:{},liveEvents:{}};
 const context=vm.createContext({
  Date:class extends Date{static now(){return now}},tab:'Today',
  document:{getElementById:id=>nodes[id]},eventFeedError:'',
  eventFeed:{checked:now,events:[
   {title:'Second Raid Hour',category:'Raid Hour',start:now+300,end:now+600},
   {title:'Current Spotlight Hour',category:'Spotlight Hour',start:now-200,end:now+100},
   {title:'Expired Raid Hour',category:'Raid Hour',start:now-300,end:now},
   {title:'Other news',category:'News',start:now-100,end:now+200},
   {title:'First Raid Hour',category:'Raid Hour',start:now+200,end:now+400},
  ]},esc:String,URL,
 });
 vm.runInContext(source.slice(source.indexOf('function isDashboardEvent('),source.indexOf('async function refreshLiveEvents(')),context);
 context.renderLiveEvents();
 assert.match(nodes.todayEvent.innerHTML,/Happening now.*Current Spotlight Hour/);
 assert.match(nodes.todayEvent.innerHTML,/Community event feed.*Refresh events/);
 assert.match(nodes.todayEvent.innerHTML,/event-highlight.*data-event-art="spotlight"/);
 assert.match(nodes.todayEvent.innerHTML,/<time datetime=/);
 assert.match(nodes.liveEvents.innerHTML,/Coming up/);
 assert.match(nodes.liveEvents.innerHTML,/data-event-art="raid"/);
 assert.equal(context.eventSafeDetail('https://leekduck.com/events/a/'),'https://leekduck.com/events/a/');
 assert.equal(context.eventSafeDetail('https://leekduck.com.example.com/events/a/'),'');
 assert.equal(context.eventSafeDetail('javascript:alert(1)'),'');

 assert.doesNotMatch(nodes.liveEvents.innerHTML,/Current Spotlight Hour|Expired Raid Hour|Other news/);
 assert.ok(nodes.liveEvents.innerHTML.indexOf('First Raid Hour')<nodes.liveEvents.innerHTML.indexOf('Second Raid Hour'));
 assert.equal(nodes.liveEvents.hidden,false);
 context.tab='News';context.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/Happening now.*Other news/);
 assert.match(nodes.liveEvents.innerHTML,/Current Spotlight Hour/);
 context.tab='Today';context.renderLiveEvents();
 context.eventFeed.events.splice(1,1);
 context.eventFeedError='Offline';
 context.renderLiveEvents();
 assert.match(nodes.todayEvent.innerHTML,/Up next.*First Raid Hour.*showing cached results/);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/First Raid Hour/);
 context.eventFeed=null;
 context.renderLiveEvents();
 assert.match(nodes.todayEvent.innerHTML,/Could not load events: Offline/);
 assert.equal(nodes.liveEvents.hidden,true);
 context.tab='News';context.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/Could not load events: Offline/);
 const confirmedNow=Date.parse('2026-12-15T08:00:00Z');
 let verifiedNow=confirmedNow;
 context.Date=class extends Date{static now(){return verifiedNow}};
 context.RaidSchedule=require('../raid-schedule.js');
 context.eventFeedError='Offline';
 context.eventFeed=null;
 for(const tab of ['Today','News']){
  context.tab=tab;context.renderLiveEvents();
  const view=tab==='Today'?nodes.todayEvent:nodes.liveEvents;
  assert.match(view.innerHTML,/class="event-tile event-highlight event-official"/);
  assert.match(view.innerHTML,/class="event-feature-actions"><button[^>]*>Plan this event<\/button><a class="event-link"[^>]*>/);
  assert.match(source,/event-feature-actions\{display:flex;flex-wrap:wrap/);
  assert.match(view.innerHTML,/Featured raids.*Armored Mewtwo.*2:00.*5:00.*AEST.*Psystrike.*No shiny/);
  assert.match(view.innerHTML,/https:\/\/pokemongo\.com\/news\/clone-special-raid-day-2026/);
 }
 const planId='clone-raid-day-armored-mewtwo-2026';
 const sampleControls={},planDialog={close(){sampleControls.closed=true;sampleControls.onclose?.()},addEventListener(name,fn){if(name==='close')sampleControls.onclose=fn},querySelector:s=>sampleControls[s]??={}};
 const oldGet=context.document.getElementById;
 context.document.getElementById=id=>id==='modal'?planDialog:oldGet(id);
 context.data={hunts:[]};context.huntSuggestionSources={floor:'fixture reference'};
 context.huntSuggestionLink=v=>String(v);
 context.TextEncoder=TextEncoder;context.Blob=Blob;context.URL=URL;
 context.setTimeout=(fn,ms)=>{sampleControls.timer=fn;sampleControls.wait=ms;return 1};
 context.clearTimeout=()=>{sampleControls.cleared=true};
 const scheduled=context.eventPlanEvent(planId,verifiedNow);
 const calendarFile=context.eventPlanCalendar(scheduled,verifiedNow),dateBlock=calendarFile.replace(/\r\n /g,'');
 assert.match(dateBlock,/DTSTART:20261219T040000Z\r\nDTEND:20261219T070000Z/);
 assert.match(dateBlock,/UID:clone-raid-day-armored-mewtwo-2026-brisbane@tristramlal\.github\.io/);
 assert.match(dateBlock,/SUMMARY:Armored Mewtwo raid/);
 assert.match(dateBlock,/URL:https:\/\/pokemongo\.com\/news\/clone-special-raid-day-2026/);
 assert.equal(context.eventPlanCalendar({...scheduled,url:'https://pokemongo.com.example.test/raid'},verifiedNow),'');
 assert.equal(context.eventPlanCalendar(scheduled,scheduled.end),'');
 const folding=context.eventPlanCalendar({...scheduled,title:'ポケモン'.repeat(24)+'\nBEGIN:VEVENT; A,B'},verifiedNow);
 assert.ok(folding.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75),'Every line folds at 75 UTF-8 octets');
 assert.match(folding.replace(/\r\n /g,''),/\\nBEGIN:VEVENT\\; A\\,B/);
 assert.equal((folding.match(/(?:^|\r\n)BEGIN:VEVENT\r\n/g)||[]).length,1);
 context.huntSuggestionActive=(hunts,option)=>hunts.find(h=>h.name===option.name&&h.goal===option.goal);
 context.modal=(title,html)=>Object.assign(sampleControls,{title,html});
 assert.equal(context.eventPlanEvent('unverified',verifiedNow),undefined);
 assert.equal(context.eventPlanEvent(planId,Date.parse('2026-12-19T07:00:00Z')),undefined);
 context.openEventPlan(planId);
 assert.equal(sampleControls.title,'My Event Plan');
 assert.match(sampleControls.html,/Armored Mewtwo.*2:00.*5:00.*AEST.*Psystrike.*Hundo.*1 in 216.*1821.*2276.*Windy.*Shiny and Shundo aren’t available.*Bug, Ghost, Dark.*Build my best team/);
 assert.equal(context.data.hunts.length,0,'Opening the plan does not start a hunt');
 assert.equal(sampleControls['[data-event-plan-phase]'].textContent,'Upcoming');
 assert.match(sampleControls.html,/Up to 6 free in-person Raid Passes.*Gym Photo Discs.*Sat, 19 Dec.*12:00.*11:59.*AEST/);
 assert.match(sampleControls.html,/Remote Raid limit: 20.*Fri, 18 Dec.*8:00.*Sun, 20 Dec.*7:59.*AEST.*still need Remote Raid Passes/);
 assert.equal(context.cloneRaidBonusPlan({id:'generic-raid'}),'');
 assert.deepEqual(vm.runInContext('Object.values(cloneRaidBonusWindows).map(t=>new Date(t).toISOString()).join(",")',context),
  '2026-12-18T14:00:00.000Z,2026-12-19T13:59:00.000Z,2026-12-18T10:00:00.000Z,2026-12-20T09:59:00.000Z');
 assert.match(sampleControls['[data-event-plan-calendar]'].href,/^blob:/);
 verifiedNow=scheduled.start;sampleControls.timer();
 assert.equal(sampleControls['[data-event-plan-phase]'].textContent,'Running now');
 verifiedNow=scheduled.end;sampleControls.timer();
 assert.equal(sampleControls['[data-event-plan-phase]'].textContent,'Ended');
 assert.equal(sampleControls['[data-event-plan-team]'].disabled,true);
 assert.equal(sampleControls['[data-event-plan-hunt]'].disabled,true);
 assert.equal(sampleControls['[data-event-plan-calendar]'].hidden,true);
 context.beginSuggestedHunt=()=>assert.fail('Ended event can’t start a hunt');
 sampleControls['[data-event-plan-hunt]'].onclick();
 verifiedNow=confirmedNow;context.openEventPlan(planId);

 context.beginSuggestedHunt=(option,beforeRender)=>{assert.equal(option.name,'Armored Mewtwo');assert.equal(option.goal,'hundo');beforeRender();};
 sampleControls['[data-event-plan-hunt]'].onclick();
 assert.equal(context.tab,'Hunts');
 assert.equal(sampleControls.closed,true);
 context.data.hunts=[{id:'existing',name:'Armored Mewtwo',goal:'hundo'}];
 context.huntHeadingId=id=>'active-'+id;context.focusHuntHeading=id=>sampleControls.focused=id;
 const goalFilter=source.indexOf("let completedHuntGoal='all',activeHuntGoal='all'");
 if(goalFilter!==-1){
  const helpers=source.slice(goalFilter,source.indexOf('function renderActiveHuntList(',goalFilter));
  const goalLookup=source.match(/^function huntGoal\(h\).+$/m)?.[0];
  const goals=source.match(/^const huntGoals=.+$/m)?.[0];
  assert.ok(goalLookup&&goals,'active hunt fixtures need the actual goal logic');
  vm.runInContext(goals+'\n'+helpers+'\n'+goalLookup+"\nactiveHuntGoal='shiny';",context);
  if(helpers.includes('activeHuntQuery'))vm.runInContext("activeHuntQuery='Eevee';",context);
 }
 context.render=()=>{};context.openEventPlan(planId);
 assert.match(sampleControls.html,/View active Hundo hunt/);
 context.beginSuggestedHunt=()=>assert.fail('Existing hunt must not be duplicated');
 sampleControls['[data-event-plan-hunt]'].onclick();
 assert.equal(sampleControls.focused,'active-existing');
 if(goalFilter!==-1){
  assert.equal(vm.runInContext('activeHuntGoal',context),'all');
  if(source.includes("activeHuntQuery=''"))assert.equal(vm.runInContext('activeHuntQuery',context),'');
 }
 context.openScheduledRaid=e=>sampleControls.raid=e;
 sampleControls['[data-event-plan-team]'].onclick();
 assert.equal(sampleControls.raid.name,'Armored Mewtwo');assert.equal(context.tab,'Raids');
 context.tab='News';
 context.eventFeedError='';
 const dates={start:confirmedNow+1000,end:confirmedNow+3000};
 context.eventFeed={events:[{title:'Clone Special Raid Day',category:'Raid Day',...dates},
  ...Array.from({length:27},(_,i)=>({title:'Fixture event '+i,category:'Event',...dates,start:dates.start+i}))]};
 context.renderLiveEvents();
 assert.equal((nodes.liveEvents.innerHTML.match(/class="event-title">Armored Mewtwo/g)||[]).length,1);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/class="event-title">Clone Special Raid Day/);
 const upcoming=nodes.liveEvents.innerHTML.match(/Coming up <span class="event-heading-count">(\d+)<\/span>/);
 assert.ok(upcoming&&Number(upcoming[1])>=27,'The heading counts all 27 fixture events and any current editorial cards');
 assert.ok(nodes.liveEvents.innerHTML.includes('Show '+(Number(upcoming[1])-24)+' more events'));
 assert.equal((nodes.liveEvents.innerHTML.match(/class="event-title">Fixture event \d+<\/h3>/g)||[]).length,27);
 assert.match(nodes.liveEvents.innerHTML,/Show \d+ more events.*Fixture event 26/);
 assert.deepEqual(JSON.parse(JSON.stringify(context.newsPokemonNames({research:[{name:'Café Pokémon'}],raids:[{name:'Café Pokémon'},{name:'Gengar'}],features:['Ignore me']}))),['Café Pokémon','Gengar']);
 context.eventFeed.events.push({title:'Clone Special Raid Day',category:'Raid Day',...dates,pokemon:['Clone Pikachu','Armored Mewtwo']});
 context.eventFeed.events.push({title:'Timed bonus',category:'Timed Research',...dates,pokemon:['Café Pokémon']});
 context.setNewsEventSearch('cafe pokemon');
 assert.match(nodes.liveEvents.innerHTML,/1 matching event.*Timed bonus/);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/Armored Mewtwo/);
 context.setNewsEventGroup('raids');
 assert.match(nodes.liveEvents.innerHTML,/0 matching events.*No matching events/);
 context.setNewsEventSearch('clone pikachu');
 assert.match(nodes.liveEvents.innerHTML,/1 matching event.*Featured raids.*<details class="event-companion"[^>]* open>.*1★ Clone Pikachu.*3★ Clone Venusaur/);
 assert.match(nodes.liveEvents.innerHTML,/6:00 am–2:00 pm and 5:00–9:00 pm AEST/);
 assert.equal(context.eventFeedStatus(verifiedNow),'Showing cached results');
 context.eventFeed.checked=verifiedNow+7200000;
 assert.equal(context.eventFeedAge(verifiedNow),null);
 assert.equal(context.eventFeedCredit(verifiedNow),'');
 context.eventFeed.checked=verifiedNow-30*60000;
 assert.equal(context.eventFeedStatus(verifiedNow),'Local times');
 assert.match(context.eventFeedCredit(verifiedNow),/Last updated <time datetime=/);
 context.eventFeed.checked=verifiedNow-65*60000;
 assert.equal(context.eventFeedStatus(verifiedNow),'Showing cached results');
 context.eventFeedError='Offline';
 assert.equal(context.eventFeedStatus(verifiedNow),'Feed unavailable · showing cached results');
 const cached=context.eventFeed;context.eventFeed=null;
 assert.match(context.eventFeedStatus(verifiedNow),/^Feed unavailable/);
 context.eventFeed=cached;context.eventFeedError='';

 context.setNewsEventSearch('armored mewtwo');
 assert.match(nodes.liveEvents.innerHTML,/1 matching event.*Featured raids.*Armored Mewtwo/);
 context.setNewsEventGroup('research');
 assert.match(nodes.liveEvents.innerHTML,/0 matching events/);
 context.tab='Today';context.renderLiveEvents();
 assert.match(nodes.todayEvent.innerHTML,/Featured raids.*Armored Mewtwo/);
 context.tab='News';context.resetNewsEventSearch();
 assert.match(nodes.liveEvents.innerHTML,/Featured raids.*Armored Mewtwo/);
 verifiedNow=Date.parse('2026-12-19T06:59:59Z');
 context.eventFeed={events:[{title:'Clone Special Raid Day',category:'Raid Day',start:Date.parse('2026-12-18T14:00:00Z'),end:Date.parse('2026-12-19T14:00:00Z'),pokemon:['Armored Mewtwo','Clone Pikachu']}]};
 context.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/Featured raids.*event-title">Armored Mewtwo/);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Other Clone raids/);
 verifiedNow+=1000;
 context.eventFeed=null;context.eventFeedError='Offline';
 context.renderLiveEvents();
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Armored Mewtwo|Psystrike/);
 assert.match(nodes.liveEvents.innerHTML,/Featured raids.*event-title">Other Clone raids.*About .*5:00.*9:00.*AEST.*1★ Clone Pikachu.*None can be shiny/);
 assert.match(nodes.liveEvents.innerHTML,/https:\/\/pokemongo\.com\/news\/clone-special-raid-day-2026/);
 context.tab='Today';context.renderLiveEvents();
 assert.match(nodes.todayEvent.innerHTML,/Featured raids.*event-title"(?: aria-label="Other Clone raids")?>Other Clone raids/);
 context.tab='News';
 context.eventFeedError='';context.eventFeed={events:[{title:'Clone Special Raid Day',category:'Raid Day',start:Date.parse('2026-12-18T14:00:00Z'),end:Date.parse('2026-12-19T14:00:00Z'),pokemon:['Armored Mewtwo','Clone Pikachu']}]};
 context.setNewsEventSearch('armored mewtwo');
 assert.match(nodes.liveEvents.innerHTML,/0 matching events/);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Clone Special Raid Day/,'The broader community card must not resurface an ended raid');
 context.setNewsEventSearch('clone blastoise');
 assert.match(nodes.liveEvents.innerHTML,/1 matching event.*event-title">Other Clone raids/);
 context.resetNewsEventSearch();
 verifiedNow=Date.parse('2026-12-19T10:59:59Z');
 context.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/event-title">Other Clone raids/);
 verifiedNow+=1000;
 context.renderLiveEvents();
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/Featured raids|event-title">Other Clone raids|event-title">Armored Mewtwo/);
 const afterHoursFix=typeof context.newsCloneBonusOnly==='function';
 if(afterHoursFix){
  assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Clone Special Raid Day/,'An ended raid must not revive as an all-day raid');
  assert.match(nodes.liveEvents.innerHTML,/event-title">Clone Raid Day bonuses/);
  assert.match(nodes.liveEvents.innerHTML,/Local raids have ended/);
  context.setNewsEventSearch('armored mewtwo');
  assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Clone Raid Day bonuses/);
  context.resetNewsEventSearch();
 }else assert.match(nodes.liveEvents.innerHTML,/event-title">Clone Special Raid Day/);
 // Weekend highlights prefer the actual raid windows even if the cached community feed reports an all-day listing.
 const dec19=(h,m=0)=>Date.UTC(2026,11,19,h-10,m);
 const featured=t=>context.featuredRaidEvents(t);
 const highlight=(t,feed=null)=>Array.from(context.weekendHighlights(t,feed,featured(t)),e=>[e.title,e.start,e.end]);
 assert.equal(highlight(Date.UTC(2026,11,18,12)).length,0,'Not visible Friday evening Brisbane time');
 assert.deepEqual(highlight(dec19(6)).map(r=>r[0]),['Other Clone raids','Armored Mewtwo']);
 assert.deepEqual(highlight(dec19(14)).map(r=>r[0]),['Armored Mewtwo']);
 assert.deepEqual(highlight(dec19(17)).map(r=>r[0]),['Other Clone raids']);
 assert.equal(highlight(dec19(21)).length,0);
 if(afterHoursFix){
  const umbrella={title:'Clone Special Raid Day',category:'Raid Day',start:dec19(0),end:dec19(23,59),pokemon:['Armored Mewtwo']};
  const unrelated={title:'Fixture different Raid Day',category:'Raid Day',start:dec19(20),end:dec19(23)};
  const freshAt=t=>({checked:t,events:[umbrella,unrelated]});
  assert.deepEqual(highlight(dec19(20,59),freshAt(dec19(20,59))).map(r=>r[0]),['Other Clone raids','Fixture different Raid Day']);
  for(const t of [dec19(21),dec19(21,15)]){
   assert.deepEqual(highlight(t,freshAt(t)).map(r=>r[0]),['Fixture different Raid Day']);
   assert.equal(context.newsCloneBonusOnly(t).category,'Event bonuses');
  }
  assert.equal(context.newsCloneBonusOnly(dec19(24)),null,'Stale All-day UTC data cannot spill the bonus into Sunday');
  const alias={...umbrella,title:'Clone Raid Day bonuses'};
  for(const feed of [null,{checked:dec19(21),events:[umbrella,alias]}]){
   context.eventFeed=feed;
   context.eventFeedError=feed?'':'Offline';
   context.tab='News';
   for(const hour of [dec19(21),dec19(23,59)]){
    verifiedNow=hour;
    context.renderLiveEvents();
    assert.equal((nodes.liveEvents.innerHTML.match(/event-title">Clone Raid Day bonuses/g)||[]).length,1);
    assert.match(nodes.liveEvents.innerHTML,/six free passes total/);
    assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Armored Mewtwo/);
    const card=nodes.liveEvents.innerHTML.match(/data-event-card-key="id:clone-raid-day-pass-bonus-2026">[^]*?<\/article>/)?.[0];
    assert.ok(card);
    assert.doesNotMatch(card,/Plan this event/);
   }
   verifiedNow=dec19(24);
   context.renderLiveEvents();
   assert.doesNotMatch(nodes.liveEvents.innerHTML,/event-title">Clone Raid Day bonuses/);
  }
  context.tab='News';

 }
 // Test generic global and short event types, with a controlled app-local Saturday.
 const sat=new Date(2027,2,13,12).getTime(),early=sat-2*3600000,late=sat+2*3600000;
 const fixtures=[
  {title:'Fixture Raid Day',category:'Raid Day',start:early,end:late},
  {title:'Fixture Hatch Day',category:'Event',start:early,end:late+10*60000},
  {title:'Fixture Research Day',category:'Research',start:late,end:late+3600000},
  {title:'Fixture Raid Day',category:'Raid Day',start:early,end:late},
  {title:'Fixture seasonal raids',category:'Raid Battles',start:early,end:late},
  {title:'Fixture GO Tour overseas',category:'GO Tour',start:early,end:late,weekendLocal:false},
  {title:'Fixture GO Pass',category:'GO Pass',start:early,end:late}
 ];
 assert.deepEqual(highlight(sat,{checked:sat,events:fixtures}).map(r=>r[0]),['Fixture Raid Day','Fixture Hatch Day','Fixture Research Day']);
 assert.equal(highlight(sat,{checked:sat-86400000,events:fixtures}).length,0);
 assert.equal(highlight(sat,{checked:sat+60001,events:fixtures}).length,0);
 assert.equal(highlight(sat+2*86400000,{checked:sat+2*86400000,events:fixtures}).length,0);
 const body={dataset:{}};
 const slot={dataset:{},hidden:true};
 nodes.weekendHighlight=slot;context.document.body=body;
 context.eventFeed={checked:early-500,events:fixtures};
 context.showWeekendHighlight(sat);
 assert.equal(slot.hidden,false);
 assert.equal(body.dataset.weekendTheme,'raid');
 assert.match(slot.innerHTML,/On now.*Fixture Raid Day.*\+2 more today.*Event pop-up/);
 context.showWeekendHighlight(early-1);
 assert.equal(body.dataset.weekendTheme,undefined);
 assert.match(slot.innerHTML,/Later today/);
 context.showWeekendHighlight(late+3600001);
 assert.equal(slot.hidden,true);
 assert.equal(body.dataset.weekendTheme,undefined);
 delete nodes.weekendHighlight;

 assert.match(source,/id="todayEvent".*id="liveEvents" hidden.*Welcome back,/);
 assert.match(source,/raidViews=\{schedule:'Schedule',build:'Build Team',saved:'Saved Teams'\}/);
 assert.match(source,/id="raidView-build" hidden/);
 assert.match(source,/id="raidMode-max" hidden/);
 assert.match(source,/id="copyTopRaidSearch">Copy my team/);
 if(file==='index.html'){
  assert.match(source,/id="similarRaidSearch">Find similar counters/);
  assert.match(source,/id="copyPossibleRaidSearch">Copy weakness filter/);
 }else assert.match(source,/id="copyPossibleRaidSearch">Find more in GO/);
 assert.match(source,/id="startupRecovery".*safeAppUpdate\(this\)/);
 assert.ok(source.includes('background-color:color-mix(in srgb,var(--region-c) 80%,#171d32)'));
 assert.ok(source.includes('--region-a:#9970ef;--region-b:#cc8ef2'));
 assert.ok(source.includes('border-top:2px solid var(--region-glow)'));
 assert.match(source,/padding:calc\(26px \+ env\(safe-area-inset-top,0px\)\)/);
 assert.match(source,/header #headerRegion\{color:#fff4fa;font-weight:750/);
 assert.match(source,/header::before\{content:"";position:absolute;[^}]*pointer-events:none/);

 assert.ok(source.includes('.collection-toolbar summary:focus-visible'));
 assert.match(source,/<nav id="nav" aria-label="Main navigation">/);
 const buttons=['Today','Raids','Pokémon','Hunts','Community','News'].map(tab=>({
  dataset:{tab},attrs:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},
 }));
 const nav={children:buttons,set innerHTML(_){assert.fail('Existing navigation buttons should be retained')}};
 const navContext=vm.createContext({document:{getElementById:()=>nav},tab:'Today'});
 vm.runInContext(source.slice(source.indexOf('function renderNav('),source.indexOf('function render(){')),navContext);
 navContext.renderNav();
 assert.deepEqual(buttons.map(b=>b.attrs['aria-current']),['page',undefined,undefined,undefined,undefined,undefined]);
 navContext.tab='News';navContext.renderNav();
 assert.deepEqual(buttons.map(b=>b.attrs['aria-current']),[undefined,undefined,undefined,undefined,undefined,'page']);
 verifiedNow=Date.parse('2027-02-27T08:10:00Z'); // 6:10 pm Saturday in Queensland.
 context.tab='News';context.newsEventQuery='';context.newsEventGroup='all';
 const globalTitle='Pokémon GO Tour: Alola - Global 2027';
 const gFeed={checked:verifiedNow,events:[
  {title:globalTitle,category:'Pokémon GO Tour',start:Date.parse('2027-02-27T00:00:00Z'),end:Date.parse('2027-02-28T08:00:00Z'),url:'https://leekduck.com/events/pokemon-go-tour-alola-global-2027/'},
  {title:'Pokémon GO Tour: Alola - Los Angeles 2027',category:'Pokémon GO Tour',start:verifiedNow+100,end:verifiedNow+10000,url:'https://leekduck.com/events/pokemon-go-tour-alola-los-angeles-2027/'}]};
 context.eventFeed=gFeed;context.renderLiveEvents();
 const todayTitle='Pokémon GO Tour: Alola – Global';
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/Happening now|Global 2027<\/h3>/,'The overnight feed card is removed');
 assert.match(nodes.liveEvents.innerHTML,/Los Angeles 2027/,'The in-person listing is unchanged');
 assert.match(nodes.liveEvents.innerHTML,/Day 2<\/h3>.*Sun, 28 Feb.*10:00.*6:00.*AEST/);
 assert.deepEqual(JSON.parse(JSON.stringify(context.weekendHighlights(verifiedNow,gFeed,[]))),[],'No Tour pop-up in the Saturday night gap');
 const beforeDay=Date.parse('2027-02-26T23:00:00Z');
 const daily=context.verifiedPlayEvents(gFeed,beforeDay).filter(e=>e.title.startsWith(todayTitle));
 assert.equal(daily.length,2);
 assert.equal(daily[0].end-daily[0].start,8*3600000);
 assert.equal(daily[1].start-daily[0].end,16*3600000);
 assert.equal(context.weekendHighlights(daily[0].start,gFeed,[])[0].title,todayTitle+' · Day 1');
 assert.equal(context.weekendHighlights(daily[1].start,gFeed,[])[0].title,todayTitle+' · Day 2');
 verifiedNow=Date.parse('2026-12-25T23:30:00Z');context.eventFeed=null;context.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/Chingling Hatch Day.*11:00.*5:00.*AEST.*pokemongo\.com\/news\/chingling-hatch-day-2026/);
 const hatch=context.eventPlanEvent('chingling-hatch-day-2026');
 assert.equal(hatch.planKind,'hatch');
 context.openEventPlan(hatch.id);
 assert.match(sampleControls.html,/Hatch Day checklist.*2 km Eggs.*half hatch distance.*does not stack.*complete the free Timed Research.*claim the Incubator and XP.*no exact odds/is);
 assert.doesNotMatch(sampleControls.html,/Build my best team|Start Hundo hunt|paid ticket/);
 assert.match(sampleControls.html,/Download calendar file.*Queensland Hatch Day window.*Nothing is added automatically/);
 assert.match(sampleControls.html,/double Candy.*does not stack/);
 const hatchCalendar=context.eventPlanCalendar(hatch,verifiedNow).replace(/\r\n /g,'');
 assert.match(hatchCalendar,/DTSTART:20261226T010000Z\r\nDTEND:20261226T070000Z/);
 assert.match(hatchCalendar,/SUMMARY:Chingling Hatch Day\r\n/);
 assert.doesNotMatch(hatchCalendar,/SUMMARY:Chingling Hatch Day raid/);
 assert.match(hatchCalendar,/UID:chingling-hatch-day-2026-brisbane@tristramlal\.github\.io/);
 assert.equal(context.eventPlanCalendar(hatch,hatch.end),'');
 assert.equal(context.eventPlanCalendar({...hatch,id:'community-fixture'},verifiedNow),'');
 assert.match(sampleControls['[data-event-plan-calendar]'].href,/^blob:/);
 verifiedNow=hatch.end;
 sampleControls.timer();
 assert.equal(sampleControls['[data-event-plan-calendar]'].hidden,true);
 let prevented=false;
 sampleControls['[data-event-plan-calendar]'].onclick({preventDefault(){prevented=true;}});
 assert.equal(prevented,true,'An ended event never downloads a calendar, even if click races the timer');
 planDialog.close();
 verifiedNow=hatch.start-1;
 context.document.body={dataset:{weekendPreview:'true'}};
 context.openEventPlan(hatch.id);
 assert.doesNotMatch(sampleControls.html,/Download calendar file/);
 planDialog.close();
 delete context.document.body;
 verifiedNow=hatch.end;
 assert.equal(context.eventPlanEvent(hatch.id),undefined);
 assert.equal(context.verifiedPlayFeedKind({title:'Pokémon GO Tour: Alola - Los Angeles 2027'}),'');
 assert.equal(context.verifiedPlayFeedKind({title:'Chingling Hatch Day',start:Date.parse('2027-12-26T01:00:00Z')}),'','Leave a future event with the same name alone');

 // A feed refresh can replace an entire card. A non-raid plan has
 // no Clone companion disclosure, so focus must use its own stable key.
 const previousPlan={dataset:{eventPlanKey:'chingling-hatch-day-2026'}};
 const focusTrace=[];
 const currentPlan={dataset:{eventPlanKey:'chingling-hatch-day-2026'},focus:opts=>focusTrace.push(['right',opts.preventScroll])};
 const differentPlan={dataset:{eventPlanKey:'clone-raid-day-armored-mewtwo-2026'},focus:opts=>focusTrace.push(['wrong',opts.preventScroll])};
 const refresh={focus:opts=>focusTrace.push(['refresh',opts.preventScroll])};
 const focusRegion={eventMarkup:'previous',contains:node=>node===previousPlan,
  querySelectorAll:key=>key==='[data-event-plan-key]'?[differentPlan,currentPlan]:[],
  querySelector:key=>key==='#refreshEventCards'?refresh:null};
 context.document.activeElement=previousPlan;
 context.paintEventRegion(focusRegion,'updated section');
 assert.deepEqual(focusTrace,[['right',true]],'Use the same event key without requiring a companion or scrolling');
 context.paintEventRegion(focusRegion,'updated section');
 assert.equal(focusTrace.length,1,'Same markup does not repaint or move focus');
 focusRegion.querySelectorAll=key=>key==='[data-event-plan-key]'?[differentPlan]:[];
 context.paintEventRegion(focusRegion,'event expired');
 assert.equal(focusTrace.at(-1)[0],'refresh','A removed plan focuses a scoped control, not a different event');
 context.document.activeElement={dataset:{eventPlanKey:'chingling-hatch-day-2026'}};
 context.paintEventRegion(focusRegion,'unrelated focus');
 assert.equal(focusTrace.length,2,'Do not steal focus from another section');
 context.document.activeElement=null;
 verifiedNow=Date.parse('2026-11-12T20:00:00Z');
 context.eventFeed={events:Array.from({length:25},(_,i)=>({title:'Fixture event '+i,category:'Event',start:verifiedNow+5000+i,end:verifiedNow+50000+i}))};
 context.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/Show 1 more event<\/summary>/);

}
console.log('Stable and beta mobile Today ordering, cached and empty states, and raid planner shortcuts passed');

for(const [file,prefix] of [['index.html','pokecommand'],['beta/index.html','pokecommand-beta']]){
 const profileHtml=require('node:fs').readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
 const legacy={trainer:' Old trainer ',pokemon:[{id:'unchanged',name:'Pikachu'}],hunts:[{id:'retained'}]};
 const snapshot=JSON.stringify(legacy),store=new Map([[prefix+':data:v1',snapshot]]),profileKey=prefix+':trainer-profile:v1';
 let deny=false;
 const vm=require('node:vm'),assert=require('node:assert/strict');
 const ctx=vm.createContext({data:legacy,localStorage:{getItem:key=>store.get(key)??null,setItem(key,value){
  assert.equal(key,profileKey,'Profile edits cannot write to the collection or other storage');
  if(deny)throw Error('quota');
  store.set(key,value);
 }}});
 vm.runInContext(profileHtml.slice(profileHtml.indexOf('const TRAINER_PROFILE_KEY='),profileHtml.indexOf('function eventTimestamp(')),ctx);
 const run=code=>vm.runInContext(code,ctx);
 assert.equal(run('JSON.stringify(readTrainerProfile())'),'{"name":"Old trainer","level":null}');
 assert.equal(run('trainerRaidNote()'),'');
 for(const v of ['0','81','2.5','2e1','0x20','NaN'])assert.throws(()=>run('storeTrainerProfile("Wrong",'+JSON.stringify(v)+')'));
 assert.equal(store.size,1,'No default profile written automatically');
 for(const [level,expected] of [[30,'false,false,false'],[31,'true,false,false'],[69,'true,false,false'],[70,'true,true,true'],[79,'true,true,true'],[80,'true,true,false']]){
  run('storeTrainerProfile(" New trainer ","'+level+'")');
  assert.equal(run('readTrainerProfile().level'),level);
  assert.equal(run('Object.values(trainerPerks(readTrainerProfile().level)).join()'),expected);
 }
 assert.equal(run('readTrainerProfile().name'),'New trainer');
 assert.match(run('trainerRaidNote()'),/Eligible for Candy XL when offered/);
 deny=true;
 assert.throws(()=>run('storeTrainerProfile("Not saved","31")'));
 assert.equal(run('readTrainerProfile().level'),80);
 deny=false;
 run('storeTrainerProfile("","")');
 assert.equal(run('readTrainerProfile().name'),'');
 assert.equal(run('readTrainerProfile().level'),null);
 assert.equal(store.get(prefix+':data:v1'),snapshot);
 assert.equal(JSON.stringify(legacy),snapshot);
 store.set(profileKey,'{');
 assert.equal(run('readTrainerProfile().name'),'Old trainer');
}
console.log('Trainer profile storage isolation, legacy fallback and perk thresholds passed');

require("./pokedex.cjs");

for(const file of ['index.html','beta/index.html']){
 const src=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const history=[],panels={};
 const makeButton=key=>({tagName:'BUTTON',dataset:key,focus(opts){history.push(['focus',this,opts.preventScroll])},
  scrollIntoView(opts){history.push(['scroll',this,opts.block])}});
 const button=makeButton({lineupId:'fixture',lineupBoss:'Eevee'});
 const fallback=makeButton({raidView:'schedule'});
 const outer={open:false,parentElement:{closest:()=>null}};
 const inner={open:false,parentElement:{closest:()=>outer}};
 const replaced=makeButton({lineupId:'fixture',lineupBoss:'Eevee'});
 replaced.closest=()=>inner;
 let options=[replaced];
 const root={querySelectorAll:()=>options};
 const context=vm.createContext({
  RaidSchedule:{weak:()=>['Fighting'],maxBossPresets:()=>['Dynamax Eevee']},esc:String,
  makeRaidPlan:raid=>raid,syncRaidBossPicker:()=>{},paintScheduledPlanner:()=>{},team:()=>{},
  restoreMaxPlan:()=>{},maxReadiness:()=>{},trainerRaidNote:()=>'',card:(title,body)=>title+body,
  document:{getElementById:id=>id==='raidSchedule'?root:panels[id],
   querySelectorAll:()=>[],querySelector:()=>fallback},
 });
 vm.runInContext(src.slice(src.indexOf('function raidControlKey('),src.indexOf('function renderRaidSchedule()')),context);
 vm.runInContext(src.slice(src.indexOf('const raidViews='),src.indexOf('function restoreMaxPlan(')),context);
 assert.equal((context.raidWorkspace().match(/Back to raid schedule/g)||[]).length,2);
 if(file==="index.html")assert.match(context.raidWorkspace(),/id="maxBossPreset"[^>]*>[\s\S]*<option>Dynamax Eevee<\/option>/);
 for(const kind of ['Standard','Max']){
  inner.open=outer.open=false;
  context.openScheduledRaid({kind,name:'Eevee'},true,button);
  assert.equal(vm.runInContext('raidView',context),'build');
  assert.equal(vm.runInContext('raidMode',context),kind==='Max'?'max':'standard');
  context.openScheduledRaid({kind:'Standard',name:'Pikachu'},false);
  context.returnToRaidSchedule();
  assert.equal(vm.runInContext('raidView',context),'schedule');
  assert.equal(inner.open,true,'The refreshed boss details open before the return control is focused');
  assert.equal(outer.open,true,'The enclosing schedule section opens too');
  assert.deepEqual(history.splice(0),[['focus',replaced,true],['scroll',replaced,'center']]);
 }
 context.openScheduledRaid({kind:'Standard',name:'Eevee'},true,button);
 options=[];
 context.returnToRaidSchedule();
 assert.deepEqual(history.splice(0),[['focus',fallback,true],['scroll',fallback,'start']],'Expired raids return to Schedule instead');
 context.openScheduledRaid({kind:'Standard',name:'Eevee'},true,button);
 options=[replaced];
 context.openScheduledRaid({kind:'Standard',name:'Eevee'});
 context.returnToRaidSchedule();
 assert.deepEqual(history.splice(0),[['focus',fallback,true],['scroll',fallback,'start']],'Entry via an event does not use an old Schedule origin');
}
console.log('Standard and Max Raid builders return to the same schedule control, or to Schedule when it has gone');

for(const file of ['index.html','beta/index.html','beta/weekend-preview.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const moves=[];
 const shellHeading={focus(){moves.push('focus News')},scrollIntoView(){moves.push('scroll News')}};
 const folds={outer:{open:false,parentElement:{closest:()=>null}}};
 folds.inner={open:false,parentElement:{closest:()=>folds.outer}};
 const summary={focus(){moves.push('focus Clone details')},scrollIntoView(){moves.push('scroll Clone details')}};
 const companion={open:false,querySelector:()=>summary};
 const first={title:'First event',start:1000,end:3000};
 const shown={title:'Same name',start:1000,end:3000};
 const wrongDay={title:'Same name',start:2000,end:4000};
 const armored={id:'clone-raid-day-armored-mewtwo-2026',title:'Armored Mewtwo'};
 const morning={id:'clone-raid-day-morning-2026',title:'Other Clone raids',search:'Clone Pikachu'};
 const doc={getElementById:id=>id==='liveEvents'?root:shellHeading};
 let rows=[first,shown,wrongDay],tiles=[],paint=0;
 const root={querySelectorAll:selector=>selector==='[data-event-card-key]'?tiles:[],contains:()=>true};
 const ctx=vm.createContext({document:doc,featuredRaidEvents:()=>[],weekendHighlights:()=>rows,
  eventFeed:null,tab:'Today',newsEventGroup:'raids',newsEventQuery:'old',
  newsEventNorm:s=>String(s??'').toLowerCase(),
  render:()=>{},renderLiveEvents:()=>{paint++;}});
 vm.runInContext(source.slice(source.indexOf(' function eventCardKey('),source.indexOf(' function renderEventTile(')),ctx);
 vm.runInContext(source.slice(source.indexOf('function paintEventRegion('),source.indexOf('const newsEventGroups=')),ctx);
 vm.runInContext(source.slice(source.indexOf(' function openWeekendHighlights('),source.indexOf(' function newsEventToolbar(')),ctx);
 const tile=(event,label)=>{
  const card={dataset:{eventCardKey:ctx.eventCardKey(event)},querySelector:()=>heading};
  const heading={classList:{contains:v=>v==='event-title'},closest:s=>s==='article'?{querySelector:()=>companion}:s==='[data-event-card-key]'?card:folds.inner,
   focus(options){assert.equal(options.preventScroll,true);moves.push('focus '+label)},
   scrollIntoView(options){assert.equal(options.block,'start');moves.push('scroll '+label)}};
  return card;
 };
 tiles=[tile(first,'first'),tile(wrongDay,'wrong day'),tile(shown,'shown'),tile(armored,'Armored')];
 ctx.openWeekendHighlights(shown);
 assert.equal(ctx.tab,'News');assert.equal(ctx.newsEventGroup,'all');assert.equal(ctx.newsEventQuery,'');
 assert.equal(folds.inner.open,true);assert.equal(folds.outer.open,true);
 assert.deepEqual(moves.splice(0),['focus shown','scroll shown'],'Multiple events should still scroll to the one shown');
 doc.activeElement=tiles[2].querySelector('.event-title');
 tiles=[tile(shown,'replacement')];
 ctx.paintEventRegion(root,'new fixture markup');
 assert.deepEqual(moves.splice(0),['focus replacement'],'Feed repaint retains keyboard focus on that exact event heading');
 doc.activeElement=null;
 rows=[morning,armored];tiles=[tile(armored,'Armored')];
 ctx.openWeekendHighlights(morning);
 assert.equal(companion.open,true);
 assert.deepEqual(moves.splice(0),['focus Clone details','scroll Clone details']);
 if(source.includes(' const cloneMorningFeatureId=')){
  tiles=[tile(armored,'Armored'),tile(morning,'Morning Clones')];
  ctx.openWeekendHighlights(morning);
  assert.deepEqual(moves.splice(0),['focus Morning Clones','scroll Morning Clones']);
 }
 rows=[first];tiles=[tile(first,'first')];
 ctx.openWeekendHighlights(shown);
 assert.deepEqual(moves.splice(0),['focus News','scroll News'],'Do not focus an event window that ended after the popup opened');
 assert.equal(paint,source.includes(' const cloneMorningFeatureId=')?4:3);
}
console.log('Weekend popups focus their exact News card after rendering, including unfolded Clone details');

// Run the exact official asset logic in another device timezone, rather than
// assuming the Node runner's local clock always matches the player's.
{
 const {spawnSync}=require('node:child_process');
 const childSource=`
  const fs=require('node:fs'),vm=require('node:vm');
  const source=fs.readFileSync(process.argv[1],'utf8');
  const pull=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
  const c=vm.createContext({RaidSchedule:require('./raid-schedule.js'),esc:String,TextEncoder,URL,
   newsEventNorm:s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),
   huntSuggestionLink:s=>s});
  vm.runInContext((source.includes('function knownOverseasEventLocation(')?pull('function knownOverseasEventLocation(','function eventArtwork('):'')+(source.includes('function january30CommunityNews(')?pull(' function toxtricityJanuaryNews(',' function januaryDateNoticeRows('):'')+pull('function eventRange(',' function eventCardKey(')+pull(' function weekendBounds(',' const weekendPopupSeen='),c);
  const now=Date.parse('2026-12-18T22:30:00Z');
  const local={title:'Synthetic Community Day',category:'Community Day',start:now-300000,end:now+300000};
  const feed={checked:now,events:[local]};
  const official=c.featuredRaidEvents(now);
  const selected=official.find(e=>e.id==='clone-raid-day-armored-mewtwo-2026');
  const events=c.weekendHighlights(now,feed,official);
  const hatch=c.verifiedPlayEvents(null,Date.parse('2026-12-25T00:00:00Z')).find(e=>e.id==='chingling-hatch-day-2026');
  console.log(JSON.stringify({
   raid:c.eventPlanCalendar(selected,now).replace(/\\r\\n /g,''),
   hatch:c.eventPlanCalendar(hatch,Date.parse('2026-12-25T00:00:00Z')).replace(/\\r\\n /g,''),
   bonuses:c.cloneRaidBonusPlan(selected),
   isLocalWeekend:[0,6].includes(new Date(now).getDay()),
   localEventShown:events.some(e=>e===local),
   armoredShown:events.some(e=>e.id===selected.id),
   morning:official.filter(e=>e.id==='clone-raid-day-morning-2026'),
   morningAtCutover:c.featuredRaidEvents(Date.parse('2026-12-19T04:00:00Z')).some(e=>e.id==='clone-raid-day-morning-2026'),
  }));
 `;
 for(const file of ['index.html','beta/index.html']){
  let reference;
  for(const tz of ['Australia/Brisbane','America/Los_Angeles','Europe/London','Pacific/Auckland']){
   const p=spawnSync(process.execPath,['-e',childSource,file],{cwd:path.join(__dirname,'..'),env:{...process.env,TZ:tz},encoding:'utf8',timeout:8000});
   assert.equal(p.status,0,'Timezone fixture failed in '+tz+': '+p.stderr);
   const snapshot=JSON.parse(p.stdout);
   const dedicatedMorning=fs.readFileSync(path.join(__dirname,'..',file),'utf8').includes(' const cloneMorningFeatureId=');
   assert.equal(snapshot.morning.length,dedicatedMorning?1:0);
   if(dedicatedMorning){
    assert.deepEqual([snapshot.morning[0].start,snapshot.morning[0].end],[Date.parse('2026-12-18T20:00:00Z'),Date.parse('2026-12-19T04:00:00Z')]);
    assert.equal(snapshot.morning[0].infoOnly,true);
   }
   assert.equal(snapshot.morningAtCutover,false);
   assert.equal(snapshot.armoredShown,true,'Queensland Saturday is identified even on a device still on Friday');
   assert.equal(snapshot.localEventShown,snapshot.isLocalWeekend,'Unverified local events follow the device day instead');
   assert.match(snapshot.raid,/DTSTART:20261219T040000Z\r\nDTEND:20261219T070000Z/);
   assert.match(snapshot.hatch,/DTSTART:20261226T010000Z\r\nDTEND:20261226T070000Z/);
   assert.match(snapshot.bonuses,/Fri, 18 Dec.*8:00.*Sun, 20 Dec.*7:59.*AEST/);
   const {raid,hatch,bonuses}=snapshot;
   const output={raid,hatch,bonuses};
   if(reference)assert.deepEqual(output,reference,file+' official windows must not drift in '+tz);
   else reference=output;
  }
 }
}
console.log('Official Queensland weekend display, raid/hatch exports and pass bonuses stay stable across four device timezones');

for(const file of ['index.html','beta/index.html','beta/weekend-preview.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const entered=[],trace=[];
 const make=()=>({focus(){trace.push('focus')}});
 const controls=Object.fromEntries(['close','dismiss','details','optout'].map(key=>['.weekend-popup-'+key,make()]));
 const extras=[0,1,2].map(i=>({dataset:{weekendExtra:String(i)}}));
 const modal={open:false,dataset:{},innerHTML:'',querySelector:key=>controls[key],
  querySelectorAll:()=>extras,close(){this.open=false},showModal(){this.open=true}};
 const ctx=vm.createContext({document:{hidden:false,getElementById:id=>id==='weekendEventPopup'?modal:null,querySelector:()=>null},
  weekendPopupSeen:new Set(),weekendPopupDay:()=> '2027-01-02',weekendPopupsHidden:()=>false,weekendVariant:()=>'',safeWeekendArt:()=>'',weekendPopupWindow:()=>'',
  esc:x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;'),eventArtwork:()=>({kind:'raid',svg:''}),
  openWeekendHighlights:event=>entered.push(event)});
 vm.runInContext(source.slice(source.indexOf(' function syncWeekendPopup('),source.indexOf(' function replayWeekendPopup(')),ctx);
 const rows=['Primary','Later <event>','Third','Fourth','Fifth'].map((title,i)=>({id:'e'+i,title,start:i>0?300:100,end:500}));
 ctx.syncWeekendPopup(rows,200);
 assert.equal(modal.open,true);
 assert.match(modal.innerHTML,/data-weekend-extra="0"><span>Later &lt;event&gt;<\/span> <small>Later|data-weekend-extra="0"><span>Later &lt;event&gt;<\/span><small>Later/);
 assert.match(modal.innerHTML,/And 1 more on News/);
 assert.doesNotMatch(modal.innerHTML,/Fifth/);
 extras[0].onclick();
 assert.equal(modal.open,false);
 assert.equal(entered.at(-1),rows[1],'A secondary event opens its own exact card');
 ctx.syncWeekendPopup(rows,200,true);
 extras[2].onclick();
 assert.equal(entered.at(-1),rows[3]);
 ctx.syncWeekendPopup(rows,200,true);
 controls['.weekend-popup-details'].onclick();
 assert.equal(entered.at(-1),rows[0],'Primary details still open the featured event');
}
console.log('Weekend popups route each secondary event to its own News card');
