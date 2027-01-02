const test=require('node:test'),assert=require('node:assert/strict'),raid=require('../raid-schedule.js'),fs=require('node:fs');
const at=t=>Date.parse(t+'+10:00');
test('Max community fallback callout clearly labels uncertain evidence for shiny and hundo',()=>{
 const now=at('2026-12-30T18:22:00');
 for(const goal of ['shiny','hundo']){
  const rows=raid.lookahead(null,now,{goal,resource:'max'}),pick=raid.lookaheadSuggestion(rows,goal,'max');
  assert.ok(pick.community);assert.equal(pick.name,'Dynamax Beldum');
  assert.match(raid.lookaheadReason(pick,goal),/^Community-listed · /);assert.equal(raid.lookaheadShinyLabel(pick),'Community-listed shiny possible');
  assert.equal(raid.lookaheadHundoOdds(pick),null);
 }
});
test('exact reviewed Max target is preferred when overlapping an uncertain listing, not claimed as better odds',()=>{
 const rows=raid.lookahead(null,at('2027-01-17T10:00:00'),{goal:'shiny',resource:'max'}),inteleon=rows.find(r=>r.name==='Gigantamax Inteleon');
 const community={name:'Gigantamax Toxtricity',kind:'Max',battleMode:'max-community-day',community:true,shiny:true};
 for(const goal of ['hundo','shiny']){
  assert.equal(raid.lookaheadSuggestion([community,inteleon],goal,'max'),inteleon);
  assert.equal(raid.lookaheadSuggestion([community,{...inteleon,owned:true}],goal,'max'),community);
  assert.equal(raid.lookaheadSuggestion([community,{...inteleon,url:'https://leekduck.com/events/unverified/'}],goal,'max'),community);
 }
 assert.match(raid.lookaheadReason(inteleon,'hundo'),/if usual Max IV floor applies/);
 assert.doesNotMatch(raid.lookaheadReason({...inteleon,url:'https://leekduck.com/events/unverified/'},'hundo'),/1 in 216/);
 assert.equal(raid.lookaheadHundoOdds(inteleon),null);
});
test('verified boost labels do not leak to unverified or shiny-unavailable listings',()=>{
 const mega=raid.lookahead(null,at('2027-01-08T10:00:00'),{goal:'shiny',resource:'raid'}).find(r=>r.name==='Mega Froslass');
 assert.equal(raid.lookaheadShinyLabel(mega),'Boosted shiny chance');
 assert.equal(raid.lookaheadShinyLabel({...mega,url:'https://leekduck.com/events/unverified/'}),'Shiny possible');
 assert.equal(raid.lookaheadShinyLabel({...mega,community:true}),'Community-listed shiny possible');
 assert.equal(raid.lookaheadShinyLabel({...mega,shinyUnavailable:true}),'Shiny unavailable');
 assert.equal(raid.lookaheadSuggestion([{...mega,shinyUnavailable:true}],'shiny','raid'),null);
 const src=fs.readFileSync('index.html','utf8');
 assert.match(src,/All listed targets recorded':'No qualifying listings yet'/);
 assert.match(src,/esc\(RaidSchedule.lookaheadShinyLabel\(r\)\)/);
});

test('Roggenrola Max Monday offers an exact budget Ground option without inventing the Toxtricity date or tier',()=>{
 const event={title:'Dynamax Roggenrola during Max Monday',category:'Max Mondays',start:at('2027-01-04T06:00:00'),end:at('2027-01-04T21:00:00'),url:'https://leekduck.com/events/max-mondays-2027-01-04/',weekendLocal:true,timeZone:'Australia/Brisbane'};
 const guide=raid.maxMondayGuide(event);assert.equal(guide.pokemon,'Dynamax Roggenrola');assert.equal(guide.bullets.length,6);
 assert.match(guide.bullets[5],/50 Candy.*eligible traded Boldore.*200-Candy/);
 assert.match(guide.note,/Mud-Slap.*Max Quake.*double weakness.*community-listed, not officially confirmed.*reappraise.*train Max Moves afterwards/);
 assert.equal(guide.links.length,2);assert.equal(guide.links[0].url,'https://pokemongo.com/news/trade-evolution');
 assert.equal(raid.maxMondayGuide({...event,end:event.end-1}),null);
 assert.equal(raid.maxMondayGuide({...event,url:'https://leekduck.com/events/other/'}),null);
 const other={...event,title:'Dynamax Slowpoke during Max Monday',start:at('2027-01-11T06:00:00'),end:at('2027-01-11T21:00:00'),url:'https://leekduck.com/events/max-mondays-2027-01-11/'};
 const slow=raid.maxMondayGuide(other);assert.equal(slow.bullets.length,5);
 assert.match(slow.note,/standard Dynamax Slowpoke.*Slowbro rather than Slowking.*19–25 Jan.*free Field Research.*task amounts are unannounced.*cannot Dynamax while Mega Evolved/);
 assert.equal(slow.links[0].url,'https://pokemongo.com/news/gone-fishing-2027');
 assert.equal(slow.links[1].url,'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1211-what-are-max-pokemon/');
 assert.equal(raid.maxMondayGuide({...other,end:other.end-1}),null);
 const src=fs.readFileSync('index.html','utf8');assert.match(src,/reviewed.note\?\{guideNote:reviewed.note\}/);assert.match(src,/reviewed.links.map\(l=>/);
});
