const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const source=fs.readFileSync('index.html','utf8'),at=s=>Date.parse(s+'+10:00');
const make=()=>{
 const nodes={todayEvent:{},liveEvents:{}};
 const c=vm.createContext({Date:class extends Date{static now(){return at('2027-02-01T08:00:00')}},tab:'News',document:{getElementById:id=>nodes[id]},eventFeedError:'',eventFeed:null,esc:String,URL,RaidSchedule:require('../raid-schedule.js')});
 vm.runInContext(source.slice(source.indexOf('function isDashboardEvent('),source.indexOf('async function refreshLiveEvents(')),c);
 return {c,nodes};
};
const examples=[
 {title:'February Community Day',category:'Community Day',url:'https://leekduck.com/events/february-communityday2027/',start:at('2027-02-06T14:00:00'),end:at('2027-02-06T17:00:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST',weekendLocal:true},
 {title:'Raid Day',category:'Raid Day',url:'https://leekduck.com/events/raid-day-february-2027/',start:at('2027-02-13T14:00:00'),end:at('2027-02-13T17:00:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST',weekendLocal:true}
];
test('official February date-only notices remain discoverable offline without creating live timing',()=>{
 const {c,nodes}=make(),now=at('2027-02-01T08:00:00');
 const ids=(time,terms=[],group='all',window='all',rows=[])=>Array.from(c.februaryDateNoticeRows(time,terms,group,window,rows),e=>e.day);
 assert.deepEqual(ids(now),[6,13]);
 assert.deepEqual(ids(now,[],'community','week'),[6]);assert.deepEqual(ids(now,[],'raids','week'),[]);
 assert.deepEqual(ids(now,[],'raids'),[13]);assert.deepEqual(ids(now,['february'],'all'),[6]);
 assert.deepEqual(ids(now,[],'all','active'),[]);assert.deepEqual(ids(now,[],'all','ending'),[]);
 assert.deepEqual(ids(at('2027-02-06T08:00:00'),[],'all','upcoming'),[13]);
 assert.deepEqual(ids(at('2027-02-07T00:00:00')),[13]);assert.deepEqual(ids(at('2027-02-14T00:00:00')),[]);
 c.renderLiveEvents();
 const html=nodes.liveEvents.innerHTML;
 assert.match(html,/<b>February Community Day<\/b> · 6 February/);
 assert.match(html,/<b>Raid Day<\/b> · 13 February/);
 const notice=html.match(/February dates announced[\s\S]*?<\/section>/)[0];
 assert.match(notice,/Exact play hours unannounced/);assert.match(notice,/save-the-date-s25/);
 assert.doesNotMatch(notice,/Add to calendar|data-event-countdown|2:00 pm|14:00/);
 assert.deepEqual(Array.from(c.weekendHighlights(at('2027-02-06T15:00:00'),null,[])),[]);
});
test('exact reviewed community listing replaces only matching stub and marks provisional hours',()=>{
 const {c,nodes}=make(),now=at('2027-02-01T08:00:00'),ids=rows=>Array.from(c.februaryDateNoticeRows(now,[],'all','all',rows),e=>e.day);
 assert.deepEqual(ids(examples),[]);
 for(const row of examples){
   const other=row===examples[0]?13:6;
   assert.deepEqual(ids([row]),[other]);
   assert.deepEqual(ids([{...row,start:row.start+1}]),[6,13]);
   assert.deepEqual(ids([{...row,url:'https://leekduck.com/events/unrelated/'}]),[6,13]);
   const [reviewed]=c.newsWithToxtricityProvenance([row,row]);
   assert.equal(reviewed.communityTiming,true);assert.match(reviewed.note,/Featured Pokémon and bonuses are not announced/);
   assert.equal(row.communityTiming,undefined);
 }
 c.eventFeed={checked:now,events:[examples[0],examples[0],examples[1]]};c.renderLiveEvents();
 const html=nodes.liveEvents.innerHTML;
 assert.doesNotMatch(html,/February dates announced/);
 assert.equal((html.match(/<h3 class="event-title">February Community Day<\/h3>/g)||[]).length,1);
 assert.equal((html.match(/<h3 class="event-title">Raid Day<\/h3>/g)||[]).length,1);
 assert.match(html,/Community hours, unconfirmed/);
 assert.match(html,/Add to calendar: February Community Day/);
 assert.match(c.eventCalendarRecord(c.newsWithToxtricityProvenance([examples[0]])[0],now).description,/awaiting official confirmation/);
 const when=examples[0].start+60000;
 const highlight=c.weekendHighlights(when,{checked:when,events:[examples[0]]},[]);
 assert.equal(highlight.length,1);assert.equal(highlight[0].communityTiming,true);
});
