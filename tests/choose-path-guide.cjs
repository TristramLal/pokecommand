const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {eventCard}=require('../infographics.js');
const s=fs.readFileSync('index.html','utf8');
test('official dated Choose Your Path windows retain time-zone claim caveat and exact feed deduplication',()=>{
 const ctx=vm.createContext({Date:class extends Date{static now(){return Date.parse('2027-01-01T06:52:00+10:00')}},tab:'News',document:{getElementById:()=>({})},eventFeedError:'Offline',eventFeed:null,esc:String,URL,RaidSchedule:require('../raid-schedule.js')});
 vm.runInContext(s.slice(s.indexOf('function isDashboardEvent('),s.indexOf('async function refreshLiveEvents(')),ctx);
 for(const [day,last,label] of [['2027-01-12','2027-01-18','January 12, 2027'],['2027-01-26','2027-02-01','January 26, 2027'],['2027-02-16','2027-02-21','February 16, 2027']]){
  const start=Date.parse(day+'T10:00:00+10:00'),end=Date.parse(last+'T20:00:00+10:00'),id='choose-path-'+day;
  const rows=(feed,when)=>ctx.verifiedPlayEvents(feed,when).filter(e=>e.id===id);
  assert.equal(rows(null,start-14*86400000-1).length,0);
  assert.equal(rows(null,start-14*86400000).length,1);
  const [r]=rows(null,start);
  assert.equal(r.newsOnly,true);assert.equal(r.weekendFeature,false);
  assert.equal(r.start,start);assert.equal(r.end,end);assert.equal(r.timeZone,'Australia/Brisbane');
  assert.match(r.note,/Explore, Catch or Battle/);assert.match(r.note,/timezone where you first claimed/);
  assert.match(r.guideNote,/timer in Pokémon GO/);
  assert.equal(rows(null,end-1).length,1);assert.equal(rows(null,end).length,0);
  const feed={title:'Choose Your Path: Daydream Destinations ('+label+')',url:'https://leekduck.com/events/choose-your-path-daydream-destinations-'+day+'/',start,end};
  assert.equal(ctx.verifiedPlayFeedKind(feed),id);
  assert.equal(rows({events:[feed]},start-30*86400000).length,1);
  for(const tweak of [{url:'https://example.invalid/events/choose-your-path-daydream-destinations-'+day+'/'},{start:start+3600000},{end:end+3600000},{title:'Different research'}])assert.equal(ctx.verifiedPlayFeedKind({...feed,...tweak}),'');
 }
});
