const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 for(const match of source.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(match[1],{filename:file});
 const now=Date.parse('2026-12-07T06:00:00Z');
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
  ]},eventDate:v=>new Date(v).toISOString(),esc:String,card:(title,body)=>'<article>'+title+body+'</article>',
 });
 vm.runInContext(source.slice(source.indexOf('function isDashboardEvent('),source.indexOf('async function refreshLiveEvents(')),context);
 context.renderLiveEvents();
 assert.match(nodes.todayEvent.innerHTML,/Happening now.*Current Spotlight Hour/);
 assert.match(nodes.todayEvent.innerHTML,/Community event feed.*Refresh events/);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/Current Spotlight Hour|Expired Raid Hour|Other news/);
 assert.ok(nodes.liveEvents.innerHTML.indexOf('First Raid Hour')<nodes.liveEvents.innerHTML.indexOf('Second Raid Hour'));
 assert.equal(nodes.liveEvents.hidden,false);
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
 assert.match(source,/id="todayEvent".*Welcome back,.*id="liveEvents" hidden/);
 assert.match(source,/raidViews=\{schedule:'Schedule',build:'Build Team',saved:'Saved Teams'\}/);
 assert.match(source,/id="raidView-build" hidden/);
 assert.match(source,/id="raidMode-max" hidden/);
 assert.match(source,/id="copyTopRaidSearch">Copy my team/);
 assert.match(source,/id="copyPossibleRaidSearch">Find more in GO/);
 assert.match(source,/id="startupRecovery".*safeAppUpdate\(this\)/);
 assert.ok(source.includes('background-color:color-mix(in srgb,var(--region-c) 80%,#171d32)'));
 assert.ok(source.includes('--region-a:#9970ef;--region-b:#cc8ef2'));
 assert.ok(source.includes('border-top:2px solid var(--region-glow)'));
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
}
console.log('Stable and beta mobile Today ordering, cached and empty states, and raid planner shortcuts passed');
