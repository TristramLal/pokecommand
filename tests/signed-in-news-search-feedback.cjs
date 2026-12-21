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
