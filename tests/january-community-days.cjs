const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const beta=fs.readFileSync(path.join(__dirname,'../beta/index.html'),'utf8');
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
assert.match(beta,/eventFeed\.events\.filter\(e=>!verifiedPlayFeedKind\(e\)\)/);
assert.match(beta,/!verifiedPlayFeedKind\(e\)&&isWeekendPlayEvent\(e\)/);
assert.equal(search(ctx.verifiedPlayEvents(null,d('2026-10-01T00:00:00+10:00')),'charcadet').length,0);
console.log('PASS: confirmed January event hours, move deadlines, fallback timing and feed de-dup classification');
