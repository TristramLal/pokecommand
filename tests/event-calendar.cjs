const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const context=vm.createContext({URL,TextEncoder});
vm.runInContext(source.slice(source.indexOf(' function eventCalendarStamp('),source.indexOf(' function eventPlanHunt(')),context);
const d=Date.parse, now=d('2026-12-22T05:00:00Z');
const event={id:'charcadet-community-day-2027',title:'Charcadet Community Day',timeZone:'Australia/Brisbane',
 start:d('2027-01-16T14:00:00+10:00'),end:d('2027-01-16T17:00:00+10:00'),
 url:'https://www.pokemongo.com/news/communityday-january-2027-charcadet?unneeded=123#x',note:'Ends at 5 pm.'};
test('exports the same Brisbane event as UTC instants in ICS and a prefilled Google Calendar link',()=>{
 const e=context.eventCalendarRecord(event,now);
 const ics=context.eventCalendarIcs(e,now),calendar=new URL(context.eventCalendarGoogle(e));
 assert.match(ics,/DTSTART:20270116T040000Z\r\nDTEND:20270116T070000Z/);
 assert.match(ics,/UID:charcadet-community-day-2027-brisbane@tristramlal\.github\.io/);
 assert.equal(calendar.origin,'https://calendar.google.com');
 assert.equal(calendar.searchParams.get('dates'),'20270116T040000Z/20270116T070000Z');
 assert.equal(calendar.searchParams.get('text'),event.title);
 assert.equal(calendar.searchParams.get('stz'),'Australia/Brisbane');
 assert.doesNotMatch(calendar.href,/unneeded|%23x/);
});
test('does not export estimated, expired, date-only or reward-only cards or untrusted links',()=>{
 for(const x of [{approximate:true},{dateOnly:true},{allDay:true},{claimOnly:true},
  {url:'https://pokemongo.com.example.invalid/news/foo'}, {url:'https://tag@pokemongo.com/news/foo'},
  {url:'https://pokemongo.com/profile/foo'}, {timeZone:'Not/Brisbane'}, {end:now},{end:event.start}]){
  assert.equal(context.eventCalendarRecord({...event,...x},now),null,JSON.stringify(x));
 }
 const community={...event,id:undefined,url:'https://leekduck.com/events/example/'};
 assert.match(context.eventCalendarRecord(community,now).description,/Community event listing/);
 assert.equal(context.eventCalendarRecord({...community,start:d('2027-01-16T00:00:00+10:00'),end:d('2027-01-17T00:00:00+10:00')},now),null);
});
test('escapes feed text and folds calendar lines without splitting Unicode code points',()=>{
 const input={...event,title:'ポケモン'.repeat(25)+'\nBEGIN:VEVENT;A,B',note:'A\\B\nDTSTART:0000'};
 const ics=context.eventCalendarIcs(context.eventCalendarRecord(input,now),now);
 assert.equal((ics.match(/(?:^|\r\n)BEGIN:VEVENT\r\n/g)||[]).length,1);
 assert.ok(ics.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75));
 assert.ok(ics.replace(/\r\n /g,'').includes('\\nBEGIN:VEVENT\\;A\\,B'));
 assert.ok(ics.replace(/\r\n /g,'').includes('A\\\\B\\nDTSTART:0000'));
});

test('calendar downloads use distinct event names and the Brisbane start date',()=>{
 const e=context.eventCalendarRecord({...event,title:'Pokémon: Raid / Day',start:d('2027-01-16T00:30:00+10:00')},now);
 assert.equal(context.eventCalendarFileName(e),'pokecommand-pokemon-raid-day-2027-01-16.ics');
 assert.equal(context.eventCalendarFileName(context.eventCalendarRecord(event,now)),'pokecommand-charcadet-community-day-2027-01-16.ics');
});

test('exports the two official global Tour days separately, never an in-person listing',()=>{
 const out=[];
 for(const day of [27,28]){
  const rec=context.eventCalendarRecord({id:'alola-global-2027-day-'+(day-26),title:'Pokémon GO Tour: Alola – Global',
   start:d('2027-02-'+day+'T10:00:00+10:00'),end:d('2027-02-'+day+'T18:00:00+10:00'),
   timeZone:'Australia/Brisbane',url:'https://pokemongo.com/en/gotour/global'},now);
  assert.ok(rec);
  out.push(rec.uid);
  assert.equal(new URL(context.eventCalendarGoogle(rec)).searchParams.get('dates'),'202702'+day+'T000000Z/202702'+day+'T080000Z');
 }
 assert.notEqual(...out);
 for(const url of ['https://pokemongo.com/en/gotour/los-angeles','https://leekduck.com/en/gotour/global','https://pokemongo.com/en/gotour/global/other']){
  assert.equal(context.eventCalendarRecord({...event,id:'alola-global-2027-day-1',url},now),null,url);
 }
 assert.equal(context.eventCalendarRecord({...event,url:'https://pokemongo.com/en/gotour/global'},now),null);
});

test('keeps Charcadet bonus lure hours separate from the main calendar window',()=>{
 const events=vm.createContext({URL,newsEventNorm:s=>String(s??'').toLowerCase()});
 vm.runInContext(source.slice(source.indexOf('const chinglingEventId='),source.indexOf(' function openVerifiedHatchPlan(')),events);
 const char=events.verifiedPlayEvents(null,d('2027-01-10T06:00:00+10:00')).find(e=>e.id===event.id);
 assert.equal(char.start,event.start);
 assert.equal(char.end,event.end);
 assert.match(char.note,/After 5:00 pm, regular Lures.*9:00 pm AEST.*boosted Shiny odds.*Special Background/);
 const calendar=new URL(context.eventCalendarGoogle(context.eventCalendarRecord(char,now)));
 assert.equal(calendar.searchParams.get('dates'),'20270116T040000Z/20270116T070000Z');
 assert.match(calendar.searchParams.get('details'),/regular Lures.*9:00 pm AEST/);
});
