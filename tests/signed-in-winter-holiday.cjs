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
const id='winter-holiday-2026';
test('Winter Holiday shows the two shiny-eligible raid tiers and separates free and Deluxe bonuses',()=>{
 const rows=(now,feed=null)=>scope.verifiedPlayEvents(feed,at(now)).filter(e=>e.id===id);
 const [e]=rows('2026-12-21T10:00:00');
 assert.equal(e.start,at('2026-12-22T10:00:00'));
 assert.equal(e.end,at('2026-12-28T20:00:00'));
 assert.equal(e.claimUntil,at('2026-12-30T20:00:00'));
 assert.equal(e.weekendFeature,false);
 assert.match(e.note,/free.*half hatch distance from Rank 1.*1.5× Raid XP from Rank 20/);
 assert.match(e.infographicBonuses[0],/1★.*Dedenne.*Wooloo.*Rolycoly.*Shiny/);
 assert.match(e.infographicBonuses[1],/3★.*Sudowoodo.*Tangrowth.*Charjabug.*Clodsire.*Shiny/);
 assert.match(e.infographicBonuses[3],/Field Research.*Swinub.*Delibird.*Cetoddle.*Glalie Mega Energy/);
 assert.match(e.infographicBonuses[4],/25 Dec at 10 am AEST.*midnight starting 26 Dec/);
 assert.match(e.infographicBonuses[5],/Deluxe only.*Rank 1.*Gym spins from Rank 20/);
 assert.ok(e.infographicBonuses.every(text=>text.length<=150));
 for(const tag of ['wooloo','charjabug','cetoddle'])assert.equal(scope.newsMatches(e,[tag],'all'),true);
 assert.match(scope.renderEventTile(e),/<summary>Raid line-up, research and GO Pass<\/summary>/);
 assert.match(scope.renderEventTile(e),/Download infographic: Winter Holiday/);
 assert.equal(rows('2026-12-28T20:00:00').length,0);
 const claims=now=>scope.verifiedRewardClaimRows(at(now)).filter(e=>e.id===id);
 assert.equal(claims('2026-12-28T20:00:00')[0]?.claimOnly,true);
 assert.equal(claims('2026-12-30T19:59:59').length,1);
 assert.equal(claims('2026-12-30T20:00:00').length,0);
});
