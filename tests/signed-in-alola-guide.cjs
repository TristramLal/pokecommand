const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const ctx=vm.createContext({URL,newsEventNorm:s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),eventSafeDetail:s=>s});
vm.runInContext(source.slice(source.indexOf('const chinglingEventId='),source.indexOf(' function openVerifiedHatchPlan(')),ctx);
const read=(date,feed=null)=>ctx.verifiedPlayEvents(feed,Date.parse(date)).filter(e=>e.id.startsWith('alola-global'));
const days=read('2027-02-15T10:00:00+10:00');
assert.equal(days.length,2,'Preview both days before Special Research begins');
for(const [i,event] of days.entries()){
 const day=27+i, boss=i?'Solgaleo':'Lunala',other=i?'Lunala':'Solgaleo';
 assert.equal(event.start,Date.parse('2027-02-'+day+'T10:00:00+10:00'));
 assert.equal(event.end,Date.parse('2027-02-'+day+'T18:00:00+10:00'));
 assert.ok(event.pokemon.includes(boss));
 assert.ok(!event.pokemon.includes(other));
 assert.ok(event.pokemon.includes('Type: Null'));
 assert.match(event.infographicBonuses[0],new RegExp('5★ raids: Type: Null.*'+boss));
 assert.match(event.note,/Free Type: Null Special Research opens Monday 22 Feb at 10:00 am AEST/);
 assert.match(event.note,/20 buddy hearts with 50 Candy/);
 assert.match(event.infographicBonuses[5],/Paid ticket only.*Shiny Poipole.*nine daily Raid Passes/);
 assert.match(event.infographicBonuses[4],/Everyone.*six Special Trades.*half trade Stardust/);
}
assert.equal(read('2027-02-27T18:01:00+10:00').length,1);
assert.equal(read('2027-02-28T18:00:00+10:00').length,0);
assert.equal(read('2026-12-23T21:12:00+10:00').length,0);
console.log('GO Tour Alola: verified distinct global daily targets, pre-event research, ticket distinction and unchanged play windows.');
