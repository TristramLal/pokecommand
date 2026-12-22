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
