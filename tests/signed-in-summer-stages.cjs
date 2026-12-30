const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const scope=vm.createContext({Date,URL,Intl,esc:x=>x,eventSafeDetail:x=>x,featuredRaidDayIds:new Set(),
 eventCardKey:e=>e.id,cloneMorningFeatureId:'morning',cloneEveningFeatureId:'evening',eventArtwork:()=>({kind:'event',svg:''}),eventRange:()=>''});
function load(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i+start.length);
 assert.ok(i>=0&&j>i);
 vm.runInContext(src.slice(i,j),scope);
}
load('function knownOverseasEventLocation(', 'function eventArtwork(');
load(' const chinglingEventId=',' function openVerifiedHatchPlan(');
load(' function eventCalendarStamp(', ' function eventPlanHunt(');
load(' function infographicButton(', 'function paintEventRegion(');
load(' function newsEventNorm(', ' // A date in the official monthly graphic');
const at=v=>Date.parse(v+'+10:00');
test('Summer Splash shows scheduled stage transitions without claiming personal progress',()=>{
 const row=now=>scope.verifiedPlayEvents(null,at(now)).find(e=>e.feedKind==='summer-splash');
 const before=row('2026-12-21T09:59:59');
 assert.match(before.note,/^Next stage: First Splash on 21 Dec at 10:00 am AEST/);
 assert.match(row('2026-12-21T10:00:00').note,/^Latest scheduled stage: First Splash. Next: Second Splash on 4 Jan/);
 assert.match(row('2027-01-04T10:00:00').note,/^Latest scheduled stage: Second Splash. Next: Third Splash on 18 Jan/);
 assert.match(row('2027-01-18T10:00:00').note,/^Latest scheduled stage: Third Splash. Each stage requires finishing the previous research/);
 assert.match(before.note,/Queensland.*8:00 pm AEST on Sun 31 Jan.*separate and in Melbourne/);
 assert.equal(row('2027-01-31T20:00:00'),undefined);
 assert.equal(before.weekendFeature,false);
 assert.equal(before.newsOnly,true);
 const markup=scope.renderEventTile(before);
 assert.match(markup,/<summary>Research stage dates<\/summary>/);
 assert.match(markup,/Third Splash: 18 Jan at 10:00 am AEST/);
 assert.match(markup,/Download infographic: Summer Splash Timed Research/);
 for(const term of ['first','second','third'])assert.equal(scope.newsMatches(before,[term,'splash'],'all'),true);
});
