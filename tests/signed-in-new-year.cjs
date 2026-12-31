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
const id='new-years-2027';
test('verified New Year card gives accurate AEST timing, distinct choices and no takeover popup',()=>{
 const rows=now=>scope.verifiedPlayEvents(null,at(now)).filter(e=>e.id===id);
 const [e]=rows('2026-12-21T09:12:00');
 assert.equal(e.start,at('2026-12-29T10:00:00'));
 assert.equal(e.end,at('2027-01-04T20:00:00'));
 assert.equal(e.weekendFeature,false);
 assert.match(e.note,/4:00 am AEST on 30 Dec.*55.*since 2021 or earlier/);
 assert.match(e.note,/Finish and claim Timed Research by 8:00 pm AEST on 4 Jan/);
 assert.deepEqual(Array.from(e.pokemon),['Abra','Aipom','Popplio']);
 assert.equal(e.infographicBonuses.length,6);
 assert.match(e.infographicBonuses[0],/Curveball.*Abra.*Galarian Mr[.] Mime/);
 assert.match(e.infographicBonuses[1],/PokéStops.*Aipom.*Gardevoir/);
 assert.match(e.infographicBonuses[2],/Berries.*Mamoswine.*Popplio/);
 assert.match(e.infographicBonuses[3],/1★.*top hat Pikachu.*ribbon Jigglypuff.*Hoothoot.*Shiny/);
 assert.match(e.infographicBonuses[4],/2 km.*Riolu.*Toxel.*5 curveballs = Abra.*5 spins = Aipom.*5 catch Berries = Popplio/);
 assert.equal(rows('2027-01-04T20:00:00').length,0);
 assert.equal(scope.verifiedRewardClaimRows(at('2027-01-04T20:00:00')).filter(e=>e.id===id).length,0);
 const html=scope.renderEventTile(e);
 assert.match(html,/<summary>Research paths, raids and Eggs<\/summary>/);
 assert.match(html,/Download infographic: New Year’s 2027/);
 for(const terms of [['galarian','mime'],['hoothoot'],['lucky','trades']])
  assert.equal(scope.newsMatches(e,terms,'all'),true);
});
test('only the known New Year 2027 feed row is deduplicated',()=>{
 const start=at('2026-12-29T00:00:00');
 const f=(title,url)=>scope.verifiedPlayFeedKind({title,url,start});
 assert.equal(f('New Year’s 2027','https://leekduck.com/events/new-years-2027/'),'new-year');
 assert.equal(f('Celebrate the start of 2027','https://pokemongo.com/en/news/new-years-2027'),'new-year');
 assert.equal(f('New Year’s 2026','https://pokemongo.com/news/new-years-2026'),'');
});

test('Lucky Trade candidate search uses the global cutoff and stays scoped to New Year News',()=>{
 const row=now=>scope.verifiedPlayEvents(null,Date.parse(now)).find(e=>e.id===id);
 const before=row('2026-12-29T17:59:59.999Z'),after=row('2026-12-29T18:00:00Z');
 assert.equal(before.luckyTradeStarted,false);
 assert.equal(after.luckyTradeStarted,true);
 const early=scope.renderEventTile(before,false,true),active=scope.renderEventTile(after,false,true);
 assert.match(early,/rule starts 30 Dec at 4:00 am AEST/);
 assert.match(active,/rule is in effect/);
 assert.match(early,/does not confirm trade eligibility or your remaining limit/);
 assert.match(early,/<textarea readonly rows="1">year2021<\/textarea>/);
 assert.doesNotMatch(scope.renderEventTile(after),/data-new-year-go-search/);
 assert.equal(scope.newsMatches(after,['year2021'],'all'),true);
 assert.equal(row('2027-01-04T10:00:00Z'),undefined);
});

test('research comparison exposes path-specific community rewards and remains within the event disclosure',()=>{
 const e=scope.verifiedPlayEvents(null,at('2026-12-30T12:00:00')).find(e=>e.id===id);
 const html=scope.renderEventTile(e);
 assert.match(html,/data-new-year-paths/);
 assert.match(html,/Abra · curveballs[\s\S]*Medicham[\s\S]*Delphox[\s\S]*Grumpig[\s\S]*Galarian Mr. Mime/);
 assert.match(html,/Aipom · spins[\s\S]*Machamp[\s\S]*Alolan Marowak[\s\S]*Emolga[\s\S]*Gardevoir/);
 assert.match(html,/Popplio · Berries[\s\S]*Donphan[\s\S]*Girafarig[\s\S]*Pyroar[\s\S]*Mamoswine/);
 assert.match(html,/five egg hatches, three raid wins and ten Field Research tasks/);
 assert.match(html,/community-reported/);assert.match(html,/leekduck.com\/events\/new-years-2027/);assert.match(html,/serebii.net\/pokemongo/);
 assert.ok(html.indexOf('Research paths, raids and Eggs')<html.indexOf('data-new-year-paths'));
 assert.equal(scope.newsMatches(e,['alolan','marowak'],'all'),true);
 assert.equal(scope.newsMatches(e,['girafarig'],'all'),true);
 assert.equal(scope.newYearPathDetails({...e,id:'other-event'}),'');
 assert.equal(scope.newYearPathDetails({...e,claimOnly:true}),'');
 assert.equal(scope.verifiedPlayEvents(null,at('2027-01-04T20:00:00')).some(e=>e.id===id),false);
});
