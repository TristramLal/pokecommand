const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const a=src.indexOf(' function eventSearchFeedback('),b=src.indexOf(' function eventFeedCredit(',a);
assert.ok(a>=0&&b>a);
const format=vm.runInNewContext(src.slice(a,b)+'\neventSearchFeedback');
const feedback=(...args)=>({...format(...args)});
test('News avoids a false no-match claim while the first feed request is loading',()=>{
 assert.deepEqual(feedback(0,true,true,false,true,false),{count:'Checking for matching events…',empty:''});
 assert.deepEqual(feedback(0,true,false,false,true,false),{count:'Checking for matching events…',empty:''});
 assert.deepEqual(feedback(1,true,true,false,true,false),{count:'1 matching event so far · Checking for more…',empty:''});
});
test('News distinguishes a failed first load and saved results from a current search',()=>{
 assert.match(feedback(0,true,false,false,true,true).empty,/No matching official highlights.*Refresh events/);
 assert.equal(feedback(2,true,false,false,true,true).count,'2 matching events in official highlights');
 assert.match(feedback(0,true,false,true,true,false).empty,/No matching events in the saved listings/);
 assert.equal(feedback(1,true,false,true,false,true).count,'1 matching event in the available listings');
 assert.deepEqual(feedback(0,true,false,true,false,false),{count:'0 matching events',empty:'No matching events. Try another name or clear the filters.'});
 assert.equal(feedback(0,false,false,true,false,false).empty,'No current or upcoming events in the feed.');
 assert.match(src,/feedback=eventSearchFeedback\(matches,filtering,eventFeedPending/);
});

test('Brisbane weekend uses Saturday to Monday exclusive and stays put on Sunday',()=>{
 const first=src.indexOf(' function brisbaneNewsWeekend('),last=src.indexOf(' function newsEventNorm(',first);
 const f=vm.runInNewContext(src.slice(first,last)+'\n({brisbaneNewsWeekend,newsMatchesWeekend,newsMatchesWindow})');
 const now=Date.parse('2026-12-21T06:12:00Z'),start=Date.parse('2026-12-25T14:00:00Z'),end=Date.parse('2026-12-27T14:00:00Z');
 for(const t of [now,start-1,start,end-1])assert.deepEqual({...f.brisbaneNewsWeekend(t)},{start,end});
 assert.deepEqual({...f.brisbaneNewsWeekend(end)},{start:start+7*86400000,end:end+7*86400000});
 const range=f.brisbaneNewsWeekend(now);
 assert.equal(f.newsMatchesWeekend(start-1000,start,now,range),false);
 assert.equal(f.newsMatchesWeekend(end,end+1000,now,range),false);
 assert.equal(f.newsMatchesWeekend(start-1000,start+1,now,range),true);
 assert.equal(f.newsMatchesWeekend(start,start+1,start+1,range),false);
 assert.equal(f.newsMatchesWindow({start,end},now,'weekend',range),true);
 assert.equal(f.newsMatchesWindow({start:now-100,end:now+100},now,'weekend',range),false);
 assert.equal(f.newsMatchesWindow({start:now-100,end:now+100},now,'active',null),true);
 assert.equal(f.newsMatchesWindow({start,end},now,'upcoming',null),true);
 assert.equal(f.newsMatchesWeekend(NaN,end,now,range),false);
});

test('Today weekend shortcut opens an unfiltered Brisbane weekend and focuses News',()=>{
 const a=src.indexOf(' function openBrisbaneWeekendNews('),b=src.indexOf(' function newsEventToolbar(',a);
 assert.ok(a>=0&&b>a);
 const calls=[],scope=vm.createContext({tab:'Today',newsEventQuery:'old',newsEventGroup:'raids',newsEventWindow:'upcoming',
  render:()=>calls.push('render'),document:{getElementById:id=>{
   assert.equal(id,'newsEventsHeading');
   return {focus:o=>calls.push(o.preventScroll?'focus':'unexpected focus'),scrollIntoView:o=>calls.push(o.block)};
  }}});
 vm.runInContext(src.slice(a,b),scope);
 scope.openBrisbaneWeekendNews();
 assert.equal(scope.tab,'News');
 assert.equal(scope.newsEventQuery,'');
 assert.equal(scope.newsEventGroup,'all');
 assert.equal(scope.newsEventWindow,'weekend');
 assert.deepEqual(calls,['render','focus','start']);
 assert.match(src,/<section id="todayEvent">[^]*?<\/section><div class="event-feed-foot"><button [^>]+id="todayWeekendNews" onclick="openBrisbaneWeekendNews\(\)"/);
});

test('Next seven days uses Brisbane dates, keeps ongoing events, and excludes the eighth day',()=>{
 const first=src.indexOf('const newsEventGroups='),last=src.indexOf(' function huntFeedFields(',first);
 const f=vm.runInNewContext(src.slice(first,last)+'\n({newsBrisbaneRange,newsMatchesWindow,januaryDateNoticeRows})');
 const now=Date.parse('2026-12-21T08:42:00Z');
 const start=Date.parse('2026-12-20T14:00:00Z'),end=Date.parse('2026-12-27T14:00:00Z');
 assert.deepEqual({...f.newsBrisbaneRange(now,'week')},{start,end});
 assert.deepEqual({...f.newsBrisbaneRange(end,'week')},{start:end,end:end+7*86400000});
 assert.equal(f.newsBrisbaneRange(NaN,'week'),null);
 assert.equal(f.newsMatchesWindow({start:start-1,end:now+1},now,'week'),true);
 assert.equal(f.newsMatchesWindow({start:start-1,end:now},now,'week'),false);
 assert.equal(f.newsMatchesWindow({start:end-1,end:end+1},now,'week'),true);
 assert.equal(f.newsMatchesWindow({start:end,end:end+1},now,'week'),false);
 const january=Date.parse('2027-01-19T16:00:00+10:00');
 assert.deepEqual(Array.from(f.januaryDateNoticeRows(january,[],'all','week'),r=>r.title),['Max Battle Day']);
 assert.deepEqual(Array.from(f.januaryDateNoticeRows(january,[],'research','week'),r=>r.title),[]);
 assert.match(src,/Today and the next six days: /);
});

test('signed-in event feed treats local wall times as Brisbane and preserves absolute times',()=>{
 const a=src.indexOf('function eventTimestamp('),b=src.indexOf('function isDashboardEvent(',a);
 const parse=vm.runInNewContext(src.slice(a,b)+'\neventTimestamp');
 const start=Date.parse('2026-12-26T18:00:00+10:00');
 assert.equal(parse('2026-12-26T18:00:00',true),start);
 assert.equal(parse('2026-12-26T18:00',true),start);
 assert.equal(parse('2026-12-26T18:00:00.125',true),start+125);
 assert.equal(parse('2026-12-26T08:00:00Z',false),start);
 assert.equal(parse('2026-12-26T17:00:00+09:00',true),start);
 assert.equal(parse(start/1000,false),start);
 assert.equal(parse(String(start),false),start);
 assert.ok(Number.isNaN(parse('2026-12-26T18:00:00',false)));
 assert.ok(Number.isNaN(parse('2026-02-30T18:00:00',true)));
 assert.ok(Number.isNaN(parse('2026-12-31T24:00:00',true)));
 assert.ok(Number.isNaN(parse(Infinity,true)));
 assert.match(src,/weekendLocal:item\.is_local_time===true,timeZone:'Australia\/Brisbane',timeLabel:'AEST'/);
 assert.match(src,/EVENT_KEY='pokecommand:live-events:v2'/);
});

test('Ending in 24 hours includes active windows and reward claims up to the exact cutoff',()=>{
 const first=src.indexOf('const newsEventGroups='),last=src.indexOf(' function huntFeedFields(',first);
 const f=vm.runInNewContext(src.slice(first,last)+'\n({newsMatchesWindow,januaryDateNoticeRows})');
 const now=Date.parse('2027-01-23T07:00:00Z'),day=86400000;
 const show=(start,end)=>f.newsMatchesWindow({start,end},now,'ending');
 assert.equal(show(now-1,now+day),true);
 assert.equal(show(now,now+day),true);
 assert.equal(show(now-1,now+day+1),false);
 assert.equal(show(now-1,now),false);
 assert.equal(show(now+1,now+2),false);
 assert.equal(show(NaN,now+1),false);
 assert.equal(show(now-1,Infinity),false);
 assert.equal(f.januaryDateNoticeRows(now,[],'all','ending').length,0);
 assert.match(src,/items.sort\(byDeadline\);official.sort\(byDeadline\)/);
 assert.match(src,/verifiedRewardClaimRows\(now\).*newsMatchesWindow\(e,now,window,timingRange\)/);
});
