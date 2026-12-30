const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync('index.html','utf8');
const start=Date.parse('2027-01-23T14:00:00+10:00'),end=Date.parse('2027-01-23T17:00:00+10:00');
const now=Date.parse('2027-01-19T08:00:00+10:00');
const url='https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/';
const alias='https://leekduck.com/events/max-battle-day-january-2027/';
const event={title:'Gigantamax Toxtricity Max Battle Day',category:'Max Battles',url,start,end,timeZone:'Australia/Brisbane',timeLabel:'AEST',weekendLocal:true};
const make=()=>{const nodes={todayEvent:{},liveEvents:{}};const context=vm.createContext({
 Date:class extends Date{static now(){return now}},tab:'News',document:{getElementById:id=>nodes[id]},eventFeedError:'',eventFeed:null,esc:String,URL,
 RaidSchedule:require('../raid-schedule.js')
 });vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),context);return {context,nodes}};
test('known named session suppresses only the January 23 official date stub once',()=>{
 const {context:c}=make();
 const ids=rows=>Array.from(c.januaryDateNoticeRows(now,[],'raids','all',rows),x=>x.startDay);
 assert.deepEqual(ids([]),[23,30]);
 assert.deepEqual(ids([event]),[30]);
 assert.deepEqual(ids([{...event,url:alias}]),[30]);
 for(const bad of [{...event,start:start-86400000,end:end-86400000},{...event,start:start+1},{...event,end:end+1},{...event,category:'Raid Battles'},{...event,title:'Gigantamax Inteleon Max Battle Day'},{...event,url:'https://leekduck.com/events/another/'}])assert.deepEqual(ids([bad]),[23,30]);
 const rows=c.newsWithToxtricityProvenance([event,{...event,url:alias}]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].url,url);
 assert.match(rows[0].note,/official January calendar.*community listing, awaiting official details/);
 assert.equal(rows[0].communityTiming,true);
 assert.equal(event.note,undefined);
 assert.deepEqual(ids(rows),[30]);
});
test('actual News rendering shows a single source-labelled timed card and retains offline dates',()=>{
 const {context:c,nodes}=make();
 c.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/<b>Max Battle Day<\/b> · 23 January/);
 assert.match(nodes.liveEvents.innerHTML,/<b>Super Mega Raid Day<\/b> · 30 January/);
 c.eventFeed={checked:now,events:[event,{...event,url:alias}]};
 c.renderLiveEvents();
 let html=nodes.liveEvents.innerHTML;
 assert.equal((html.match(/<h3 class="event-title">Gigantamax Toxtricity Max Battle Day<\/h3>/g)||[]).length,1);
 assert.doesNotMatch(html,/<b>Max Battle Day<\/b> · 23 January/);
 assert.match(html,/<b>Super Mega Raid Day<\/b> · 30 January/);
 assert.match(html,/Date: official January calendar\. Boss and hours: community listing, awaiting official details/);
 assert.match(html,/Community listing/);
 assert.match(html,/Add to calendar: Gigantamax Toxtricity Max Battle Day/);
 assert.match(html,/14:00|2:00 pm/);
 vm.runInContext("newsEventQuery='Max Battle Day';newsEventGroup='raids';renderLiveEvents()",c);
 html=nodes.liveEvents.innerHTML;
 assert.match(html,/1 matching event/);
 assert.doesNotMatch(html,/<b>Max Battle Day<\/b> · 23 January/);
 assert.doesNotMatch(html,/Super Mega Raid Day/);
 vm.runInContext("newsEventQuery='';renderLiveEvents()",c);
 c.eventFeed=null;c.eventFeedError='Offline';c.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/<b>Max Battle Day<\/b> · 23 January/);
 assert.match(nodes.liveEvents.innerHTML,/<b>Super Mega Raid Day<\/b> · 30 January/);
 assert.doesNotMatch(nodes.liveEvents.innerHTML,/Add to calendar: Gigantamax Toxtricity/);
});

test('January 30 community hours are clearly provisional and date-only offline fallback remains',()=>{
 const {context:c,nodes}=make();
 const jan30={title:'Super Mega Raid Day',category:'Raid Day',url:'https://leekduck.com/events/super-mega-raid-day-january-30-2027/',
  start:Date.parse('2027-01-30T14:00:00+10:00'),end:Date.parse('2027-01-30T17:00:00+10:00'),
  timeZone:'Australia/Brisbane',timeLabel:'AEST',weekendLocal:true};
 const ids=rows=>Array.from(c.januaryDateNoticeRows(now,[],'raids','all',rows),x=>x.startDay);
 assert.deepEqual(ids([]),[23,30]);assert.deepEqual(ids([jan30]),[23]);
 assert.deepEqual(ids([{...jan30,end:jan30.end-60000}]),[23,30]);
 const reviewed=c.newsWithToxtricityProvenance([jan30,jan30,event]);
 assert.equal(reviewed.length,2);assert.equal(reviewed[0].communityTiming,true);
 assert.match(reviewed[0].note,/Hours: community listing.*Featured boss and bonuses are not announced/);
 c.eventFeed={checked:now,events:[jan30,jan30,event]};c.renderLiveEvents();
 const html=nodes.liveEvents.innerHTML;
 assert.equal((html.match(/<h3 class="event-title">Super Mega Raid Day<\/h3>/g)||[]).length,1);
 const card=html.match(/<h3 class="event-title">Super Mega Raid Day<\/h3>[\s\S]*?<\/article>/)[0];
 assert.match(card,/<p class="event-when">[\s\S]*?Community hours, unconfirmed<\/p>/);
 assert.match(html,/Featured boss and bonuses are not announced/);
 assert.doesNotMatch(html,/<b>Super Mega Raid Day<\/b> · 30 January/);
 assert.match(html,/Add to calendar: Super Mega Raid Day/);
 assert.match(c.eventCalendarRecord(reviewed[0],now).description,/Hours: community listing.*Featured boss and bonuses are not announced/);
 c.tab='Today';const compact=c.renderEventTile(reviewed[0],true);
 assert.match(compact,/<p class="event-when">[\s\S]*?Community hours, unconfirmed<\/p>/);
 const at=jan30.start+60000;
 const highlights=c.weekendHighlights(at,{checked:at,events:[jan30,jan30]},[]);
 assert.equal(highlights.length,1);assert.equal(highlights[0].communityTiming,true);
 assert.match(c.weekendPopupWindow(highlights[0]),/Community hours, unconfirmed/);
 c.eventFeed=null;c.tab='News';c.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/<b>Super Mega Raid Day<\/b> · 30 January/);
});

test('community-source link has full text-column width on narrow News cards without changing compact Today',()=>{
 const {context:c}=make(), reviewed=c.newsWithToxtricityProvenance([event])[0];
 const html=c.renderEventTile(reviewed,false,true);
 assert.match(html,/data-event-community-timing="true"/);
 assert.match(html,/class="event-link"[^>]+aria-label="Details: Gigantamax Toxtricity Max Battle Day"[\s\S]*?Community listing/);
 assert.match(src,/\.event-tile\[data-event-community-timing\]:not\(\[data-event-compact\]\)\{grid-template-columns:46px minmax\(0,1fr\)/);
 assert.match(src,/\.event-tile\[data-event-community-timing\]:not\(\[data-event-compact\]\)>\.event-link\{grid-column:2\/-1;width:auto;min-width:0;max-width:100%;flex-direction:row;justify-content:flex-start;gap:\.35em;white-space:normal;overflow-wrap:anywhere\}/);
 c.tab='Today';const compact=c.renderEventTile(reviewed,true);
 assert.match(compact,/data-event-compact="true" data-event-community-timing="true"/);
 assert.match(compact,/class="event-compact-actions"/);
 c.tab='News';assert.doesNotMatch(c.renderEventTile({...reviewed,communityTiming:false},false,true),/data-event-community-timing=/);
});
