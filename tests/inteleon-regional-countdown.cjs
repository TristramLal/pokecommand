const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8'),RaidSchedule=require('../raid-schedule.js');
test('verified regional Inteleon gets an offline local countdown without fabricating eligibility elsewhere',()=>{
 const oldTZ=process.env.TZ;
 try{
  for(const [tz,eligible,start] of [['Australia/Brisbane',true,'2027-01-17T04:00:00.000Z'],['Australia/Sydney',true,'2027-01-17T03:00:00.000Z'],['Asia/Singapore',true,'2027-01-17T06:00:00.000Z'],['Pacific/Auckland',true,'2027-01-17T01:00:00.000Z'],['Pacific/Kiritimati',true,'2027-01-17T00:00:00.000Z'],['Europe/London',false,null],['Asia/Bangkok',false,null]]){
   process.env.TZ=tz;
   let now=+new Date(2027,0,17,14,30);
   const timer={hidden:true,textContent:''},banner={hidden:true,dataset:{},querySelector:s=>s==='.weekend-live-timer'?timer:null};
   const strip={hidden:true,dataset:{},querySelector:()=>({textContent:''})};
   const ctx=vm.createContext({URL,RaidSchedule,Date:class extends Date{static now(){return now}},eventFeed:null,eventFeedError:'Offline',tab:'Today',esc:String,document:{body:{dataset:{}},getElementById:id=>id==='weekendHighlight'?banner:id==='foregroundEventStrip'?strip:null,activeElement:null}});
   vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
   const e=ctx.regionalInteleonEvent(now);
   if(!eligible){assert.equal(e,null,tz);assert.equal(ctx.foregroundEventStatus(now,null),null,tz);continue;}
   assert.equal(new Date(e.start).toISOString(),start,tz);
   assert.equal(ctx.eventSessionEligible(e,ctx.eventDisplayType(e),true),true,tz);
   assert.equal(ctx.eventSessionEligible(e,ctx.eventDisplayType(e),false),false,tz);
   for(const flags of [{start:e.start+60000},{url:'https://leekduck.com/events/other/'},{title:'Other event'},{category:'Max Battle Day'},{localPlayWindow:false},{communityTiming:true},{dateOnly:true}]){
    const invalid={...e,...flags};assert.equal(ctx.eventSessionEligible(invalid,ctx.eventDisplayType(invalid),true),false,tz+' '+JSON.stringify(flags));
   }
   const card=ctx.renderEventTile(e,true);
   assert.match(card,/data-event-countdown-start=/,tz);
   assert.equal(ctx.foregroundEventStatus(now,null,'Offline').id,e.id,tz);
   assert.equal(ctx.eventSessionCountdown(e.start,e.end,now),'Live · 2h 30m left',tz);
   ctx.tab='Raids';ctx.showWeekendHighlight(now);assert.match(banner.innerHTML,/Gigantamax Inteleon/,tz);
   assert.equal(timer.textContent,'Live · 2h 30m left',tz);assert.equal(timer.hidden,false,tz);assert.equal(strip.hidden,true,tz);
   now=e.end;ctx.showWeekendHighlight(now);assert.equal(ctx.foregroundEventStatus(now,null),null,tz);assert.ok(timer.hidden||banner.hidden,tz);
  }
 }finally{if(oldTZ===undefined)delete process.env.TZ;else process.env.TZ=oldTZ}
});
