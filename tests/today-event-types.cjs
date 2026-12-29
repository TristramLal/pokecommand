const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({URL,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),Date});
vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
const examples=[
 ['Raid Hour','Tornadus (Therian Forme), Thundurus (Therian Forme), and Landorus (Therian Forme) Raid Hour','raid','Raid Hour','Tornadus, Thundurus & Landorus (Therian)'],
 ['Pokémon Spotlight Hour','Mankey Spotlight Hour','spotlight','Spotlight Hour','Mankey'],
 ['Community Day','January 2027 Community Day: Charcadet','community','Community Day','Charcadet'],
 ['Community Day Classic','Community Day Classic: Treecko','community','Community Day Classic','Treecko'],
 ['Max Battle Day','Gigantamax Toxtricity Max Battle Day','max','Max Battle Day','Gigantamax Toxtricity'],
 ['Hatch Day','Chingling Hatch Day','hatch','Hatch Day','Chingling'],
 ['Super Mega Raid Day','Froslass Super Mega Raid Day','raid','Super Mega Raid Day','Froslass'],
 ['Event','New Year’s 2027','event','Event','New Year’s 2027'],
 ['Timed Research','Holiday Gift Timed Research','research','Timed Research','Holiday Gift']
];
test('Today identifies event categories and removes repetitive type text without losing Pokémon or form information',()=>{
 for(const [category,title,kind,label,short] of examples){
  const event={category,title};
  const result=ctx.eventDisplayType(event);
  assert.equal(result.kind,kind,title);assert.equal(result.label,label,title);
  assert.equal(ctx.compactEventTitle(event,result),short,title);
 }
 assert.equal(ctx.eventDisplayType({category:'GO Pass',title:'Raid Hour bonus',claimOnly:true}).label,'Reward claim');
 assert.equal(ctx.eventDisplayType({category:'Event',title:'A bonus event'}).kind,'event');
 assert.equal(ctx.eventDisplayType({category:'Timed Research',title:'Raid Hour Timed Research'}).kind,'research');
});
test('compact Today card has visible type, short title and time, with original details behind one closed disclosure',()=>{
 const [category,title,kind,label,short]=examples[0];
 const e={category,title,start:Date.parse('2026-12-30T18:00+10:00'),end:Date.parse('2026-12-30T19:00+10:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST',url:'https://leekduck.com/events/raidhour20261230/'};
 ctx.tab='Today';const compact=ctx.renderEventTile(e,true);ctx.tab='News';const news=ctx.renderEventTile(e,false,true);
 assert.match(compact,/data-event-type="raid" data-event-compact="true"/);
 assert.match(compact,/<p class="event-meta event-type-badge">Raid Hour<\/p>/);
 assert.match(compact,/<h3 class="event-title" aria-label="[^"]+">Tornadus, Thundurus &amp; Landorus \(Therian\)<\/h3>/);
 assert.match(compact,/event-when.*6:00.*7:00.*AEST.*<details class="event-compact-actions" data-event-disclosure="[^"]+"><summary>Details &amp; actions<\/summary>/);
 assert.match(compact,/Download infographic: Tornadus \(Therian Forme\).*Add to calendar: Tornadus \(Therian Forme\).*href="https:\/\/leekduck.com\/events\/raidhour20261230\//);
 assert.doesNotMatch(news,/data-event-compact|event-compact-actions/);
 assert.match(news,/<h3 class="event-title">Tornadus \(Therian Forme\)/);
 assert.equal(e.title,title);
});
