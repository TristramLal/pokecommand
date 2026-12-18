const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
for(const file of ['index.html','beta/index.html']){
const beta=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const start=beta.indexOf("const chinglingEventId=");
const end=beta.indexOf(" function openVerifiedHatchPlan(");
assert(start>=0&&end>start);
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ctx=vm.createContext({URL,newsEventNorm:norm,eventSafeDetail:s=>s});
vm.runInContext(beta.slice(start,end),ctx);
const d=s=>Date.parse(s);
const now=d('2026-12-16T21:00:00+10:00');
const search=(items,word)=>items.filter(e=>e.title.toLowerCase().includes(word));
const empty=ctx.verifiedPlayEvents(null,now);
const tree=search(empty,'treecko')[0],char=search(empty,'charcadet')[0];
assert(tree&&char);
assert.equal(tree.start,d('2027-01-02T04:00:00Z'));
assert.equal(tree.end,d('2027-01-02T07:00:00Z'));
assert.equal(char.start,d('2027-01-16T04:00:00Z'));
assert.equal(char.end,d('2027-01-16T07:00:00Z'));
for(const event of [tree,char]){
 assert.equal(event.timeZone,'Australia/Brisbane');
 assert.equal(event.timeLabel,'AEST');
 assert(event.infoOnly);
 assert.match(event.note,/9:00 pm AEST/);
 assert.equal(search(ctx.verifiedPlayEvents(null,event.end),event.pokemon[0].toLowerCase()).length,0);
}
assert.match(tree.note,/Frenzy Plant/);
assert.match(char.note,/Armor Cannon.*Bitter Blade/);
const duplicate=[
 {title:'January 2027 Community Day Classic: Treecko',start:tree.start,url:'https://leekduck.com/events/january-communitydayclassic2027/'},
 {title:'January Community Day: Charcadet',start:char.start,url:'https://leekduck.com/events/january-communityday2027/'},
 {title:'Treecko Community Day Classic',start:d('2027-07-15T14:00:00+10:00'),url:'https://leekduck.com/events/future-treecko/'},
 {title:'February 2027 Community Day',start:d('2027-02-06T14:00:00+10:00')}
];
assert.equal(ctx.verifiedPlayFeedKind(duplicate[0]),'treecko');
assert.equal(ctx.verifiedPlayFeedKind(duplicate[1]),'charcadet');
assert.equal(ctx.verifiedPlayFeedKind(duplicate[2]),'');
assert.equal(ctx.verifiedPlayFeedKind(duplicate[3]),'');
assert.equal(search(ctx.verifiedPlayEvents({events:duplicate},now),'treecko').length,1);
assert.equal(search(ctx.verifiedPlayEvents({events:duplicate},now),'charcadet').length,1);
assert.match(beta,/eventFeed\.events\.filter\(e=>!verifiedPlayFeedKind\(e\)\&\&!cloneRaidUmbrella\(e\)\)/);
assert.match(beta,/!verifiedPlayFeedKind\(e\)&&isWeekendPlayEvent\(e\)/);
assert.equal(search(ctx.verifiedPlayEvents(null,d('2026-10-01T00:00:00+10:00')),'charcadet').length,0);
console.log('PASS: confirmed January event hours, move deadlines, fallback timing and feed de-dup classification');

const safe=vm.createContext({URL,newsEventNorm:norm});
vm.runInContext(beta.slice(beta.indexOf('function eventSafeDetail('),beta.indexOf('// Featured raids share')),safe);
vm.runInContext(beta.slice(start,end),safe);
const all=safe.verifiedPlayEvents(null,now);
const marathon=search(all,'winter marathon')[0];
assert.equal(marathon.start,d('2027-01-05T00:00:00Z'));
assert.equal(marathon.end,d('2027-01-11T10:00:00Z'));
assert.equal(marathon.timeZone,'Australia/Brisbane');
assert.equal(marathon.weekendFeature,false,'A week-long event must not displace a dedicated weekend event');
assert.match(marathon.note,/Shiny Clobbopus.*Rank 10.*Rank 20/);
assert.match(marathon.note,/Timed Research by 8:00 pm AEST on 11 January; earned GO Pass rewards expire at 8:00 pm AEST on 13 January/);
assert.equal(search(safe.verifiedPlayEvents(null,marathon.end),'winter marathon').length,0);
const slugs=[
 ['treecko','january-communitydayclassic2027',tree.start],
 ['charcadet','january-communityday2027',char.start],
 ['marathon','winter-marathon-warming-up-2027',marathon.start]
];
for(const [kind,slug,date] of slugs){
 assert.equal(safe.verifiedPlayFeedKind({url:'https://leekduck.com/events/'+slug+'/',title:'January Event TBA',start:date}),kind);
 assert.equal(safe.verifiedPlayFeedKind({url:'https://leekduck.com/events/'+slug+'/',start:date+8*86400000}),'');
 assert.equal(safe.verifiedPlayFeedKind({url:'https://other.example.invalid/events/'+slug+'/',start:date}),'');
}
console.log('PASS: Winter Marathon headline, Brisbane window, separate deadlines and authoritative feed matching');
}

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const ctx=vm.createContext({URL,newsEventNorm:norm});
 vm.runInContext(source.slice(source.indexOf('function eventSafeDetail('),source.indexOf('// Featured raids share')),ctx);
 vm.runInContext(source.slice(source.indexOf('const chinglingEventId='),source.indexOf(' function openVerifiedHatchPlan(')),ctx);
 const now=Date.parse('2026-12-17T07:12:00+10:00');
 const find=(feed,t)=>ctx.verifiedPlayEvents(feed,t).filter(e=>e.id==='duolingo-2026');
 const result=find(null,now);
 assert.equal(result.length,1);
 const [event]=result;
 assert.match(event.note,/21 Dec.*29 Dec.*31 Dec/);
 assert.equal(event.end,Date.parse('2026-12-31T23:59:00+10:00'));
 assert.equal(event.url,'https://www.pokemongo.com/news/duolingo-2026');
 assert.equal(event.newsOnly,true);
 assert.equal(event.weekendFeature,false);
 assert.equal(find(null,event.end).length,0);
 assert.equal(find(null,event.start-1).length,0);
 const community={title:'Pokémon GO and Duolingo Timed Research',start:Date.parse('2026-11-17T10:00:00+10:00'),url:'https://leekduck.com/events/duolingo-timed-research-2026/'};
 assert.equal(ctx.verifiedPlayFeedKind(community),'duolingo');
 assert.equal(ctx.verifiedPlayFeedKind({...community,start:0}),'');
 assert.equal(find({events:[community]},now).length,1);
 assert.match(source,/!e.newsOnly&&isDashboardEvent\(e\)/);
 console.log('PASS: Duolingo official deadlines, feed fallback, exact matching, expiry and News-only placement');
}

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const norm=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const ctx=vm.createContext({URL,newsEventNorm:norm});
 vm.runInContext(source.slice(source.indexOf('function eventSafeDetail('),source.indexOf('// Featured raids share')),ctx);
 vm.runInContext(source.slice(source.indexOf('const chinglingEventId='),source.indexOf(' function openVerifiedHatchPlan(')),ctx);
 const t=s=>Date.parse(s),now=t('2026-12-18T10:00:00+10:00');
 const rows=[
  {title:'Super Mega Raid Day',start:t('2027-01-09T00:00:00+10:00')},
  {title:'Froslass Super Mega Raid Day',start:t('2027-01-09T14:00:00+10:00')},
  {title:'Details TBA',url:'https://leekduck.com/events/froslass-super-mega-raid-day-2027/',start:t('2027-01-09T14:00:00+10:00')},
  {title:'Super Mega Raid Day',start:t('2027-01-30T00:00:00+10:00')},
  {title:'Global Challenge',start:t('2027-01-09T11:00:00+10:00')}
 ];
 assert.deepEqual(rows.map(ctx.verifiedPlayFeedKind),['froslass','froslass','froslass','','']);
 const find=at=>ctx.verifiedPlayEvents({events:rows},at).filter(e=>e.id==='froslass-super-mega-raid-day-2027');
 assert.equal(find(now).length,1);
 const [raid]=find(now);
 assert.equal(raid.start,t('2027-01-09T04:00:00Z')); assert.equal(raid.end,t('2027-01-09T07:00:00Z'));
 assert.equal(raid.url,'https://pokemongo.com/news/froslass-super-mega-raid-day-2027');
 assert.match(raid.note,/5:00 pm AEST.*Remote Raid limit: 20.*separate/);
 assert.equal(find(raid.end).length,0);
}
console.log('PASS: Froslass event appears once, bonus windows are separate, and January 30 stays independent');
