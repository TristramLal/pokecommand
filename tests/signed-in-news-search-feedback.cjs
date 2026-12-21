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
