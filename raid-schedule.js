const RaidSchedule=(()=>{
 const kinds=['Standard','Shadow','Mega','Max'];
 const day=86400000;
 // A small reviewed planner reference. An unknown boss still has its schedule
 // and source, but does not inherit another form's weaknesses.
 const weaknesses={
  'Cresselia':['Bug','Ghost','Dark'],'Darkrai':['Fighting','Bug','Fairy'],
  'Mega Banette':['Ghost','Dark'],'Shadow Tornadus':['Electric','Ice','Rock'],
  'Regidrago':['Ice','Dragon','Fairy'],'Mega Slowbro':['Bug','Ghost','Dark','Electric','Grass'],
  'Shadow Dialga':['Fighting','Ground'],'Mega Gengar':['Ghost','Dark','Ground','Psychic'],
  'Ho-Oh':['Rock','Water','Electric'],'Lugia':['Rock','Ghost','Electric','Ice','Dark'],
  'Dynamax Deino':['Fairy','Ice','Fighting','Bug','Dragon'],'Dynamax Eevee':['Fighting'],
  'Latias':['Bug','Ghost','Ice','Dragon','Dark','Fairy'],'Latios':['Bug','Ghost','Ice','Dragon','Dark','Fairy'],
  'Heatran':['Ground','Fighting','Water'],'Cobalion':['Fire','Fighting','Ground'],
  'Terrakion':['Fighting','Ground','Steel','Water','Grass','Psychic','Fairy'],
  'Virizion':['Flying','Fire','Ice','Poison','Psychic','Fairy'],'Regieleki':['Ground'],
  'Raichu':['Ground'],'Garchomp':['Ice','Dragon','Fairy'],'Rillaboom':['Fire','Ice','Poison','Flying','Bug'],
  'Armored Mewtwo':['Bug','Ghost','Dark'],
  'Dedenne (Holiday)':['Ground','Poison'],'Wooloo (Holiday)':['Fighting'],
  'Rolycoly':['Water','Grass','Fighting','Ground','Steel'],
  'Sudowoodo (Holiday)':['Water','Grass','Fighting','Ground','Steel'],
  'Tangrowth (Holiday)':['Fire','Ice','Poison','Flying','Bug'],
  'Charjabug (Holiday)':['Fire','Rock'],
  'Clodsire (Holiday)':['Water','Ice','Ground','Psychic'],
  'Tornadus (Therian)':['Electric','Ice','Rock'],'Thundurus (Therian)':['Ice','Rock'],
  'Landorus (Therian)':['Ice','Water'],
  'Mega Glalie':['Fire','Fighting','Rock','Steel'],'Mega Falinks':['Flying','Psychic','Fairy'],
  'Mega Latios':['Bug','Ghost','Ice','Dragon','Dark','Fairy'],'Mega Latias':['Bug','Ghost','Ice','Dragon','Dark','Fairy'],
  'Mega Froslass':['Fire','Rock','Ghost','Dark','Steel'],'Shadow Palkia':['Dragon','Fairy'],
  'Gigantamax Inteleon':['Electric','Grass'],'Dynamax Chansey':['Fighting'],'Dynamax Beldum':['Fire','Ground','Ghost','Dark'],
  'Dynamax Electabuzz':['Ground'],'Dynamax Magmar':['Water','Ground','Rock'],
  'Dynamax Hitmonlee':['Flying','Psychic','Fairy'],'Dynamax Hitmonchan':['Flying','Psychic','Fairy'],
  'Dynamax Hitmontop':['Flying','Psychic','Fairy'],'Dynamax Sableye':['Fairy'],
  'Dynamax Cryogonal':['Fire','Fighting','Rock','Steel'],'Dynamax Passimian':['Flying','Psychic','Fairy'],
  'Dynamax Drampa':['Ice','Fighting','Dragon','Fairy'],'Dynamax Falinks':['Flying','Psychic','Fairy'],
  'Shadow Onix':['Water','Grass','Ice','Fighting','Ground','Steel'],'Shadow Lapras':['Electric','Grass','Fighting','Rock'],'Shadow Stantler':['Fighting']
 };
 function time(value,local){
  if(typeof value!=='string')return NaN;
  if(local!==true&&!/(?:Z|[+-]\d{2}:\d{2})$/.test(value))return NaN;
  const m=/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if(!m)return NaN;
  const wall=m[1]+'T'+m[2]+':'+(m[3]||'00');
  const check=new Date(wall+'Z');
  if(!Number.isFinite(+check)||check.toISOString().slice(0,19)!==wall)return NaN;
  return Date.parse(wall+(m[4]||'+10:00'));
 }
 function source(value){
  try{const u=new URL(value);return u.origin==='https://leekduck.com'&&u.pathname.startsWith('/events/')&&!u.username&&!u.password?u.href:''}
  catch{return ''}
 }
 function name(value){return typeof value==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} .()'’♀♂:-]{0,79}$/u.test(value.trim())?value.trim():''}
 const shadowDialgaRotation='https://leekduck.com/events/shadow-dialga-in-shadow-raids-december-2026/';
 function hasShiny(row){
  // The event's visible Shiny section confirms this exact form. Its
  // structured feed is inconsistent, so don't apply the override elsewhere.
  if(row?.kind==='Shadow')return row.name==='Shadow Dialga'&&row.url===shadowDialgaRotation;
  return row?.shiny===true;
 }
 function feedConfirmsShiny(details,boss){
  if(!Array.isArray(details?.raids)||!Array.isArray(details?.shiny))return false;
  const matching=details.raids.filter(x=>name(x?.name)===boss);
  return matching.length>0&&matching.every(x=>x.shiny_available===true)&&
   details.shiny.some(x=>name(x?.name)===boss);
 }
 function namedRaidGroup(label,listed){
  if(!Array.isArray(listed)||listed.length<2||listed.length>16||!/(?:,|\band\b)/i.test(label))return [];
  const therian=/ \(Therian Formes\)$/i.test(label);
  const titleNames=label.replace(/ \(Therian Formes\)$/i,'').replace(/\band\b/gi,',').split(',').map(s=>s.trim()).filter(Boolean);
  const names=listed.map(row=>name(row?.name));
  if(names.some(n=>!n)||new Set(names).size!==names.length||titleNames.length!==names.length)return [];
  const expected=titleNames.map(n=>name(therian?n+' (Therian)':n));
  return expected.every(n=>n&&names.includes(n))?expected:[];
 }
 function normalize(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid raid event feed');
  if(!['Raid Battles','Max Battles','Max Mondays'].some(key=>Array.isArray(raw[key])))throw Error('Raid schedule categories missing');
  const rows=new Map();
  for(const category of ['Raid Battles','Max Battles','Max Mondays']){
   for(const event of Array.isArray(raw[category])?raw[category].slice(0,250):[]){
    if(!event||event.category!==category||typeof event.title!=='string'||event.title.length>180)continue;
    const url=source(event.article_url),start=time(event.start_time,event.is_local_time),end=time(event.end_time,event.is_local_time);
    if(!url||!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>45*day)continue;
    let kind='',tier='',featured='';
    if(category==='Raid Battles'){
     const m=/^(.+) in (?:(Mega) Raids|(Shadow) Raids|([1-6])-star Raid Battles)$/i.exec(event.title);
     if(!m)continue;
     const multi=m[4]==='5'?namedRaidGroup(m[1],event.details?.raids):[];
     if(multi.length){
      const id=['rotation',...multi.slice().sort(),start,end].join('|');
      const shinyNames=multi.filter(n=>feedConfirmsShiny(event.details,n));
      const earlier=rows.get(id);
      rows.set(id,earlier?{...earlier,shinyNames:earlier.shinyNames.filter(n=>shinyNames.includes(n))}:
       {id,group:true,title:m[1],kind:'Standard',tier:'5',names:multi,start,end,url,shinyNames});
      continue;
     }
     featured=name(m[1]);
     if(!featured||/[,&]|\band\b|\b(?:regional|region-exclusive)\b/i.test(featured))continue;
     kind=m[2]?'Mega':m[3]?'Shadow':'Standard';
     tier=m[4]||'';
     const expected=kind==='Shadow'?featured.replace(/^Shadow /i,''):featured;
     const listed=event.details?.raids;
     if(!Array.isArray(listed)||!listed.some(r=>name(r?.name)===expected||name(r?.name)===featured))continue;
     if(kind==='Shadow'&&!/^Shadow /i.test(featured))continue;
     if(kind==='Shadow'&&featured==='Shadow Dialga'&&url===shadowDialgaRotation)tier='5';
    }else{
     const m=category==='Max Mondays'?/^(Dynamax .+) during Max Monday$/.exec(event.title):/^(Gigantamax .+|Dynamax .+) Max Battle Day$/.exec(event.title);
     featured=name(m?.[1]);
     if(!featured||/[,&]|\band\b/i.test(featured))continue;
     kind='Max';
    }
    const id=[kind,featured,start,end].join('|');
    const shiny=(kind==='Standard'||kind==='Mega')&&feedConfirmsShiny(event.details,featured);
    // If duplicate sources disagree, suppress the unconfirmed timed badge.
    const previous=rows.get(id);
    rows.set(id,previous?{...previous,shiny:previous.shiny&&shiny}:{id,name:featured,kind,tier,start,end,url,shiny});
   }
  }
  return [...rows.values()];
 }
 function freshRows(snapshot,now){
  if(!snapshot||!Number.isFinite(snapshot.checked)||snapshot.checked>now+60000||now-snapshot.checked>=day||!Array.isArray(snapshot.rows))return [];
  return snapshot.rows;
 }
 function inWindow(r,now,filter){
  return r&&kinds.includes(r.kind)&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&
   r.end>now&&r.start<r.end&&r.start<now+14*day&&(!filter||r.kind===filter);
 }
 function visible(snapshot,now,filter){
  return freshRows(snapshot,now).filter(r=>inWindow(r,now,filter)&&!r.group&&name(r.name)&&source(r.url)&&!duplicatesOfficialLineup(r))
   .sort((a,b)=>Number(b.start<=now)-Number(a.start<=now)||a.start-b.start||a.name.localeCompare(b.name));
 }
 // Date-only announcements are separate from the live feed's timed windows.
 // Only the organizer's announced range is displayed, never a daily assignment.
 const officialRotations=[{
  id:'champions-2026',title:'Pokémon Champions Celebration',kind:'Standard',tier:'5',shiny:true,
  start:time('2026-12-09T00:00',true),end:time('2026-12-16T00:00',true),
  url:'https://pokemongo.com/news/pokemon-champions-celebration-event-2026',
  names:['Latias','Latios','Heatran','Cobalion','Terrakion','Virizion','Regieleki','Regidrago']
 }];
 function rotations(now,filter,snapshot){
  const official=officialRotations.filter(r=>inWindow(r,now,filter));
  const groups=freshRows(snapshot,now).filter(r=>inWindow(r,now,filter)&&r.group===true&&r.kind==='Standard'&&r.tier==='5'&&
   typeof r.title==='string'&&r.title.length<=180&&source(r.url)&&Array.isArray(r.names)&&r.names.length>=2&&r.names.length<=16&&r.names.every(name)&&
   !official.some(o=>o.start<r.end&&r.start<o.end&&o.names.length===r.names.length&&o.names.every(n=>r.names.includes(n))));
  return [...official,...groups].map(r=>({...r,names:[...r.names],shinyNames:Array.isArray(r.shinyNames)?r.shinyNames.filter(n=>r.names.includes(n)):[]}))
   .sort((a,b)=>a.start-b.start||a.title.localeCompare(b.title));
 }
 function rotationMemberShiny(rotation,boss){
  return rotation.names.includes(boss)&&(rotation.shiny===true||rotation.shinyNames.includes(boss));
 }
 // Official event lineup, distinct from its date-only five-star rotation.
 const officialTimedLineups=[{
  id:'champions-3star-2026',title:'Pokémon Champions Celebration',kind:'Standard',tier:'3',shiny:true,
  start:time('2026-12-08T10:00',true),end:time('2026-12-14T20:00',true),
  url:'https://pokemongo.com/news/pokemon-champions-celebration-event-2026',
  names:['Raichu','Garchomp','Rillaboom']
 },{
  id:'clone-raid-day-armored-mewtwo-2026',title:'Clone Special Raid Day',kind:'Standard',tier:'5',
  start:time('2026-12-19T14:00',true),end:time('2026-12-19T17:00',true),
  url:'https://pokemongo.com/news/clone-special-raid-day-2026',
  names:['Armored Mewtwo'],shinyUnavailable:true,featuredAttack:'Psystrike'
 },{
  id:'winter-holiday-3star-2026',title:'Winter Holiday',kind:'Standard',tier:'3',shiny:true,
  start:time('2026-12-22T10:00',true),end:time('2026-12-28T20:00',true),
  url:'https://pokemongo.com/news/winter-holiday-2026',
  names:['Sudowoodo (Holiday)','Tangrowth (Holiday)','Charjabug (Holiday)','Clodsire (Holiday)']
 },{
  id:'winter-holiday-1star-2026',title:'Winter Holiday',kind:'Standard',tier:'1',shiny:true,
  start:time('2026-12-22T10:00',true),end:time('2026-12-28T20:00',true),
  url:'https://pokemongo.com/news/winter-holiday-2026',
  names:['Dedenne (Holiday)','Wooloo (Holiday)','Rolycoly']
 }];
 // Alternate names used for these exact outfits, not for ordinary encounters.
 const winterFeedAliases=new Map([
  ['Holiday Attire Dedenne','Dedenne (Holiday)'],['Holiday Wooloo','Wooloo (Holiday)'],
  ['Winter Attire Charjabug','Charjabug (Holiday)'],['Winter Attire Clodsire','Clodsire (Holiday)'],
  ['Winter Attire Sudowoodo','Sudowoodo (Holiday)'],['Winter Attire Tangrowth','Tangrowth (Holiday)']
 ]);
 function duplicatesOfficialLineup(row){
  return officialTimedLineups.some(lineup=>lineup.url==='https://pokemongo.com/news/winter-holiday-2026'&&
   lineup.kind===row.kind&&lineup.tier===row.tier&&lineup.start===row.start&&lineup.end===row.end&&
   lineup.names.includes(winterFeedAliases.get(row.name)||row.name));
 }
 function eventLineups(now,filter){
  return officialTimedLineups.filter(r=>r.end>now&&r.start<now+14*day&&(!filter||r.kind===filter))
   .map(r=>({...r,names:[...r.names]}));
 }
 // Reviewed exact-form fallbacks. Community pools are not a promise of local availability.
 const ld='https://leekduck.com/events/';
 const go='https://pokemongo.com/news/';
 const winterSource='https://nintendowire.com/guides/pokemon-go/season-of-daydream-destinations/winter-holiday/';
 const windowRow=(name,kind,tier,start,end,url,extra={})=>({id:[kind,name,start].join('|'),name,kind,tier,start:time(start,true),end:time(end,true),url,...extra});
 const reviewedLookahead=[
  windowRow('Lugia','Standard','5','2026-12-23T06:00','2026-12-29T22:00',ld+'lugia-in-5-star-raid-battles-december-2026/',{shiny:true,priority:2}),
  windowRow('Mega Glalie','Mega','','2026-12-23T06:00','2026-12-29T22:00',ld+'mega-glalie-in-mega-raids-december-2026/',{shiny:true}),
  windowRow('Shadow Dialga','Shadow','5','2026-12-02T06:00','2027-01-05T22:00',shadowDialgaRotation,{shiny:true,rotation:true,priority:2}),
  ...['Tornadus','Thundurus','Landorus'].map(n=>windowRow(n+' (Therian)','Standard','5','2026-12-30T06:00','2027-01-05T22:00',ld+'tornadus-thundurus-landorus-therian-formes-in-5-star-raid-battles-december-2026/',{shiny:true,rotation:true,priority:2})),
  windowRow('Mega Falinks','Mega','','2026-12-30T06:00','2027-01-05T22:00',ld+'mega-falinks-in-mega-raids-december-2026/',{shiny:true}),
  windowRow('Mega Latios','Mega','','2027-01-06T06:00','2027-01-12T22:00',ld+'mega-latios-in-mega-raids-january-2027/',{shiny:true,priority:2}),
  windowRow('Mega Latias','Mega','','2027-01-13T06:00','2027-01-19T22:00',ld+'mega-latias-in-mega-raids-january-2027/',{shiny:true,priority:2}),
  windowRow('Mega Froslass','Mega','','2027-01-09T14:00','2027-01-09T17:00',go+'froslass-super-mega-raid-day-2027',{shiny:true,boosted:true,priority:4,special:true}),
  windowRow('Shadow Palkia','Shadow','5','2027-01-06T06:00','2027-02-02T22:00',ld+'shadow-palkia-in-shadow-raids-january-2027/',{rotation:true,priority:2}),
  windowRow('Gigantamax Inteleon','Max','6','2027-01-17T14:00','2027-01-17T17:00',ld+'gigantamax-inteleon-max-battle-day-makeup/',{shiny:true,priority:4,special:true,maxCP:1693}),
  ...['Onix','Lapras','Stantler'].map(n=>windowRow('Shadow '+n,'Shadow','3','2026-12-22T10:00','2026-12-28T20:00',winterSource,{rotation:true,community:true})),
  ...['Electabuzz','Magmar','Hitmonlee','Hitmonchan','Chansey','Hitmontop','Sableye','Beldum','Cryogonal','Deino','Passimian','Drampa','Falinks'].map(n=>windowRow('Dynamax '+n,'Max','3','2026-12-22T10:00','2026-12-28T20:00',winterSource,{rotation:true,community:true,shiny:true,priority:['Chansey','Beldum'].includes(n)?2:0}))
 ];
 const therianRaidHourNames=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
 const therianRaidHour={title:'Therian trio Raid Hour',
  start:time('2026-12-30T18:00',true),end:time('2026-12-30T19:00',true),
  url:ld+'raidhour20261230/',note:'Features Therian Forme Tornadus, Thundurus and Landorus.'};
 const lookaheadHours={
  Lugia:['2026-12-23T18:00','2026-12-23T19:00',ld+'raidhour20261223/'],
  'Mega Latios':['2027-01-06T18:00','2027-01-06T19:00',ld+'raidhour20270106/'],
  'Mega Latias':['2027-01-13T18:00','2027-01-13T19:00',ld+'raidhour20270113/']
 };
 function lookaheadSession(row,now){
  if(row.special&&row.end>now)return {title:row.name+(row.kind==='Max'?' Max Battle Day':' Super Mega Raid Day'),start:row.start,end:row.end,url:row.url};
  if(row.kind==='Standard'&&therianRaidHourNames.includes(row.name)&&
     therianRaidHour.end>now&&row.start<=therianRaidHour.start&&row.end>=therianRaidHour.end)return {...therianRaidHour};
  if(!Object.hasOwn(lookaheadHours,row.name))return null;
  const [a,b,url]=lookaheadHours[row.name],start=time(a,true),end=time(b,true);
  return end>now&&row.start<=start&&row.end>=end?{title:row.name+' Raid Hour',start,end,url}:null;
 }
 function lookahead(snapshot,now,{week=0,goal='shiny',resource='all'}={}){
  if(!Number.isFinite(now)||![0,1].includes(week)||!['shiny','hundo'].includes(goal)||!['all','raid','max'].includes(resource))return [];
  const from=now+week*7*day,to=from+7*day;
  const published=[
   ...eventLineups(now,'').flatMap(r=>r.names.map(n=>({...r,name:n}))),
   ...visible(snapshot,now,'').map(r=>({...r,shiny:hasShiny(r),rotation:r.kind==='Shadow'})),
   ...rotations(now,'',snapshot).flatMap(r=>r.names.map(n=>({...r,name:n,shiny:rotationMemberShiny(r,n),rotation:true})))
  ];
  const matching=r=>(r.kind==='Mega'||Number(r.tier)>=3)&&r.start<to&&r.end>from&&
   (resource==='all'||(r.kind==='Max')===(resource==='max'));
  const groups=new Map();
  for(const r of [...reviewedLookahead,...published].filter(matching)){
   const group=[r.kind,r.name,r.special?'event':'rotation'].join('|'),rows=groups.get(group)||[];
   // Reviewed sources win overlapping reports; a separately scheduled return
   // is a separate card, even when both windows fall in the same week.
   if(rows.some(old=>old.start<r.end&&r.start<old.end))continue;
   rows.push({...r,key:[group,r.start,r.end].join('|')});
   groups.set(group,rows);
  }
  return [...groups.values()].flat().filter(r=>goal==='hundo'||r.shiny===true).map(r=>{
   const session=lookaheadSession(r,now);
   return {...r,session:session&&session.start<to&&session.end>from?session:null,
    cp:r.maxCP?{normal:r.maxCP}:catchCP(r.name,r.kind)};
  }).sort((a,b)=>(b.priority||0)-(a.priority||0)||Number(b.start<=from)-Number(a.start<=from)||a.start-b.start||a.name.localeCompare(b.name));
 }
 function lookaheadOwned(row,p,goal){
  const flags=new Set(String(p.flags??'').toLowerCase().split(/[\s,;|/]+/));
  const neat=s=>String(s??'').trim().toLowerCase().replace(/[()]/g,' ').replace(/\s+/g,' ').trim();
  const actual=neat(p.name),form=neat(p.form),normal=!form||form==='normal';
  let exact=false;
  const target=neat(row.cp?.encounter||row.name);
  if(row.kind==='Mega'&&!row.cp?.encounter)return false;
  if(row.kind==='Shadow')exact=flags.has('shadow')&&!flags.has('purified')&&actual===target.replace(/^shadow /,'')&&normal;
  else if(row.kind==='Max'){
   const mode=target.startsWith('gigantamax ')?'gigantamax':'dynamax';
   const species=target.replace(/^(?:gigantamax|dynamax) /,'');
   exact=!flags.has('shadow')&&!flags.has('purified')&&((actual===species&&form===mode)||(actual===species&&normal&&flags.has(mode)&&!(mode==='dynamax'&&flags.has('gigantamax')))||(actual===target&&normal));
  }else{
   exact=!['shadow','purified','dynamax','gigantamax'].some(f=>flags.has(f))&&
    ((actual===target&&normal)||(form&&actual+' '+form===target));
  }
  return exact&&(goal==='shiny'?flags.has('shiny'):['atk','def','hp'].every(k=>String(p[k])==='15'));
 }
 const plannerKey=raid=>JSON.stringify([raid.kind,raid.name.toLowerCase()]);
 function plannerChoices(snapshot,now){
  const timed=visible(snapshot,now,'').filter(r=>r.kind!=='Max');
  for(const lineup of eventLineups(now,'')){
   timed.push(...lineup.names.map(name=>({...lineup,name})));
  }
  const buckets=[
   {label:'Current announced windows',raids:timed.filter(r=>r.kind!=='Shadow'&&r.start<=now)},
   {label:'Upcoming announced windows',raids:timed.filter(r=>r.kind!=='Shadow'&&r.start>now)},
   {label:'Shadow rotations · check Nearby',raids:timed.filter(r=>r.kind==='Shadow')},
   {label:'Announced rotations · daily times unconfirmed',raids:rotations(now,'',snapshot).flatMap(r=>r.names.map(name=>({...r,name,shiny:rotationMemberShiny(r,name)})))}
  ];
  const seen=new Set();
  return buckets.map(({label,raids})=>({label,raids:raids.filter(raid=>{
   const key=plannerKey(raid);
   if(seen.has(key))return false;
   seen.add(key);return true;
  })})).filter(group=>group.raids.length);
 }
 // Exact GO forms only. Base stats and level multipliers verified against
 // Game Master snapshot 8e227be44f288d34463e23bf04e9b564d3c16f79.
 const catchReference={
  Lugia:{stats:[193,310,235],weather:['Windy']},
  Glalie:{stats:[162,162,190],weather:['Snow']},
  Falinks:{stats:[193,170,163],weather:['Cloudy']},
  Froslass:{stats:[171,150,172],weather:['Snow','Fog']},
  Raichu:{stats:[193,151,155],weather:['Rainy']},
  Garchomp:{stats:[261,193,239],weather:['Sunny/Clear','Windy']},
  Rillaboom:{stats:[239,168,225],weather:['Sunny/Clear']},
  Regidrago:{stats:[202,101,400],weather:['Windy']},
  Latias:{stats:[228,246,190],weather:['Windy']},
  Latios:{stats:[268,212,190],weather:['Windy']},
  Heatran:{stats:[251,213,209],weather:['Sunny/Clear','Snow']},
  Cobalion:{stats:[192,229,209],weather:['Cloudy','Snow']},
  Terrakion:{stats:[260,192,209],weather:['Partly Cloudy','Cloudy']},
  Virizion:{stats:[192,229,209],weather:['Sunny/Clear','Cloudy']},
  Regieleki:{stats:[250,125,190],weather:['Rainy']},
  Slowbro:{stats:[177,180,216],weather:['Rainy','Windy']},
  Gengar:{stats:[261,149,155],weather:['Fog','Cloudy']},
  'Armored Mewtwo':{stats:[182,278,214],weather:['Windy']}, // MEWTWO_A, not regular Mewtwo
  'Tornadus (Therian)':{stats:[238,189,188],weather:['Windy']},
  'Thundurus (Therian)':{stats:[295,161,188],weather:['Rainy','Windy']},
  'Landorus (Therian)':{stats:[289,179,205],weather:['Sunny/Clear','Windy']}
 };
 // Mega Raid bosses revert to their regular form before the catch. Only
 // verified boss-to-encounter mappings are used; never strip Mega generically.
 const megaEncounters={'Mega Slowbro':'Slowbro','Mega Gengar':'Gengar','Mega Glalie':'Glalie','Mega Falinks':'Falinks','Mega Froslass':'Froslass','Mega Latios':'Latios','Mega Latias':'Latias'};
 // Standard Shadow Dialga only, not Origin Forme or GO Rocket encounters.
 const shadowCatchReference={
  'Shadow Dialga':{stats:[275,211,205],weather:['Snow','Windy'],floor:6,
   source:'https://db.pokemongohub.net/pokemon/483-Shadow/iv-chart'}
 };
 function encounterCP([atk,def,sta],iv,scale){
  return Math.floor((atk+iv)*Math.sqrt(def+iv)*Math.sqrt(sta+iv)*scale*scale/10);
 }
 function catchCP(name,kind='Standard'){
  if(kind==='Shadow'){
   if(!Object.hasOwn(shadowCatchReference,name))return null;
   const {stats,weather,floor,source}=shadowCatchReference[name];
   return {normal:encounterCP(stats,15,0.5974),boosted:encounterCP(stats,15,0.667934),weather:[...weather],
    floor,odds:(16-floor)**3,source};
  }
  if(kind!=='Standard'&&kind!=='Mega')return null;
  const encounter=kind==='Mega'&&Object.hasOwn(megaEncounters,name)?megaEncounters[name]:null;
  if(kind==='Mega'&&!encounter)return null;
  const exact=encounter||name;
  if(!Object.hasOwn(catchReference,exact))return null;
  const {stats,weather}=catchReference[exact];
  return {normal:encounterCP(stats,15,0.5974),boosted:encounterCP(stats,15,0.667934),weather:[...weather],...(encounter?{encounter}:{})};
 }
 function weak(boss){return Object.hasOwn(weaknesses,boss)?[...weaknesses[boss]]:[]}
 // Net double weaknesses from the confirmed GO types of these exact forms.
 // Do not infer them for unknown forms or from a user's manual list.
 function doubleWeak(boss){
  switch(boss){
   case 'Ho-Oh':return ['Rock']; // Fire / Flying
   case 'Heatran':return ['Ground']; // Fire / Steel
   case 'Virizion':return ['Flying']; // Grass / Fighting
   case 'Garchomp':return ['Ice']; // Dragon / Ground
   case 'Landorus (Therian)':return ['Ice']; // Ground / Flying
   default:return [];
  }
 }
 const types=new Set('Normal Fire Water Electric Grass Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy'.split(' '));
 function normalizeType(value){
  const str=typeof value==='string'?value.trim().toLowerCase():'';
  const type=str.charAt(0).toUpperCase()+str.slice(1);
  return types.has(type)?type:null;
 }
 // GO matches @type against any known attack; commas are alternatives.
 // https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1126-searching-filtering-your-pokemon-inventory/
 function goWeaknessSearch(weaknesses){
  return [...new Set(weaknesses.map(normalizeType).filter(Boolean))]
   .map(type=>'@'+type.toLowerCase()).join(',');
 }
 function counterProfile({fast,charged,ownTypes,weaknesses,doubleWeaknesses,cp}){
  const weakTypes=new Set(weaknesses.map(normalizeType).filter(Boolean));
  const strongTypes=new Set(doubleWeaknesses.map(normalizeType).filter(Boolean));
  const own=new Set(ownTypes.map(normalizeType).filter(Boolean));
  const moves=[fast,charged].map(normalizeType).map(type=>{
   const edge=weakTypes.has(type)?(strongTypes.has(type)?2:1):0;
   return {type,edge,stab:edge>0&&own.has(type)};
  });
  const strongest=Math.max(...moves.map(m=>m.edge)), matches=moves.filter(m=>m.edge>0).length;
  const stab=moves.filter(m=>m.stab&&m.edge===strongest).length, known=moves.filter(m=>m.type!==null).length;
  const cpValue=Number(cp);
  return {moves,strongest,matches,stab,known,group:matches?'Counters':known<2?'Needs move info':'No type match',
   cp:Number.isFinite(cpValue)&&cpValue>0?cpValue:0};
 }
 function compareCounters(a,b){
  return b.strongest-a.strongest||b.matches-a.matches||b.known-a.known||b.stab-a.stab||b.cp-a.cp;
 }
 // Crowned form eligibility and signature attacks: Pokémon GO Crowned Energy
 // announcement. The pinned GO Game Master identifies both attacks as Steel.
 // GO move references verified against each exact Gigantamax form.
 const signatures={
  gengar:{name:'G-Max Terror',type:'Ghost',url:'https://db.pokemongohub.net/move/1024'},
  charizard:{name:'G-Max Wildfire',type:'Fire',url:'https://db.pokemongohub.net/move/1019'},
  inteleon:{name:'G-Max Hydrosnipe',type:'Water',url:'https://db.pokemongohub.net/move/1049'}
 };
 function maxProfile(p,fastType,weaknesses){
  const plain=value=>String(value??'').trim().toLowerCase().replace(/[()]/g,' ').replace(/\s+/g,' ').trim();
  const name=plain(p.name),form=plain(p.form);
  const exact=(species,variant)=>(name===species&&form===variant)||
   ((name===variant+' '+species||name===species+' '+variant)&&(!form||form===variant));
  const flags=new Set(String(p.flags??'').toLowerCase().split(/[,;|/]+/).flatMap(part=>{
   const tokens=part.trim().split(/\s+/);
   return tokens.every(t=>/^(?:dynamax|gigantamax|shiny|shadow|lucky|purified|legendary|favourite|favorite)$/.test(t))?tokens:[];
  }));
  const verifiedGmax=Object.keys(signatures).find(species=>exact(species,'gigantamax')||
   (flags.has('gigantamax')&&name===species&&(!form||form==='normal')));
  let mode='',type=null,attackName='Max Attack',note='',reference='';
  if(name==='eternamax eternatus'||name==='eternatus eternamax'||(name==='eternatus'&&form==='eternamax'))return null;
  if(exact('zacian','crowned sword')){mode='Crowned Sword';type='Steel';attackName='Behemoth Blade'}
  else if(exact('zamazenta','crowned shield')){mode='Crowned Shield';type='Steel';attackName='Behemoth Bash'}
  else if(name==='eternatus'&&(!form||form==='normal')){mode='Eternatus';type='Dragon';attackName='Dynamax Cannon';reference='https://db.pokemongohub.net/move/482'}
  else if(verifiedGmax){
   const signature=signatures[verifiedGmax];
   mode='Gigantamax';attackName=signature.name;type=signature.type;reference=signature.url;
   note='Signature G-Max Move, independent of the Fast Attack';
  }
  else if(flags.has('gigantamax')){mode='Gigantamax';attackName='G-Max Attack';note='Signature type not verified; Fast Attack type is not assumed'}
  else if(flags.has('dynamax')){mode='Dynamax';const hidden=/^hidden power\b/i.test(String(p.fast??'').trim());type=hidden?'Normal':normalizeType(fastType);if(hidden)attackName='Max Strike';note=hidden?'Hidden Power uses Normal Max Strike':type?'Based on the recorded Fast Attack':'Fast Attack type not recorded'}
  else return null;
  const level=value=>{const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:null};
  const match=type!==null&&weaknesses.some(t=>normalizeType(t)===type);
  const cp=Number(p.cp);
  return {mode,type,match,attackName,note,reference,attack:level(p.maxAttack),guard:level(p.maxGuard),spirit:level(p.maxSpirit),cp:Number.isFinite(cp)&&cp>0?cp:0};
 }
 function maxRoleRows(entries,role,hasWeaknesses){
  if(role==='attack'){
   return entries.filter(e=>hasWeaknesses?e.max.match:!!e.max.type)
    .sort((a,b)=>(b.max.attack??0)-(a.max.attack??0)||b.max.cp-a.max.cp);
  }
  if(role==='guard'||role==='spirit')return entries.filter(e=>e.max[role]!==null).sort((a,b)=>b.max[role]-a.max[role]||b.max.cp-a.max.cp);
  return [...entries].sort((a,b)=>Number(b.max.match)-Number(a.max.match)||Number(!!b.max.type)-Number(!!a.max.type)||b.max.cp-a.max.cp);
 }
 function maxQuickPicks(entries,hasWeaknesses){
  const roles=['attack','guard','spirit'];
  const options=roles.map(role=>maxRoleRows(entries,role,hasWeaknesses).filter(e=>e.max[role]!==null).slice(0,3));
  let best=[],count=-1,rank=Infinity;
  const walk=(i,selected,used,cost)=>{
   if(i===roles.length){if(selected.length>count||(selected.length===count&&cost<rank)){best=selected;count=selected.length;rank=cost}return}
   options[i].forEach((e,j)=>{if(!used.includes(e.p.id))walk(i+1,[...selected,{role:roles[i],...e}],[...used,e.p.id],cost+j)});
   walk(i+1,selected,used,cost);
  };
  walk(0,[],[],0);return best;
 }
 return {lookahead,lookaheadOwned,maxQuickPicks,kinds,normalize,visible,hasShiny,rotations,rotationMemberShiny,eventLineups,plannerKey,plannerChoices,catchCP,weak,time,doubleWeak,goWeaknessSearch,counterProfile,compareCounters,maxProfile,maxRoleRows};
})();
if(typeof module!=='undefined')module.exports=RaidSchedule;
