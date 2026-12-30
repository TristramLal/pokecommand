const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const schedule=require('../raid-schedule.js');
const now=Date.parse('2026-12-07T02:20:00Z');
const day=86400000;
const event=(title,boss,overrides={})=>({
 title,category:'Raid Battles',article_url:'https://leekduck.com/events/synthetic-test/',
 start_time:'2026-12-07T06:00:00',end_time:'2026-12-07T22:00:00',is_local_time:true,
 details:{raids:[{name:boss}]},...overrides
});
const reg=event('Regidrago in 5-star Raid Battles','Regidrago');
const shadow=event('Shadow Dialga in Shadow Raids','Dialga');
const mega=event('Mega Slowbro in Mega Raids','Mega Slowbro',{start_time:'2026-12-08T06:00:00',end_time:'2026-12-09T22:00:00'});
const max=event('Dynamax Deino during Max Monday','',{category:'Max Mondays',details:{}});
const raw={'Raid Battles':[reg,reg,shadow,mega,
 event('Expired in 3-star Raid Battles','Expired',{start_time:'2026-12-06T06:00:00',end_time:'2026-12-06T22:00:00'}),
 event('Unsafe in 3-star Raid Battles','Unsafe',{article_url:'https://leekduck.com.evil.invalid/events/x'}),
 event('Unmatched in 5-star Raid Battles','Other'),
 event('Regional in 5-star Raid Battles in Japan','Regional'),
 event('Broken date in 3-star Raid Battles','Broken date',{start_time:'2026-11-31T06:00:00'})
 ],'Max Mondays':[max], 'Raid Hour':[event('Unannounced Raid Hour',null)]};
const rows=schedule.normalize(raw);
const snapshot={checked:now,rows};
assert.deepEqual(schedule.visible(snapshot,now).map(r=>r.name),['Dynamax Deino','Regidrago','Shadow Dialga','Mega Slowbro']);
assert.deepEqual(schedule.visible(snapshot,now,'Shadow').map(r=>r.name),['Shadow Dialga']);
assert.equal(schedule.visible(snapshot,now,'Max')[0].name,'Dynamax Deino');
assert.equal(schedule.visible(snapshot,now,'Standard')[0].tier,'5');
assert.equal(schedule.visible(snapshot,now+day).length,0);
assert.equal(schedule.visible(snapshot,Date.parse('2026-12-07T12:00:00Z'),'Standard').length,0);
assert.equal(schedule.time('2026-12-07T06:00:00',true),Date.UTC(2026,11,6,20));
assert.equal(schedule.time('2026-12-07T06:00:00',false),NaN);
assert.equal(schedule.time('2026-12-07T06:00:00Z',false),Date.UTC(2026,11,7,6));
assert.equal(schedule.time('2026-11-31T06:00:00',true),NaN);
assert.throws(()=>schedule.normalize({junk:[]}));
assert.deepEqual(schedule.normalize({'Raid Battles':[]}),[]);
assert.deepEqual(schedule.weak('Regidrago'),['Ice','Dragon','Fairy']);
assert.deepEqual(schedule.weak('Regidrago (different form)'),[]);
assert.deepEqual(schedule.weak('constructor'),[]);
const root=path.join(__dirname,'..');
for(const file of ['index.html','beta/index.html']){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const src=html.match(/src="([^"]+raid-schedule\.js\?v=[^"]+)"/)?.[1];
 assert.ok(src);
 assert.equal(path.resolve(root,path.dirname(file),src.split('?')[0]),path.join(root,'raid-schedule.js'));
 if(file==='index.html')assert.ok(fs.readFileSync(path.join(root,'sw.js'),'utf8').includes("'"+src+"'"));
}
console.log('Raid schedule filtering, timezone, source validation, freshness, fallback and cache integration passed');

const weak=schedule.weak('Ho-Oh'),doubleWeak=schedule.doubleWeak('Ho-Oh');
assert.deepEqual(doubleWeak,['Rock']);
assert.deepEqual(schedule.doubleWeak('Ho-Oh (other form)'),[]);
const rank=(fast,charged,ownTypes=[],cp=0,doubleWeaknesses=doubleWeak)=>schedule.counterProfile({fast,charged,ownTypes,weaknesses:weak,doubleWeaknesses,cp});
const rock=rank('Fighting','Rock',[' rock '],1800);
const water=rank('Water','Water',['Water'],4000);
const withoutStab=rank('Fighting','Rock',['Fighting'],5000);
const unknown=rank(null,'???',[],9999);
const noMatch=rank('Fighting','Grass',['Grass'],6000);
const partial=rank(null,'Water',['Water'],3000);
assert.equal(rock.strongest,2);
assert.equal(rock.stab,1);
assert.equal(rock.moves[0].stab,false);
assert.equal(rock.group,'Counters');
assert.equal(unknown.group,'Needs move info');
assert.equal(noMatch.group,'No type match');
assert.equal(partial.group,'Counters');
assert.equal(partial.known,1);
assert.equal(rank('Fighting','Rock',[],1800,[]).strongest,1,'Manual plan never infers a double weakness');
assert.equal(rank('Fighting','Rock',[],Infinity).cp,0);
assert.deepEqual([water,withoutStab,rock].sort(schedule.compareCounters),[rock,withoutStab,water]);
assert.ok(schedule.compareCounters(rank('Fighting','Rock',['Rock'],2100),rock)<0,'CP resolves otherwise equal candidates');
console.log('Counter order distinguishes double weaknesses, matching same-type bonuses and unknown moves');

const makeProfile=(p,fast='Fighting',weaknesses=['Steel','Fighting'])=>schedule.maxProfile(p,fast,weaknesses);
const hit=makeProfile({name:'Hitmontop',flags:'Dynamax, Favourite',maxAttack:'1',maxGuard:2,cp:1216});
assert.equal(hit.mode,'Dynamax');
assert.equal(hit.type,'Fighting');
assert.equal(hit.match,true);
assert.equal(hit.guard,2);
const gmax=makeProfile({name:'Lapras',flags:'Dynamax, Shiny Gigantamax',maxAttack:3,maxSpirit:2,cp:2500});
assert.equal(gmax.mode,'Gigantamax');
assert.equal(gmax.type,'Ice','Lapras uses the verified G-Max Resonance, not its recorded Fast Attack');
assert.equal(gmax.match,false);
assert.equal(gmax.spirit,2);
const zac=makeProfile({name:'Zacian (Crowned Sword)',maxAttack:2});
const zam=makeProfile({name:'Zamazenta',form:'Crowned Shield',maxGuard:3});
assert.equal(zac.attackName,'Behemoth Blade');
assert.equal(zam.attackName,'Behemoth Bash');
assert.equal(zac.type,'Steel');
assert.equal(zam.type,'Steel');
assert.equal(zam.guard,3);
assert.equal(makeProfile({name:'Zacian',form:'Hero of Many Battles',charged:'Behemoth Blade'}),null);
assert.equal(makeProfile({name:'Zacian',form:'Crowned Shield'}),null);
assert.equal(makeProfile({name:'Zacian (Crowned Sword)',form:'Hero of Many Battles'}),null);
assert.equal(makeProfile({name:'Eternatus',maxAttack:3}).type,'Dragon');
assert.equal(makeProfile({name:'Eternatus',form:'Eternamax'}),null);
assert.equal(makeProfile({name:'Rattata',flags:'No Dynamax',maxAttack:3}),null);
assert.equal(makeProfile({name:'Hitmontop',flags:'Dynamax',maxSpirit:-1},'unknown').spirit,null);
const maxEntries=[hit,gmax,zac,zam].map(max=>({max}));
assert.deepEqual(schedule.maxRoleRows(maxEntries,'attack',true).map(x=>x.max),[zac,hit,zam]);
assert.deepEqual(schedule.maxRoleRows(maxEntries,'guard',true).map(x=>x.max),[zam,hit]);
assert.deepEqual(schedule.maxRoleRows(maxEntries,'spirit',true).map(x=>x.max),[gmax]);
assert.equal(schedule.maxRoleRows(maxEntries,'all',true).length,4);
assert.deepEqual(maxEntries.map(x=>x.max),[hit,gmax,zac,zam],'Planning does not reorder or mutate the underlying list');
console.log('Max roles distinguish Dynamax, Gigantamax and eligible special forms without assuming missing attack types');

const upcoming=Date.parse('2026-12-07T02:20:00Z');
const official=schedule.rotations(upcoming,'Standard');
assert.equal(official.length,1);
assert.equal(official[0].names.length,8);
assert.equal(official[0].tier,'5');
assert.match(official[0].url,/pokemongo\.com\/news\//);
assert.equal(official[0].start,Date.parse('2026-12-08T14:00:00Z'));
assert.equal(official[0].end,Date.parse('2026-12-15T14:00:00Z'));
assert.deepEqual(schedule.rotations(upcoming,'Max'),[]);
assert.deepEqual(schedule.rotations(upcoming,'Shadow'),[]);
assert.equal(schedule.rotations(Date.parse('2026-12-15T13:59:59Z'),'').length,1);
assert.equal(schedule.rotations(Date.parse('2026-12-15T14:00:00Z'),'').length,0);
assert.equal(schedule.rotations(Date.parse('2026-11-20T00:00:00Z'),'').length,0);
assert.equal(schedule.visible(null,upcoming,'Standard').length,0,'Date-only rotations cannot enter the timed-window list');
official[0].names.pop();
assert.equal(schedule.rotations(upcoming,'')[0].names.length,8,'Reading the schedule cannot edit the official fixture');
assert.deepEqual(schedule.doubleWeak('Heatran'),['Ground']);
assert.deepEqual(schedule.doubleWeak('Virizion'),['Flying']);
for(const boss of schedule.rotations(upcoming,'')[0].names)assert.ok(schedule.weak(boss).length);
console.log('Official date-only raid rotation stays separate from timed bosses, respects filters, and expires at Brisbane midnight');

const eventLineup=schedule.eventLineups(upcoming,'Standard')[0];
assert.deepEqual(eventLineup.names,['Raichu','Garchomp','Rillaboom']);
assert.equal(eventLineup.tier,'3');
assert.equal(eventLineup.start,Date.parse('2026-12-08T00:00:00Z'));
assert.equal(eventLineup.end,Date.parse('2026-12-14T10:00:00Z'));
assert.deepEqual(schedule.eventLineups(upcoming,'Mega'),[]);
assert.equal(schedule.eventLineups(eventLineup.end,'').some(r=>r.id===eventLineup.id),false);
assert.equal(schedule.rotations(eventLineup.end,'Standard').length,1,'The five-star rotation outlasts the timed event');
assert.deepEqual(schedule.catchCP('Raichu'),{normal:1247,boosted:1558,weather:['Rainy']});
assert.deepEqual(schedule.catchCP('Garchomp'),{normal:2264,boosted:2830,weather:['Sunny/Clear','Windy']});
assert.deepEqual(schedule.catchCP('Rillaboom'),{normal:1899,boosted:2374,weather:['Sunny/Clear']});
assert.equal(schedule.catchCP('Alolan Raichu'),null);
assert.equal(schedule.catchCP('Mega Garchomp'),null);
assert.deepEqual(schedule.doubleWeak('Garchomp'),['Ice']);
console.log('Official timed three-star lineup and exact-form perfect-IV catch CP passed');

for(const [pokemon,attack,type,offType] of [
 [{name:'Gengar',flags:'Gigantamax, Favourite'},'G-Max Terror','Ghost','Dark'],
 [{name:'Gigantamax Charizard'},'G-Max Wildfire','Fire','Flying'],
 [{name:'Inteleon',form:'Gigantamax'},'G-Max Hydrosnipe','Water','Normal']
]){
 const signature=makeProfile({...pokemon,maxAttack:3},offType,[type]);
 assert.equal(signature.attackName,attack);
 assert.equal(signature.type,type);
 assert.equal(signature.match,true);
 assert.equal(signature.attack,3);
 assert.match(signature.reference,/^https:\/\/db\.pokemongohub\.net\/move\/\d+$/);
 const off=makeProfile(pokemon,offType,[offType]);
 assert.equal(off.type,type);
 assert.equal(off.match,false,'Fast Attack must not create a false G-Max match');
 assert.equal(makeProfile(pokemon,null,[type]).match,true);
}
assert.equal(makeProfile({name:'Charizard',flags:'Dynamax'},'Flying',['Fire']).type,'Flying');
assert.equal(makeProfile({name:'Charizard',flags:'Shiny'},'Fire',['Fire']),null);
assert.equal(makeProfile({name:'Charizard',form:'Mega X',flags:'Gigantamax'},'Fire',['Fire']).type,null);
assert.equal(makeProfile({name:'Charizard',nickname:'Gigantamax Charizard'},'Fire',['Fire']),null);
assert.equal(makeProfile({name:'Gengar (Gigantamax)',form:'Mega'},'Ghost',['Ghost']),null);
assert.deepEqual(schedule.maxRoleRows([{max:gmax},{max:makeProfile({name:'Inteleon',flags:'Gigantamax'},'Normal',['Water'])}],'attack',true).map(x=>x.max.type),['Water']);
console.log('Verified G-Max signatures enter the Attack filter independent of Fast Attack; unknown and conflicting forms stay unranked');

for(const [name,normal,boosted] of [
 ['Regidrago',1699,2124],['Latias',2006,2507],['Latios',2178,2723],['Heatran',2145,2681],
 ['Cobalion',1727,2159],['Terrakion',2113,2641],['Virizion',1727,2159],['Regieleki',1602,2002]
]){
 const cp=schedule.catchCP(name,'Standard');
 assert.deepEqual([cp.normal,cp.boosted],[normal,boosted]);
}
assert.deepEqual(schedule.catchCP('Mega Slowbro','Mega'),{normal:1454,boosted:1817,weather:['Rainy','Windy'],encounter:'Slowbro'});
assert.deepEqual(schedule.catchCP('Mega Gengar','Mega'),{normal:1644,boosted:2055,weather:['Fog','Cloudy'],encounter:'Gengar'});
for(const [name,kind] of [['Mega Gengar','Standard'],['Mega Slowbro','Shadow'],['Gengar','Mega'],
 ['Mega Charizard X','Mega'],['Regidrago','Max'],['Shadow Origin Forme Dialga','Shadow'],['Mega Blastoise','Mega']]){
 assert.equal(schedule.catchCP(name,kind),null,'Unverified encounter rules or forms show no CP');
}
console.log('Timed and date-only raid plans use verified catch forms, including reverted Mega encounters');

const shadowDialga=schedule.catchCP('Shadow Dialga','Shadow');
assert.deepEqual(shadowDialga,{normal:2307,boosted:2884,weather:['Snow','Windy'],floor:6,odds:1000,
 source:'https://db.pokemongohub.net/pokemon/483-Shadow/iv-chart'});
assert.equal(schedule.catchCP('Shadow Dialga','Standard'),null);
assert.equal(schedule.catchCP('Shadow Dialga (Origin Forme)','Shadow'),null);
assert.equal(schedule.catchCP('Shadow Tornadus','Shadow'),null);
const dialgaWindow=schedule.normalize({'Raid Battles':[{...shadow,article_url:'https://leekduck.com/events/shadow-dialga-in-shadow-raids-december-2026/'}]});
assert.equal(dialgaWindow[0].tier,'5');
assert.equal(schedule.normalize({'Raid Battles':[shadow]})[0].tier,'','Do not guess tiers for unspecified rotations');
console.log('Verified Shadow Dialga catch profile stays separate from standard and unsupported Shadow encounters');

const shinyDetails={raids:[{name:'Regidrago',shiny_available:true}],shiny:[{name:'Regidrago'}]};
const normalizeOne=details=>schedule.normalize({'Raid Battles':[{...reg,details}]})[0];
assert.equal(schedule.hasShiny(normalizeOne(shinyDetails)),true);
assert.equal(schedule.hasShiny(normalizeOne({raids:[{name:'Regidrago',shiny_available:true}]})),false);
assert.equal(schedule.hasShiny(normalizeOne({raids:[{name:'Regidrago',shiny_available:false}],shiny:[{name:'Regidrago'}]})),false);
assert.equal(schedule.hasShiny(normalizeOne({raids:[{name:'Regidrago',shiny_available:true}],shiny:[{name:'Another form'}]})),false);
assert.equal(schedule.hasShiny(schedule.normalize({'Raid Battles':[{...reg,details:shinyDetails},reg]})[0]),false);
assert.equal(schedule.hasShiny(dialgaWindow[0]),true,'The exact Shadow Dialga event explicitly confirms shiny availability');
assert.equal(schedule.hasShiny({...dialgaWindow[0],url:'https://leekduck.com/events/unverified/',shiny:true}),false);
assert.equal(schedule.hasShiny({...dialgaWindow[0],name:'Shadow Origin Forme Dialga'}),false);
assert.equal(schedule.hasShiny(schedule.rotations(upcoming,'')[0]),true);
assert.equal(schedule.hasShiny(schedule.eventLineups(upcoming,'')[0]),true);
console.log('Shiny badges require exact positive evidence; missing, conflicting and wrong-form feed data stay unlabelled');

const armorNow=Date.parse('2026-12-07T03:52:00Z');
const isArmor=r=>r.names.includes('Armored Mewtwo');
const armored=schedule.eventLineups(armorNow,'Standard').find(isArmor);
assert.equal(armored.tier,'5');
assert.equal(armored.start,Date.parse('2026-12-19T04:00:00Z'));
assert.equal(armored.end,Date.parse('2026-12-19T07:00:00Z'));
assert.equal(armored.featuredAttack,'Psystrike');
assert.equal(armored.shinyUnavailable,true);
assert.equal(schedule.hasShiny(armored),false);
assert.equal(schedule.eventLineups(armorNow,'Mega').some(isArmor),false);
assert.equal(schedule.eventLineups(armored.end-1,'Standard').some(isArmor),true);
assert.equal(schedule.eventLineups(armored.end,'Standard').some(isArmor),false);
assert.deepEqual(schedule.catchCP('Armored Mewtwo','Standard'),{normal:1821,boosted:2276,weather:['Windy']});
assert.equal(schedule.catchCP('Mewtwo','Standard'),null,'The Armored encounter cannot fall back to standard Mewtwo');
assert.deepEqual(schedule.weak('Armored Mewtwo'),['Bug','Ghost','Dark']);
console.log('Armored Mewtwo uses the precise event slot, exact-form CP and the official event shiny exclusion');

const trioNames=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
const trio=event('Tornadus, Thundurus, and Landorus (Therian Formes) in 5-star Raid Battles','',{
 start_time:'2026-12-30T06:00:00',end_time:'2027-01-05T22:00:00',
 details:{raids:trioNames.map(name=>({name,shiny_available:true})),shiny:trioNames.slice(0,2).map(name=>({name}))}
});
const groupedRows=schedule.normalize({'Raid Battles':[trio]});
const groupNow=Date.parse('2026-12-20T04:02:00Z');
const snapshotWithGroup={checked:groupNow,rows:groupedRows};
assert.equal(groupedRows.length,1);
assert.equal(groupedRows[0].group,true);
assert.deepEqual(schedule.visible(snapshotWithGroup,groupNow,'Standard'),[]);
const groups=schedule.rotations(groupNow,'Standard',snapshotWithGroup);
assert.equal(groups.length,1);
assert.deepEqual(groups[0].names,trioNames);
assert.equal(schedule.rotationMemberShiny(groups[0],trioNames[0]),true);
assert.equal(schedule.rotationMemberShiny(groups[0],trioNames[2]),false);
assert.deepEqual(schedule.rotations(groupNow,'Mega',snapshotWithGroup),[]);
assert.deepEqual(schedule.rotations(groupNow,'Standard',{...snapshotWithGroup,checked:groupNow-day}),[]);
const groupEnd=Date.parse('2027-01-05T12:00:00Z');
assert.deepEqual(schedule.rotations(groupEnd,'Standard',{...snapshotWithGroup,checked:groupEnd}),[]);
const mismatch={...trio,details:{...trio.details,raids:[{name:'Tornadus'},...trio.details.raids.slice(1)]}};
assert.deepEqual(schedule.normalize({'Raid Battles':[mismatch]}),[]);
assert.deepEqual(schedule.normalize({'Raid Battles':[{...trio,title:trio.title+' in Japan'}]}),[]);
assert.deepEqual(schedule.catchCP('Landorus (Therian)','Standard'),{normal:2241,boosted:2801,weather:['Sunny/Clear','Windy']});
assert.deepEqual(schedule.doubleWeak('Landorus (Therian)'),['Ice']);
assert.equal(schedule.catchCP('Landorus','Standard'),null);
console.log('Multi-boss feed rotations require exact membership, show separate planning groups, and expire safely');

const vm=require('node:vm');
for(const file of ['index.html','beta/index.html']){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const start=html.indexOf('function refreshVisibleRaids(){');
 const end=html.indexOf('function resumeRaidSchedule(){',start);
 const timer=html.indexOf('setInterval(refreshVisibleRaids',start);
 assert.ok(start>=0&&timer>start);
 const control={};
 const document={hidden:false,activeElement:control,getElementById:()=>({contains:el=>el===control})};
 let updates=0,refreshes=0;
 const ctx=vm.createContext({document,renderRaidSchedule:()=>updates++,refreshRaidSchedule:()=>refreshes++});
 vm.runInContext(html.slice(start,end<0?timer:end),ctx);
 ctx.refreshVisibleRaids();
 assert.deepEqual([updates,refreshes],[1,1],'A focused raid filter must not pause schedule updates');
 document.hidden=true;
 ctx.refreshVisibleRaids();
 assert.deepEqual([updates,refreshes],[1,1],'Background tab remains quiet');
}
console.log('Visible raid schedule refresh is independent of keyboard focus');

const pickerNow=Date.parse('2026-12-08T01:00:00Z');
const pickerGroups=schedule.plannerChoices({checked:pickerNow,rows},pickerNow);
const pickerNames=label=>pickerGroups.find(g=>g.label.startsWith(label))?.raids.map(r=>r.name)||[];
assert.ok(pickerNames('Current').includes('Mega Slowbro'));
assert.ok(pickerNames('Current').includes('Garchomp'));
assert.ok(!pickerNames('Current').includes('Heatran'),'a date-only rotation is not current');
assert.ok(pickerNames('Announced rotations').includes('Heatran'));
assert.ok(pickerNames('Upcoming').includes('Armored Mewtwo'));
assert.ok(pickerGroups.every(g=>g.raids.every(r=>r.kind!=='Max')));
assert.deepEqual(schedule.plannerChoices(null,Date.parse('2027-03-01T00:00:00Z')),[]);
assert.notEqual(schedule.plannerKey({name:'Tornadus',kind:'Shadow'}),schedule.plannerKey({name:'Tornadus',kind:'Standard'}));
console.log('Boss picker preserves current, upcoming, rotation, and offline distinctions');

assert.equal(schedule.goWeaknessSearch(schedule.weak('Cresselia')), '@bug,@ghost,@dark');
assert.equal(schedule.goWeaknessSearch([' ground ', 'Ground', 'fIGhting', '', null, 3, 'water&!shadow']), '@ground,@fighting');
assert.equal(schedule.goWeaknessSearch([]), '');

const isWinter=r=>r.id==='winter-holiday-3star-2026';
const winterStart=Date.parse('2026-12-22T10:00:00+10:00');
const winterEnd=Date.parse('2026-12-28T20:00:00+10:00');
const winter=schedule.eventLineups(winterStart-1,'Standard').find(isWinter);
assert.deepEqual(winter.names,['Sudowoodo (Holiday)','Tangrowth (Holiday)','Charjabug (Holiday)','Clodsire (Holiday)']);
assert.deepEqual([winter.start,winter.end,winter.tier,schedule.hasShiny(winter)],[winterStart,winterEnd,'3',true]);
assert.equal(schedule.eventLineups(winterStart,'Max').some(isWinter),false,'Mega Glalie Super Max is not a Max Battle');
assert.equal(schedule.eventLineups(winterEnd,'Standard').some(isWinter),false);
for(const [now,label] of [[winterStart-1,'Upcoming'],[winterStart,'Current']]){
 const choices=schedule.plannerChoices(null,now).find(g=>g.label.startsWith(label)).raids;
 for(const boss of winter.names)assert.ok(choices.some(r=>r.name===boss)&&schedule.weak(boss).length);
}
assert.deepEqual(schedule.weak('Charjabug (Holiday)'),['Fire','Rock']);
console.log('Winter Holiday 3-star lineup uses the correct Brisbane window, exact costumes and raid planner group');

const isWinterOne=r=>r.id==='winter-holiday-1star-2026';
const winterOne=schedule.eventLineups(winterStart,'Standard').find(isWinterOne);
assert.deepEqual(winterOne.names,['Dedenne (Holiday)','Wooloo (Holiday)','Rolycoly']);
assert.deepEqual([winterOne.start,winterOne.end,winterOne.tier,schedule.hasShiny(winterOne)],[winterStart,winterEnd,'1',true]);
assert.equal(schedule.eventLineups(winterEnd,'Standard').some(isWinterOne),false);
assert.deepEqual(schedule.weak('Dedenne (Holiday)'),['Ground','Poison']);
assert.deepEqual(schedule.weak('Wooloo (Holiday)'),['Fighting']);
assert.deepEqual(schedule.weak('Rolycoly'),['Water','Grass','Fighting','Ground','Steel']);
const winterFeedRow={kind:'Standard',tier:'1',start:winterStart,end:winterEnd,url:'https://leekduck.com/events/winter-holiday-2026/'};
const winterFeed={checked:winterStart,rows:[
 {...winterFeedRow,name:'Holiday Attire Dedenne'},
 {...winterFeedRow,name:'Rolycoly'},
 {...winterFeedRow,name:'Winter Attire Charjabug',tier:'3'},
 {...winterFeedRow,name:'Dedenne'},
 {...winterFeedRow,name:'Rolycoly',start:winterStart-60*60*1000},
]};
assert.deepEqual(schedule.visible(winterFeed,winterStart,'').map(r=>r.name),['Rolycoly','Dedenne']);
const winterPicker=schedule.plannerChoices(winterFeed,winterStart).find(g=>g.label.startsWith('Current')).raids;
for(const name of winterOne.names)assert.equal(winterPicker.filter(r=>r.name===name).length,1);
assert.equal(winterPicker.some(r=>r.name==='Holiday Attire Dedenne'),false);
assert.equal(winterPicker.some(r=>r.name==='Dedenne'),true);
console.log('Winter Holiday one-star lineup suppresses only exact, same-window costume duplicates');


const newYearStart=Date.parse('2026-12-29T10:00:00+10:00');
const newYearEnd=Date.parse('2027-01-04T20:00:00+10:00');
const isNewYear=r=>r.id==='new-years-1star-2027';
const newYear=schedule.eventLineups(newYearStart,'Standard').find(isNewYear);
const newYearBosses=['Pikachu (Party Top Hat)','Jigglypuff (Ribbon)','Hoothoot (New Year’s Outfit)'];
assert.deepEqual(newYear.names,newYearBosses);
assert.deepEqual([newYear.start,newYear.end,newYear.tier,schedule.hasShiny(newYear)],[newYearStart,newYearEnd,'1',true]);
assert.equal(schedule.eventLineups(newYearStart,'Shadow').some(isNewYear),false);
assert.equal(schedule.eventLineups(newYearEnd,'Standard').some(isNewYear),false);
assert.equal(schedule.eventLineups(newYearStart,'Standard').some(isWinterOne),false);
for(const [at,label] of [[newYearStart-1,'Upcoming'],[newYearStart,'Current']]){
 const choices=schedule.plannerChoices(null,at).find(g=>g.label.startsWith(label)).raids;
 assert.ok(newYearBosses.every(b=>choices.some(r=>r.name===b)));
}
const references=[
 ['Pikachu (Party Top Hat)',536,670,['Rainy'],['Ground']],
 ['Jigglypuff (Ribbon)',413,517,['Partly Cloudy','Cloudy'],['Poison','Steel']],
 ['Hoothoot (New Year’s Outfit)',387,484,['Partly Cloudy','Windy'],['Electric','Ice','Rock']]
];
for(const [name,normal,boosted,weather,weak] of references){
 assert.deepEqual(schedule.catchCP(name),{normal,boosted,weather});
 assert.deepEqual(schedule.weak(name),weak);
 assert.equal(schedule.catchCP(name,'Shadow'),null);
}
const newYearRow={kind:'Standard',tier:'1',start:newYearStart,end:newYearEnd,url:'https://leekduck.com/events/new-years-2027/'};
const newYearFeed={checked:newYearStart,rows:[
 {...newYearRow,name:'Party Top Hat Pikachu'},
 {...newYearRow,name:'Ribbon Jigglypuff'},
 {...newYearRow,name:'New Years Hat Hoothoot'},
 {...newYearRow,name:'Pikachu wearing a party top hat'},
 {...newYearRow,name:'Jigglypuff wearing a ribbon'},
 {...newYearRow,name:'Hoothoot wearing a New Year’s outfit'},
 {...newYearRow,name:'Pikachu'},
 {...newYearRow,name:'Ribbon Jigglypuff',start:newYearStart-3600000},
 {...newYearRow,name:'Party Top Hat Pikachu',url:'https://leekduck.com/events/another-event/'},
 {...winterFeedRow,name:'Holiday Attire Dedenne'}
]};
const newYearVisible=schedule.visible(newYearFeed,newYearStart,'');
assert.equal(newYearVisible.length,3);
assert.ok(newYearVisible.some(r=>r.name==='Pikachu'));
assert.ok(newYearVisible.some(r=>r.name==='Ribbon Jigglypuff'&&r.start!==newYearStart));
assert.ok(newYearVisible.some(r=>r.name==='Party Top Hat Pikachu'&&r.url!==newYearRow.url));
assert.ok(!schedule.lookahead(null,newYearStart,{}).some(r=>newYearBosses.includes(r.name)),'1-star costumes must not leak into 3-star+ lookahead');
console.log('New Year 1-star fallback, exact CP and weather, expiry and scoped deduplication');
