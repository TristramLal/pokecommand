const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const scope=vm.createContext({renderRaidSchedule:()=>{},raidScheduleDate:{format:()=>'21 Dec, 3:40 pm'}});
const a=src.indexOf("let raidScheduleQuery="),b=src.indexOf("function renderRaidSchedule(){",a);
assert.ok(a>=0&&b>a);
vm.runInContext(src.slice(a,b),scope);
test('raid schedule boss search is case, punctuation and accent tolerant',()=>{
 const match=scope.raidScheduleBossMatches;
 assert.equal(match('Galarian Mr. Mime','  MR mime  '),true);
 assert.equal(match('Flabébé','flabebe'),true);
 assert.equal(match('Crowned Sword Zacian','zacian sword'),true);
 assert.equal(match('Crowned Shield Zamazenta','zamazenta sword'),false);
 assert.equal(match('Lugia',''),true);
 assert.match(src,/Find a scheduled boss<input type="search" maxlength="80"/);
 assert.match(src,/\.map\(matchedLineup\)/);
});

test('raid search feedback counts distinct visible boss labels and stays quiet without a query',()=>{
 const summary=scope.raidScheduleMatchSummary;
 assert.equal(summary(false,['Lugia']),'');
 assert.equal(summary(true,[]),'0 matching bosses');
 assert.equal(summary(true,['Lugia','LUGIA','Lugia ']),'1 matching boss');
 assert.equal(summary(true,['Zacian','Crowned Sword Zacian']),'2 matching bosses');
 assert.match(src,/id="raidClearBossSearch"[^>]+onclick="clearRaidScheduleQuery\(\)"/);
 assert.match(src,/id="raidBossSearchStatus" role="status"/);
});

test('ending-soon raid labels use half-open timed windows and skip approximate rotations',()=>{
 const closing=scope.raidWindowClosing, end=5*3600000, start=end-2*3600000;
 const raid={start,end,kind:'Max'};
 assert.equal(closing(raid,end-3600001),false);
 assert.equal(closing(raid,end-3600000),true);
 assert.equal(closing(raid,end-1),true);
 assert.equal(closing(raid,end),false);
 assert.equal(closing({...raid,start:end-5},end-30),false);
 assert.equal(closing({...raid,kind:'Shadow'},end-1),false);
 assert.equal(closing({...raid,group:true},end-1),false);
 assert.equal(closing({...raid,end:undefined},end-1),false);
 assert.equal(closing(raid,NaN),false);
 assert.match(src,/rows.map\(r=>\[r.start<=now,closing\(r\)\]\),lineups.map\(r=>\[r.start<=now,closing\(r\)\]\)/);
});

test('running-only filter includes just precise windows and leaves planner data alone',()=>{
 const now=Date.parse('2026-12-21T01:00:00Z'), running=scope.raidWindowRunning;
 const sample={kind:'Standard',start:now,end:now+1};
 assert.equal(running(sample,now),true);
 assert.equal(running(sample,now-1),false);
 assert.equal(running(sample,now+1),false);
 assert.equal(running({...sample,kind:'Shadow'},now),false);
 assert.equal(running({...sample,group:true},now),false);
 assert.equal(running({...sample,end:null},now),false);
 assert.equal(running(sample,Infinity),false);
 assert.ok(src.includes('rotations=raidRunningOnly?[]:RaidSchedule.rotations'));
 assert.ok(src.includes('filter(r=>filterShiny(r)&&filterTime(r)&&filterTier(r)).map(matchedLineup)'));
 assert.ok(src.includes("root.querySelector('#raidRunningOnly')?.focus({preventScroll:true})"));
});

test('raid feed status distinguishes saved listings, official-only and unavailable results',()=>{
 const status=scope.raidScheduleStatus,now=Date.parse('2026-12-21T05:42:00Z'),day=86400000;
 const saved={checked:now-1000,rows:[]};
 assert.match(status({busy:true,error:true,snapshot:saved,now,hasAnnouncements:true}),/^Checking/);
 assert.match(status({error:true,snapshot:saved,now,hasAnnouncements:true,hasSavedListings:true}),/recent saved community/);
 assert.match(status({error:true,snapshot:saved,now,hasAnnouncements:true,hasSavedListings:false}),/official announcements only/);
 assert.match(status({error:true,snapshot:{checked:now-day,rows:[]},now,hasAnnouncements:true}),/official announcements only/);
 assert.match(status({error:true,snapshot:{checked:now+60001,rows:[]},now}),/Manual planning/);
 assert.match(status({error:true,snapshot:{checked:now,rows:null},now,hasAnnouncements:true}),/official announcements only/);
 assert.match(status({snapshot:saved,now}),/updated 21 Dec, 3:40 pm AEST/);
 assert.match(status({now,hasAnnouncements:true}),/official announcements while/);
 assert.match(src,/No matches in the available listings[.] The community feed could not be refreshed[.]/);
});

test('raid tier filtering uses only listed tiers, not category or names',()=>{
 const matches=scope.raidScheduleTierMatches;
 assert.equal(matches({tier:'5'},'5'),true);
 assert.equal(matches({tier:5},'5'),true);
 assert.equal(matches({name:'5★ boss',tier:''},'5'),false);
 assert.equal(matches({kind:'Mega'},'4'),false);
 assert.equal(matches({tier:'5'},'3'),false);
 assert.equal(matches({tier:'5'},'5★'),false);
 assert.equal(matches({tier:'7'},'7'),false);
 assert.equal(matches({kind:'Max'},''),true);
 assert.match(src,/id="raidScheduleTier" aria-describedby="raidScheduleTierHint"/);
 assert.ok(src.includes('.filter(filterTier).map(matchedRotation)'));
});

test('running raid windows come out in end order without changing source rows',()=>{
 const raid=(name,start,end,kind='Standard')=>({name,start,end,kind});
 const rows=[raid('Long',0,20),raid('Ends now',1,10),raid('Zeta',7,14),raid('Alpha',7,14),raid('First',6,13),raid('Later',11,12),raid('Shadow',0,11,'Shadow')];
 const result=scope.raidWindowsEndingFirst(rows,10);
 assert.deepEqual(Array.from(result,r=>r.name),['First','Alpha','Zeta','Long']);
 assert.deepEqual(rows.map(r=>r.name),['Long','Ends now','Zeta','Alpha','First','Later','Shadow']);
 assert.match(src,/Soonest to end first[.]/);
});
test('reset schedule filters clears all four filters but preserves search text',()=>{
 const reset=vm.createContext({renderRaidSchedule:()=>{},document:{getElementById:()=>null},
  raidScheduleFilter:'Mega',raidShinyOnly:true,raidRunningOnly:true,raidScheduleTier:'5',raidScheduleQuery:'Lugia'});
 vm.runInContext(src.slice(src.indexOf('function activeRaidScheduleFilters(){'),src.indexOf('function raidWindowClosing(')),reset);
 assert.equal(reset.activeRaidScheduleFilters(),true);
 reset.resetRaidScheduleFilters();
 assert.equal(reset.activeRaidScheduleFilters(),false);
 assert.equal(reset.raidScheduleQuery,'Lugia');
 assert.match(src,/id="raidResetFilters">Reset schedule filters/);
});

test('reconnect retries a failed open schedule without disturbing the planner',()=>{
 const calls=[], page={hidden:false};
 const ctx=vm.createContext({document:{...page,getElementById:id=>id==='raidSchedule'?{}:null},
  tab:'Raids',raidView:'schedule',raidScheduleError:true,renderRaidSchedule:()=>calls.push('render'),
  refreshRaidSchedule:force=>calls.push(force)});
 const a=src.indexOf('function resumeRaidSchedule(){');
 const b=src.indexOf("window.addEventListener('online',resumeRaidSchedule)",a);
 assert.ok(a>=0&&b>a);
 vm.runInContext(src.slice(a,b),ctx);
 ctx.resumeRaidSchedule();
 assert.deepEqual(calls,['render',true]);
 ctx.raidView='build';ctx.resumeRaidSchedule();
 ctx.raidView='schedule';ctx.document.hidden=true;ctx.resumeRaidSchedule();
 ctx.document.hidden=false;ctx.tab='Hunts';ctx.resumeRaidSchedule();
 assert.deepEqual(calls,['render',true]);
 ctx.tab='Raids';ctx.raidScheduleError=false;ctx.resumeRaidSchedule();
 assert.deepEqual(calls,['render',true,'render',false]);
});
