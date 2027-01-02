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
  'Pikachu (Party Top Hat)':['Ground'],'Jigglypuff (Ribbon)':['Poison','Steel'],
  'Hoothoot (New Year’s Outfit)':['Electric','Ice','Rock'],
  'Mr. Mime (Galarian)':['Bug','Ghost','Dark','Fire','Rock','Steel'],Aggron:['Fighting','Ground','Water'],
  'Avalugg (Hisuian)':['Fighting','Steel','Ground','Rock','Water','Grass'],
  'Rolycoly':['Water','Grass','Fighting','Ground','Steel'],
  Pyukumuku:['Electric','Grass'],Dondozo:['Electric','Grass'],
  'Tatsugiri (Stretchy)':['Dragon','Fairy'],
  'Sudowoodo (Holiday)':['Water','Grass','Fighting','Ground','Steel'],
  'Tangrowth (Holiday)':['Fire','Ice','Poison','Flying','Bug'],
  'Charjabug (Holiday)':['Fire','Rock'],
  'Clodsire (Holiday)':['Water','Ice','Ground','Psychic'],
  'Tornadus (Therian)':['Electric','Ice','Rock'],'Thundurus (Therian)':['Ice','Rock'],
  'Landorus (Therian)':['Ice','Water'],
  'Mega Glalie':['Fire','Fighting','Rock','Steel'],'Mega Falinks':['Flying','Psychic','Fairy'],
  'Mega Latios':['Bug','Ghost','Ice','Dragon','Dark','Fairy'],'Mega Latias':['Bug','Ghost','Ice','Dragon','Dark','Fairy'],
  Raikou:['Ground'],Entei:['Ground','Rock','Water'],Suicune:['Electric','Grass'],
  Reshiram:['Dragon','Ground','Rock'],'Mega Steelix':['Fighting','Fire','Ground','Water'],
  'Mega Froslass':['Fire','Rock','Ghost','Dark','Steel'],'Mega Mawile':['Fire','Ground'],'Shadow Palkia':['Dragon','Fairy'],
  'Gigantamax Inteleon':['Electric','Grass'],'Gigantamax Toxtricity':['Ground','Psychic'],'Dynamax Chansey':['Fighting'],'Dynamax Beldum':['Fire','Ground','Ghost','Dark'],
  'Dynamax Electabuzz':['Ground'],'Dynamax Magmar':['Water','Ground','Rock'],
  'Dynamax Roggenrola':['Fighting','Grass','Ground','Steel','Water'],
  'Dynamax Slowpoke':['Bug','Dark','Electric','Ghost','Grass'],
  'Dynamax Mareanie':['Electric','Ground','Psychic'],
  'Dynamax Trapinch':['Grass','Ice','Water'],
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
 const toxtricityCommunityURL='https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/';
 const toxtricityCommunityAlias='https://leekduck.com/events/max-battle-day-january-2027/';
 const shadowDecemberSource='https://pokemongohub.net/post/guide/current-go-raids/#current-shadow-raid-bosses';
 const shadowDecemberNames=['Shadow Onix','Shadow Lapras','Shadow Stantler'];
 const shadowDecemberStart='2026-12-02T06:00',shadowDecemberEnd='2027-01-05T21:30';
 const shadowDialgaRotation='https://leekduck.com/events/shadow-dialga-in-shadow-raids-december-2026/';
 const shadowPalkiaRotation='https://leekduck.com/events/shadow-palkia-in-shadow-raids-january-2027/';
 // The official January content graphics explicitly mark this Shadow form Shiny-eligible.
 // https://pokemongo.com/news/monthly-content-update-jan2027
 const shadowPalkiaStart='2027-01-06T06:00',shadowPalkiaEnd='2027-02-02T22:00';
 const reviewedShadowPalkia=row=>row?.kind==='Shadow'&&row.name==='Shadow Palkia'&&row.url===shadowPalkiaRotation&&
  row.start===time(shadowPalkiaStart,true)&&row.end===time(shadowPalkiaEnd,true);
 function hasShiny(row){
  // The event's visible Shiny section confirms this exact form. Its
  // structured feed is inconsistent, so don't apply the override elsewhere.
  if(row?.kind==='Shadow')return (row.name==='Shadow Dialga'&&row.url===shadowDialgaRotation)||reviewedShadowPalkia(row)||
   (row.community===true&&row.tier==='3'&&shadowDecemberNames.includes(row.name)&&row.url===shadowDecemberSource&&row.start===time(shadowDecemberStart,true)&&row.end===time(shadowDecemberEnd,true));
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
 // Exact dated Max Monday pages show a shiny icon which the structured feed omits.
 const reviewedMaxMondays={
  'Dynamax Roggenrola':'2027-01-04','Dynamax Slowpoke':'2027-01-11',
  'Dynamax Mareanie':'2027-01-18','Dynamax Trapinch':'2027-01-25'
 };
 // Dated community event pages were individually reviewed. These are
 // eligible conditional Max hunt suggestions, not guessed 3★+ raids.
 function maxMondayHuntWindows(now){
  if(!Number.isFinite(now))return [];
  return Object.entries(reviewedMaxMondays).map(([name,date])=>({name,kind:'Max',tier:'',shiny:true,
   start:time(date+'T06:00',true),end:time(date+'T21:00',true),url:'https://leekduck.com/events/max-mondays-'+date+'/',reviewedMaxMonday:true}))
   .filter(r=>r.end>now&&r.start<now+14*day);
 }
 function reviewedMaxMonday(category,event,boss,url,start,end){
  if(category!=='Max Mondays'||event.is_local_time!==true||!Object.hasOwn(reviewedMaxMondays,boss))return false;
  const date=reviewedMaxMondays[boss];
  return event.title===boss+' during Max Monday'&&url==='https://leekduck.com/events/max-mondays-'+date+'/'&&
   start===time(date+'T06:00',true)&&end===time(date+'T21:00',true);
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
     if((kind==='Shadow'&&featured==='Shadow Dialga'&&url===shadowDialgaRotation)||reviewedShadowPalkia({kind,name:featured,url,start,end}))tier='5';
    }else{
     const m=category==='Max Mondays'?/^(Dynamax .+) during Max Monday$/.exec(event.title):/^(Gigantamax .+|Dynamax .+) Max Battle Day$/.exec(event.title);
     featured=name(m?.[1]);
     if(!featured||/[,&]|\band\b/i.test(featured))continue;
     kind='Max';
    }
    const id=[kind,featured,start,end].join('|');
    // Only this exact community-listed January session has a reviewed tier.
    // Do not infer tiers from a generic Max Battle Day title or stale timing.
    const toxtricity=category==='Max Battles'&&event.title==='Gigantamax Toxtricity Max Battle Day'&&
     [toxtricityCommunityURL,toxtricityCommunityAlias].includes(url)&&
     start===time('2027-01-23T14:00',true)&&end===time('2027-01-23T17:00',true);
    const shiny=toxtricity||reviewedMaxMonday(category,event,featured,url,start,end)||((kind==='Standard'||kind==='Mega')&&feedConfirmsShiny(event.details,featured));
    // If duplicate sources disagree, suppress the unconfirmed timed badge.
    const previous=rows.get(id);
    if(toxtricity){
     rows.set(id,{id,name:featured,kind,tier:'6',start,end,url:toxtricityCommunityURL,shiny:true,special:true,community:true,battleMode:'max-community-day'});
    }else if(previous?.battleMode!=='max-community-day'){
     rows.set(id,previous?{...previous,shiny:previous.shiny&&shiny}:{id,name:featured,kind,tier,start,end,url,shiny});
    }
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
  const fresh=freshRows(snapshot,now);
  const rows=fresh.filter(r=>inWindow(r,now,filter)&&!r.group&&name(r.name)&&source(r.url)&&!duplicatesOfficialLineup(r));
  const current=[...rows,...rotations(now,filter,snapshot)].filter(r=>r.start<=now);
  const fallback=reviewedLookahead.filter(r=>r.scheduleFallback&&inWindow(r,now,filter)&&r.start<=now&&
   !current.some(f=>f.kind===r.kind&&f.end>r.start&&f.start<r.end&&
     (f.group===true?f.names.includes(r.name):f.name===r.name)))
   .map(r=>({...r,reviewedFallback:true}));
  return [...rows,...fallback].sort((a,b)=>Number(b.start<=now)-Number(a.start<=now)||a.start-b.start||a.name.localeCompare(b.name));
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
  id:'champions-3star-2026',title:'Pokémon Champions Celebration',kind:'Standard',tier:'3',shiny:true,hundoFloor:10,
  start:time('2026-12-08T10:00',true),end:time('2026-12-14T20:00',true),
  url:'https://pokemongo.com/news/pokemon-champions-celebration-event-2026',
  names:['Raichu','Garchomp','Rillaboom']
 },{
  id:'clone-raid-day-armored-mewtwo-2026',title:'Clone Special Raid Day',kind:'Standard',tier:'5',hundoFloor:10,
  start:time('2026-12-19T14:00',true),end:time('2026-12-19T17:00',true),
  url:'https://pokemongo.com/news/clone-special-raid-day-2026',
  names:['Armored Mewtwo'],shinyUnavailable:true,featuredAttack:'Psystrike'
 },{
  id:'winter-holiday-3star-2026',title:'Winter Holiday',kind:'Standard',tier:'3',shiny:true,hundoFloor:10,
  start:time('2026-12-22T10:00',true),end:time('2026-12-28T20:00',true),
  url:'https://pokemongo.com/news/winter-holiday-2026',
  names:['Sudowoodo (Holiday)','Tangrowth (Holiday)','Charjabug (Holiday)','Clodsire (Holiday)']
 },{
  id:'winter-holiday-1star-2026',title:'Winter Holiday',kind:'Standard',tier:'1',shiny:true,hundoFloor:10,
  start:time('2026-12-22T10:00',true),end:time('2026-12-28T20:00',true),
  url:'https://pokemongo.com/news/winter-holiday-2026',
  names:['Dedenne (Holiday)','Wooloo (Holiday)','Rolycoly']
 },{
  // https://pokemongo.com/news/new-years-2027 announces these exact 1★ costumes.
  id:'new-years-1star-2027',title:'New Year’s 2027',kind:'Standard',tier:'1',shiny:true,hundoFloor:10,
  start:time('2026-12-29T10:00',true),end:time('2027-01-04T20:00',true),
  url:'https://pokemongo.com/news/new-years-2027',
  names:['Pikachu (Party Top Hat)','Jigglypuff (Ribbon)','Hoothoot (New Year’s Outfit)']
 },{
  // Official Gone Fishing announcement: both three-star raid encounters can be shiny.
  id:'gone-fishing-3star-2027',title:'Gone Fishing',kind:'Standard',tier:'3',shiny:true,hundoFloor:10,
  start:time('2027-01-19T10:00',true),end:time('2027-01-25T20:00',true),
  url:'https://www.pokemongo.com/news/gone-fishing-2027',
  names:['Pyukumuku','Dondozo']
 },{
  // Brisbane is in Asia-Pacific; the official event assigns this exact form locally.
  // Keep the one-star shiny debut in Schedule, outside the 3★+ pass lookahead.
  id:'gone-fishing-asia-pacific-1star-2027',title:'Gone Fishing · Asia-Pacific',kind:'Standard',tier:'1',shiny:true,hundoFloor:10,
  start:time('2027-01-19T10:00',true),end:time('2027-01-25T20:00',true),
  url:'https://www.pokemongo.com/news/gone-fishing-2027',
  names:['Tatsugiri (Stretchy)']
 }];
 // Alternate names used for these exact outfits, not for ordinary encounters.
 const winterFeedAliases=new Map([
  ['Holiday Attire Dedenne','Dedenne (Holiday)'],['Holiday Wooloo','Wooloo (Holiday)'],
  ['Winter Attire Charjabug','Charjabug (Holiday)'],['Winter Attire Clodsire','Clodsire (Holiday)'],
  ['Winter Attire Sudowoodo','Sudowoodo (Holiday)'],['Winter Attire Tangrowth','Tangrowth (Holiday)']
 ]);
 const newYearFeedAliases=new Map([
  ['Party Top Hat Pikachu','Pikachu (Party Top Hat)'],
  ['Pikachu wearing a party top hat','Pikachu (Party Top Hat)'],
  ['Ribbon Jigglypuff','Jigglypuff (Ribbon)'],
  ['Jigglypuff wearing a ribbon','Jigglypuff (Ribbon)'],
  ['New Years Hat Hoothoot','Hoothoot (New Year’s Outfit)'],
  ["New Year's Hat Hoothoot",'Hoothoot (New Year’s Outfit)'],
  ["Hoothoot wearing a New Year's outfit",'Hoothoot (New Year’s Outfit)'],
  ['Hoothoot wearing a New Year’s outfit','Hoothoot (New Year’s Outfit)']
 ]);
 const newYearCommunitySource='https://www.pokevagos.com/pogo?lang=en&tab=raids';
 const newYearCommunityNames=['Mr. Mime (Galarian)','Aggron','Avalugg (Hisuian)'];
 const newYearCommunityAliases=new Map([['Galarian Mr. Mime','Mr. Mime (Galarian)'],['Hisuian Avalugg','Avalugg (Hisuian)']]);
 // PokéVagos's directly opened Leek Duck-derived listing and independent
 // Silph Road community report corroborate this exact New Year window.
 // Not a publisher announcement or a live Gym guarantee.
 const communityTimedLineups=[{
  id:'new-years-community-3star-2027',title:'New Year’s 2027 · community listing',kind:'Standard',tier:'3',
  community:true,communityShiny:true,shiny:true,
  start:time('2026-12-30T06:00',true),end:time('2027-01-04T20:00',true),
  url:newYearCommunitySource,names:newYearCommunityNames
 }];
 const goneFishingTatsugiriAliases=new Set(['Tatsugiri',...['Curly','Droopy','Stretchy'].flatMap(form=>[
  'Tatsugiri ('+form+')','Tatsugiri ('+form+' Form)',form+' Form Tatsugiri',form+' Tatsugiri'
 ])]);
 function duplicatesOfficialLineup(row){
  return [...officialTimedLineups,...communityTimedLineups].some(lineup=>{
   if(lineup.kind!==row.kind||lineup.tier!==row.tier||lineup.start!==row.start||lineup.end!==row.end)return false;
   if(lineup.url==='https://pokemongo.com/news/winter-holiday-2026')return lineup.names.includes(winterFeedAliases.get(row.name)||row.name);
   if(lineup.id==='new-years-1star-2027'&&row.url==='https://leekduck.com/events/new-years-2027/')return lineup.names.includes(newYearFeedAliases.get(row.name)||row.name);
   if(lineup.id==='new-years-community-3star-2027'&&row.url==='https://leekduck.com/events/new-years-2027/')return lineup.names.includes(newYearCommunityAliases.get(row.name)||row.name);
   if(lineup.id==='gone-fishing-3star-2027'&&row.url==='https://leekduck.com/events/gone-fishing-2027/')return lineup.names.includes(row.name);
   // The feed can contain all regional forms. The Brisbane schedule shows only the Asia-Pacific form.
   if(lineup.id==='gone-fishing-asia-pacific-1star-2027'&&row.url==='https://leekduck.com/events/gone-fishing-2027/')return goneFishingTatsugiriAliases.has(row.name);
   return false;
  });
 }
 function eventLineups(now,filter){
  return [...officialTimedLineups,...communityTimedLineups].filter(r=>r.end>now&&r.start<now+14*day&&(!filter||r.kind===filter))
   .map(r=>({...r,names:[...r.names]}));
 }
 // Reviewed exact-form fallbacks. Community pools are not a promise of local availability.
 const ld='https://leekduck.com/events/';
 const go='https://pokemongo.com/news/';
 const winterSource='https://nintendowire.com/guides/pokemon-go/season-of-daydream-destinations/winter-holiday/';
 const newYearMaxSource='https://nintendowire.com/guides/pokemon-go/season-of-daydream-destinations/new-years-2027/';
 const newYearMaxCPSource='https://snacknap.com/max-battles';
 const communityMax3=['Electabuzz','Magmar','Hitmonlee','Hitmonchan','Chansey','Hitmontop','Sableye','Beldum','Cryogonal','Deino','Passimian','Drampa','Falinks'];
 // Both dated community guides list these 13 Tier 3 species. This is a
 // potential local pool only; conflicting Tier 5/6 listings are deliberately excluded.
 const windowRow=(name,kind,tier,start,end,url,extra={})=>({id:[kind,name,start].join('|'),name,kind,tier,start:time(start,true),end:time(end,true),url,...extra});
 const reviewedLookahead=[
  windowRow('Lugia','Standard','5','2026-12-23T06:00','2026-12-29T22:00',ld+'lugia-in-5-star-raid-battles-december-2026/',{hundoFloor:10,shiny:true,priority:2}),
  windowRow('Mega Glalie','Mega','','2026-12-23T06:00','2026-12-29T22:00',ld+'mega-glalie-in-mega-raids-december-2026/',{hundoFloor:10,shiny:true}),
  windowRow('Shadow Dialga','Shadow','5','2026-12-02T06:00','2027-01-05T22:00',shadowDialgaRotation,{shiny:true,rotation:true,priority:2,hundoFloor:6}),
  ...['Tornadus','Thundurus','Landorus'].map(n=>windowRow(n+' (Therian)','Standard','5','2026-12-30T06:00','2027-01-05T22:00',ld+'tornadus-thundurus-landorus-therian-formes-in-5-star-raid-battles-december-2026/',{shiny:true,rotation:true,priority:2,hundoFloor:10,scheduleFallback:true})),
  windowRow('Mega Falinks','Mega','','2026-12-30T06:00','2027-01-05T22:00',ld+'mega-falinks-in-mega-raids-december-2026/',{hundoFloor:10,shiny:true,scheduleFallback:true}),
  windowRow('Mega Latios','Mega','','2027-01-06T06:00','2027-01-12T22:00',ld+'mega-latios-in-mega-raids-january-2027/',{hundoFloor:10,shiny:true,priority:2}),
  windowRow('Mega Latias','Mega','','2027-01-13T06:00','2027-01-19T22:00',ld+'mega-latias-in-mega-raids-january-2027/',{hundoFloor:10,shiny:true,priority:2}),
  // Official January graphics confirm these five Shiny-eligible rotations.
  ...['Raikou','Entei','Suicune'].map(n=>windowRow(n,'Standard','5','2027-01-20T06:00','2027-01-26T22:00',ld+'raikou-entei-suicune-in-5-star-raid-battles-january-2027/',{hundoFloor:10,shiny:true,priority:2,rotation:true})),
  windowRow('Reshiram','Standard','5','2027-01-27T06:00','2027-02-02T22:00',ld+'reshiram-in-5-star-raid-battles-january-2027/',{hundoFloor:10,shiny:true,priority:2,rotation:true}),
  windowRow('Mega Steelix','Mega','','2027-01-27T06:00','2027-02-02T22:00',ld+'mega-steelix-in-mega-raids-january-2027/',{hundoFloor:10,shiny:true,rotation:true}),
  windowRow('Mega Mawile','Mega','','2027-01-20T06:00','2027-01-26T22:00',ld+'mega-mawile-in-mega-raids-january-2027/',{hundoFloor:10,shiny:true,rotation:true}),
  windowRow('Mega Froslass','Mega','','2027-01-09T14:00','2027-01-09T17:00',go+'froslass-super-mega-raid-day-2027',{shiny:true,boosted:true,priority:4,special:true,battleMode:'super-mega'}),
  windowRow('Shadow Palkia','Shadow','5',shadowPalkiaStart,shadowPalkiaEnd,shadowPalkiaRotation,{rotation:true,priority:2,shiny:true,hundoFloor:6}),
  windowRow('Gigantamax Inteleon','Max','6','2027-01-17T14:00','2027-01-17T17:00',ld+'gigantamax-inteleon-max-battle-day-makeup/',{shiny:true,priority:4,special:true,battleMode:'max-makeup'}),
  ...shadowDecemberNames.map(n=>windowRow(n,'Shadow','3',shadowDecemberStart,shadowDecemberEnd,shadowDecemberSource,{rotation:true,community:true,shiny:true})),
  ...communityMax3.map(n=>windowRow('Dynamax '+n,'Max','3','2026-12-22T10:00','2026-12-28T20:00',winterSource,{rotation:true,community:true,shiny:true,priority:['Chansey','Beldum'].includes(n)?2:0})),
  ...communityMax3.map(n=>windowRow('Dynamax '+n,'Max','3','2026-12-29T10:00','2027-01-04T20:00',newYearMaxSource,{rotation:true,community:true,shiny:true,priority:['Chansey','Beldum'].includes(n)?2:0}))
 ];
 const therianRaidHourNames=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
 const therianRaidHour={title:'Therian trio Raid Hour',
  start:time('2026-12-30T18:00',true),end:time('2026-12-30T19:00',true),
  url:ld+'raidhour20261230/',note:'Features Therian Forme Tornadus, Thundurus and Landorus.'};
 const lookaheadHours={
  Lugia:['2026-12-23T18:00','2026-12-23T19:00',ld+'raidhour20261223/'],
  'Mega Latios':['2027-01-06T18:00','2027-01-06T19:00',ld+'raidhour20270106/'],
  'Mega Latias':['2027-01-13T18:00','2027-01-13T19:00',ld+'raidhour20270113/'],
  ...Object.fromEntries(['Raikou','Entei','Suicune'].map(n=>[n,['2027-01-20T18:00','2027-01-20T19:00',ld+'raidhour20270120/','Raikou, Entei and Suicune Raid Hour']])),
  Reshiram:['2027-01-27T18:00','2027-01-27T19:00',ld+'raidhour20270127/']
 };
 function lookaheadSession(row,now){
  if(row.special&&row.end>now)return {title:row.name+(row.kind==='Max'?' Max Battle Day':' Super Mega Raid Day'),start:row.start,end:row.end,url:row.url};
  if(row.kind==='Standard'&&therianRaidHourNames.includes(row.name)&&
     therianRaidHour.end>now&&row.start<=therianRaidHour.start&&row.end>=therianRaidHour.end)return {...therianRaidHour};
  if(!Object.hasOwn(lookaheadHours,row.name))return null;
  const [a,b,url,title]=lookaheadHours[row.name],start=time(a,true),end=time(b,true);
  return end>now&&row.start<=start&&row.end>=end?{title:title||row.name+' Raid Hour',start,end,url}:null;
 }
 function lookahead(snapshot,now,{week=0,goal='shiny',resource='all',inteleonWindow}={}){
  if(!Number.isFinite(now)||![0,1].includes(week)||!['shiny','hundo','shundo'].includes(goal)||!['all','raid','max'].includes(resource))return [];
  const from=now+week*7*day,to=from+7*day;
  const published=[
   ...eventLineups(now,'').flatMap(r=>r.names.map(n=>({...r,name:n}))),
   ...visible(snapshot,now,'').map(r=>({...r,shiny:hasShiny(r),rotation:r.kind==='Shadow'})),
   ...rotations(now,'',snapshot).flatMap(r=>r.names.map(n=>({...r,name:n,shiny:rotationMemberShiny(r,n),rotation:true})))
  ];
  const matching=r=>(r.kind==='Mega'||Number(r.tier)>=3)&&r.start<to&&r.end>from&&
   (resource==='all'||(r.kind==='Max')===(resource==='max'));
  // The app supplies its existing regional News window (null outside eligibility).
  // Omitted means the historical Brisbane baseline for offline module consumers.
  const regionalReviewed=reviewedLookahead.flatMap(r=>{
   if(r.battleMode!=='max-makeup'||inteleonWindow===undefined)return [r];
   if(!inteleonWindow||!Number.isFinite(inteleonWindow.start)||!Number.isFinite(inteleonWindow.end)||inteleonWindow.end<=inteleonWindow.start)return [];
   return [{...r,start:inteleonWindow.start,end:inteleonWindow.end,regionalLocal:true}];
  });
  const makeupAlias=r=>r.kind==='Max'&&r.name==='Gigantamax Inteleon'&&Math.abs(r.start-time('2027-01-17T14:00',true))<3*day&&
   /^https:\/\/(?:www\.)?leekduck\.com\/events\/gigantamax-inteleon-max-battle-day-makeup\/?$/.test(r.url);
  const groups=new Map();
  for(const r of [...regionalReviewed,...published.filter(r=>!makeupAlias(r))].filter(matching)){
   const group=[r.kind,r.name,r.special?'event':'rotation'].join('|'),rows=groups.get(group)||[];
   // Reviewed sources win overlapping reports; a separately scheduled return
   // is a separate card, even when both windows fall in the same week.
   if(rows.some(old=>old.start<r.end&&r.start<old.end))continue;
   rows.push({...r,key:[group,r.start,r.end].join('|')});
   groups.set(group,rows);
  }
  return [...groups.values()].flat().filter(r=>goal==='hundo'||(r.shiny===true&&!r.shinyUnavailable)).map(r=>{
   const session=lookaheadSession(r,now);
   return {...r,session:session&&session.start<to&&session.end>from?session:null,
    cp:r.kind==='Max'?lookaheadMaxCP(r.name,r.kind):catchCP(r.name,r.kind)};
  }).filter(r=>goal!=='shundo'||lookaheadShundoOdds(r)).sort((a,b)=>(b.priority||0)-(a.priority||0)||Number(b.start<=from)-Number(a.start<=from)||a.start-b.start||a.name.localeCompare(b.name));
 }
 // Reusable exact Level 20 Max catch reference, separate from rotation dates.
 const maxCatchReference={
  // January Max Monday reference: typical L20 CP, conditional encounter floor only.
  'Dynamax Roggenrola':{normal:688,level:20,floor:10,source:'https://db.pokemongohub.net/pokemon/524-Dynamax'},
  'Dynamax Slowpoke':{normal:700,level:20,floor:10,source:'https://www.dittobase.com/pokemon-go/pokedex/slowpoke-dynamax/cp-iv-chart'},
  'Dynamax Mareanie':{normal:555,level:20,floor:10,source:'https://snacknap.com/events/1661/dynamax-mareanie-in-max-battles-january-2027'},
  'Dynamax Trapinch':{normal:728,level:20,floor:10,source:'https://db.pokemongohub.net/pokemon/328-Dynamax'},
  ...Object.fromEntries(Object.entries({Cryogonal:[1524,1598],Sableye:[789,843],Hitmontop:[1166,1232],Falinks:[1278,1347],Magmar:[1298,1367],Drampa:[1588,1665],Deino:[560,606],Hitmonlee:[1399,1472],Electabuzz:[1265,1333],Passimian:[1654,1733],Hitmonchan:[1263,1332]}).map(([n,[minimum,normal]])=>['Dynamax '+n,{normal,minimum,level:20,source:newYearMaxCPSource}])),
  'Dynamax Beldum':{normal:558,level:20,source:'https://db.pokemongohub.net/pokemon/374-Dynamax/iv-chart'},
  'Dynamax Chansey':{normal:717,level:20,source:'https://db.pokemongohub.net/pokemon/113-Dynamax/iv-chart'},
  'Gigantamax Toxtricity':{normal:1486,level:20,source:'https://db.pokemongohub.net/pokemon/849-Gigantamax'},
  'Gigantamax Inteleon':{normal:1693,minimum:1614,level:20,floor:10,source:'https://db.pokemongohub.net/pokemon/818-Gigantamax'}
 };
 function lookaheadMaxCP(name,kind){
  return kind==='Max'&&Object.hasOwn(maxCatchReference,name)?{...maxCatchReference[name]}:null;
 }
 function maxMondayGuide(event){
  if(!event||event.weekendLocal!==true||event.timeZone!=='Australia/Brisbane'||event.claimOnly)return null;
  const boss=String(event.title).replace(/ during Max Monday$/,'');
  if(!reviewedMaxMonday(event.category,{title:event.title,is_local_time:true},boss,event.url,event.start,event.end))return null;
  const cp=lookaheadMaxCP(boss,'Max');
  if(!cp)return null;
  return {pokemon:boss,bullets:[
   'Additional Power Spots are active and refresh more frequently.',
   'Shiny possible; exact shiny rate is unconfirmed.',
   '100% IV CP: '+cp.normal.toLocaleString('en-AU')+' at the usual level 20 Max catch. No weather-boosted catch CP.',
   'Weak to: '+weak(boss).join(', ')+'.',
   'Hundo odds: 1 in 216 if the usual 10/10/10 IV floor applies. Event-specific odds are unconfirmed.',
   ...(boss==='Dynamax Roggenrola'?['Budget prep: evolve Roggenrola to Boldore for 50 Candy. An eligible traded Boldore can waive the usual 200-Candy Gigalith evolution.']:[])
  ],...(boss==='Dynamax Roggenrola'?{
   note:'Dynamax Gigalith can use Mud-Slap for Ground-type Max Quake. This is an optional Ground attacker for Toxtricity’s double weakness; January 23 is community-listed, not officially confirmed. Check the trade evolution icon, reappraise after trading and train Max Moves afterwards.',
   links:[{label:'Trade Evolution details',url:'https://pokemongo.com/news/trade-evolution'},{label:'Dynamax Gigalith move reference',url:'https://db.pokemongohub.net/pokemon/526-Dynamax'}]
  }:boss==='Dynamax Slowpoke'?{
   note:'Optional two-mode build: catch standard Dynamax Slowpoke, then choose Slowbro rather than Slowking. Gone Fishing (19–25 Jan) offers Slowbro Mega Energy from free Field Research; task amounts are unannounced. Use Max Battles and Mega Evolution separately: a Max Pokémon cannot Dynamax while Mega Evolved.',
   links:[{label:'Gone Fishing Field Research',url:'https://pokemongo.com/news/gone-fishing-2027'},{label:'Official Max and Mega rules',url:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1211-what-are-max-pokemon/'}]
  }:{})};
 }
 function lookaheadEntryHint(row){
  if(row.battleMode==='super-mega'&&row.kind==='Mega')return 'Remote Raid Pass + Link Charges (Item Bag → Link Holder). In person: free pass first if held. Team shield raid.';
  if(row.battleMode==='max-community-day'&&row.kind==='Max')return 'Amped or Low Key form revealed after the battle. Max Particles locally; remote joins, where eligible, also need a Remote Raid Pass.';
  if(row.battleMode==='max-makeup'&&row.kind==='Max')return (row.regionalLocal?'Local event: 2–5 pm. ':'')+'Max Particles locally; remote joins, where eligible, also need a Remote Raid Pass.';
  return '';
 }
 // General resource rules are independent of bonus announcements and do not
 // imply a specific event changes storage capacity or that a trade is free.
 function maxResourceGuide(){return [
  {label:'Particle budget',text:'Normally collect up to 800 Max Particles per day and carry up to 1,500. An event collection limit is not the same as the carry limit. Training Max Moves also spends particles and Candy.',source:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1213-collecting-max-particles-and-dynamaxing-or-gigantamaxing-pokemon/'},
  {label:'Local versus remote',text:'Max Particles are spent on a successful battle. Remote entry also uses a Remote Raid Pass once the battle starts; if you lose, retry the same boss at the same Power Spot without another pass. Remote battles miss the in-person bonus rewards.',source:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1176-joining-battles-remotely/'},
  {label:'Trade before training',text:'Gigantamax trades always count as Special Trades. Trading any Max Pokémon resets trained Max Move levels. Trade eligible untrained spares first, reappraise after trading and keep at least one Max Pokémon in storage.',source:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1211-what-are-max-pokemon/'}
 ];}
 function lookaheadEventBonuses(row){
  if(row.kind==='Mega'&&row.battleMode==='super-mega'&&row.name==='Mega Froslass')return {
   source:'https://pokemongo.com/news/froslass-super-mega-raid-day-2027',
   bullets:[
    'Spin Gym Photo Discs for up to 6 free Raid Passes, or up to 14 total with the event ticket.',
    'Free timed research offers a Premium Battle Pass and Houndoom. Claim rewards before the event ends.',
    'Remote raid limit: 20 from 9 Jan, 10 am to 10 Jan, 2 pm AEST.',
    'Froslass caught in the event starts with Mega Level 1 unlocked. Reach Max Mega Level first and use Froslass Mega Energy to reach Super Max.'
   ]};
  // Community details are useful for preparation but not a publisher confirmation.
  if(row.kind==='Max'&&row.battleMode==='max-community-day'&&row.name==='Gigantamax Toxtricity'&&row.community===true&&
     row.url===toxtricityCommunityURL&&row.start===time('2027-01-23T14:00',true)&&row.end===time('2027-01-23T17:00',true))return {
   source:toxtricityCommunityURL,community:true,
   prepGoSearch:'dynamax&!gigantamax&@1ground',
   prepLinks:[
    {label:'Official Max Move rules',url:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1211-what-are-max-pokemon/'},
    {label:'Dynamax Excadrill move reference',url:'https://db.pokemongohub.net/pokemon/530-Dynamax'},
    {label:'Official Fast TM Max rules',url:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1213-collecting-max-particles-and-dynamaxing-or-gigantamaxing-pokemon/'},
    {label:'Community Max Move level reference',url:'https://bulbapedia.bulbagarden.net/wiki/Max_Move_(GO)'}
   ],
   bullets:[
    'Community-listed plans, not yet confirmed by Pokémon GO. Check again closer to the event.',
    'Listed free bonuses include 8× Max Particles at Power Spots, a 1,600 collection limit, extra spots and faster refreshes.',
    'Listed exploration bonuses: twice the particles at one-quarter distance, midnight–5 pm local. Collect available Nearby particles first.',
    'Listed: up to 3 Special Trades and a remote raid limit of 20, from 23 Jan at 10 am to 24 Jan at 2 pm AEST.',
    'Optional ticket research is listed separately. Individual tasks are not confirmed; do not rely on those rewards when budgeting particles.',
    'Prepare with a Ground attacker you already own: Dynamax Excadrill with Mud Shot or Mud-Slap gives Ground-type Max Quake against Toxtricity’s double weakness. If needed, the 4 Jan Roggenrola Max Monday offers a route to Dynamax Gigalith with Mud-Slap.',
    'Already trained an ordinary Dynamax counter? Check its Fast Attack and Max Attack before spending. An eligible Ground Fast Attack can change its Max Attack to Max Quake via a Fast TM; community references report retained Max Move levels. Confirm the result in GO. Fixed Gigantamax attacks do not change this way. If you already have Max Quake, keep it.',
    'Check that your Pokémon is Max-capable and confirm its Max Attack before training. Normal non-Max versions cannot enter. Coordinate Guard/Spirit with teammates; wait for the official event details before spending heavily.'
   ]};
  if(row.kind!=='Max'||row.battleMode!=='max-makeup'||row.name!=='Gigantamax Inteleon')return null;
  return {source:'https://pokemongo.com/news/gmax-inteleon-returns',
   bullets:[
    'During the event: every active Power Spot hosts Gigantamax; more spots and faster refreshes. 8× Max Particles; collection limit 1,600.',
    'Midnight–5 pm local time: double exploration particles at quarter distance. Claim available Nearby particles first.',
    'Up to 3 Special Trades that day.',
    'Remote Raid limit: 20 from 10 am to 7 pm AEST on 17 Jan (separate from the local battle window).',
    'No new event tickets are sold. Affected original ticket buyers automatically get their previous ticket benefits and Timed Research.',
    'Typical level 20 Max catch: 1,614–1,693 CP, with a 10/10/10 IV floor. Makeup-specific IV odds are not confirmed.'
   ]};
 }
 // Explicit reviewed encounter floors only; no inference from CP or shiny boosts.
 function lookaheadHundoOdds(row){
  if(!row||row.special||communityLookahead(row)||row.kind==='Max'||!Number.isInteger(row.hundoFloor))return null;
  // A cached/feed-supplied number or known catch CP alone is not evidence
  // of the floor for this window. Match an explicitly reviewed exact row.
  const matches=r=>r.kind===row.kind&&r.tier===row.tier&&r.start===row.start&&r.end===row.end&&r.url===row.url&&r.hundoFloor===row.hundoFloor&&!r.special&&!communityLookahead(r);
  if(!reviewedLookahead.some(r=>r.name===row.name&&matches(r))&&!officialTimedLineups.some(r=>r.names.includes(row.name)&&matches(r)))return null;
  if(row.kind==='Shadow'&&(!row.cp?.source||row.hundoFloor!==row.cp.floor))return null;
  if(!['Standard','Mega','Shadow'].includes(row.kind)||![6,10].includes(row.hundoFloor))return null;
  return {denominator:(16-row.hundoFloor)**3,floor:row.hundoFloor,
   source:row.kind==='Shadow'?row.cp.source:'https://pokemongohub.net/post/featured/researching-iv-mechanics-distribution-pokemon-go/'};
 }
 // Separate informational probability; never substitute for a natural Shadow hundo.
 // Each IV must be 13–15 before purification adds two, capped at 15.
 // https://db.pokemongohub.net/tools/hundo-odds
 function lookaheadPurifiableHundo(row){
  const odds=lookaheadHundoOdds(row);
  if(row?.kind!=='Shadow'||!odds||odds.floor!==6)return null;
  return {favorable:27,total:odds.denominator,probability:27/odds.denominator,minimumIV:13,
   source:'https://db.pokemongohub.net/tools/hundo-odds',help:'https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1193-shadow-pokemon-purified-pokemon/'};
 }
 // The callout must not present uncertain community listings as an official
 // rate or boost. Keep lesser-known targets available as a fallback.
 function communityLookahead(row){return !!(row.community||row.communityShiny||row.battleMode==='max-community-day');}
 function exactReviewedLookahead(row){
  if(communityLookahead(row))return null;
  return reviewedLookahead.find(r=>r.name===row.name&&r.kind===row.kind&&r.url===row.url&&
   (r.start===row.start&&r.end===row.end||r.battleMode==='max-makeup'&&row.battleMode==='max-makeup'&&row.regionalLocal===true&&row.end-row.start===3*3600000&&row.start>=r.start-4*3600000&&row.start<=r.start+2*3600000))||null;
 }
 function verifiedLookaheadShinyBoost(row){
  const reference=exactReviewedLookahead(row);
  return !!(reference?.shiny&&reference.boosted&&row.shiny===true&&row.boosted===true&&!row.shinyUnavailable);
 }
 function lookaheadShinyLabel(row){
  if(row.shinyUnavailable)return 'Shiny unavailable';
  if(communityLookahead(row))return row.shiny===true?'Community-listed shiny possible':'Shiny not confirmed';
  return verifiedLookaheadShinyBoost(row)?'Boosted shiny chance':row.shiny===true?'Shiny possible':'Shiny not confirmed';
 }
 function lookaheadSuggestion(rows,goal,resource){
  const eligible=rows.filter(r=>(r.kind==='Max'?'max':'raid')===resource&&!r.owned&&(goal!=='shiny'||(!r.shinyUnavailable&&r.shiny!==false)));
  if(goal==='shundo'){
   return eligible.filter(r=>lookaheadShundoOdds(r)).sort((a,b)=>lookaheadShundoOdds(a).denominator-lookaheadShundoOdds(b).denominator)[0]||null;
  }
  if(goal==='hundo'){
   const ranked=eligible.filter(r=>lookaheadHundoOdds(r)).sort((a,b)=>lookaheadHundoOdds(a).denominator-lookaheadHundoOdds(b).denominator);
   if(ranked.length)return ranked[0];
  }else if(goal==='shiny'){
   // Prefer verified event boosts, then the reviewed historical benchmark,
   // before an unquantified rotation. This ranks evidence, not guaranteed odds.
   const boosted=eligible.find(verifiedLookaheadShinyBoost);
   if(boosted)return boosted;
   const benchmark=eligible.find(r=>lookaheadShinyBenchmark(r));
   if(benchmark)return benchmark;
  }
  // With no comparable rate, put an exact reviewed listing before an
  // unconfirmed community listing, without claiming better odds.
  return eligible.find(exactReviewedLookahead)||eligible[0]||null;
 }
 // The next-window callout is a planning cue, not a ranking of unknown
 // encounter odds. Never duplicate a boss already listed for this window.
 function lookaheadNextArrival(current,following,goal,resource,now){
  if(!Number.isFinite(now)||!['shiny','hundo','shundo'].includes(goal)||!['raid','max'].includes(resource))return null;
  const identity=r=>[r.kind,r.name,!!r.special].join('|');
  const activeKeys=new Set(current.map(identity));
  const boundary=now+7*day;
  const arrivals=following.filter(r=>Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=boundary&&r.end>r.start&&!activeKeys.has(identity(r))&&(goal!=='shiny'||r.shiny===true&&!r.shinyUnavailable));
  const next=lookaheadSuggestion(arrivals,goal,resource);
  if(!next)return null;
  const first=lookaheadSuggestion(current,goal,resource);
  const rate=goal==='shundo'?lookaheadShundoOdds:goal==='hundo'?lookaheadHundoOdds:lookaheadShinyBenchmark;
  const earlier=rate(first),later=rate(next);
  // Compare only verified numerical denominators for the same hunt goal.
  // A "boosted" or community-listed target has no comparable numerical basis.
  const betterReviewedOdds=!!(earlier&&later&&later.denominator<earlier.denominator);
  return {target:next,betterReviewedOdds,...(betterReviewedOdds?{currentDenominator:earlier.denominator,nextDenominator:later.denominator}:{})};
 }
 function lookaheadShinyBenchmark(row){
  if(!row||row.kind!=='Standard'||String(row.tier)!=='5'||row.shiny!==true||row.special||row.boosted||communityLookahead(row)||row.shinyUnavailable)return null;
  if(!reviewedLookahead.some(r=>r.kind==='Standard'&&r.tier==='5'&&r.name===row.name&&r.start===row.start&&r.end===row.end&&r.url===row.url&&r.shiny&&!r.special&&!r.boosted&&!r.community))return null;
  return {denominator:20,source:'https://www.reddit.com/r/TheSilphRoad/comments/btum0y/cresselia_shiny_rate/'};
 }
 // A conditional combined estimate, not a measured Shundo rate. Both
 // sources must describe the exact same reviewed regular five-star window.
 function lookaheadShundoOdds(row){
  const shiny=lookaheadShinyBenchmark(row),hundo=lookaheadHundoOdds(row);
  if(!shiny||!hundo)return null;
  const denominator=shiny.denominator*hundo.denominator;
  return Number.isSafeInteger(denominator)?{denominator,shiny,hundo,source:shiny.source,ivSource:hundo.source}:null;
 }
 // Project independent encounter outcomes only from an existing reviewed
 // numerical basis. A shiny boost, CP value or a community listing alone
 // never establishes the denominator. This is not pass or catch-success odds.
 function lookaheadEncounterChances(row,goal){
  const basis=goal==='shiny'?lookaheadShinyBenchmark(row):goal==='hundo'?lookaheadHundoOdds(row):goal==='shundo'?lookaheadShundoOdds(row):null;
  if(!basis||!Number.isSafeInteger(basis.denominator)||basis.denominator<2)return null;
  const denominator=basis.denominator;
  const logMiss=Math.log1p(-1/denominator);
  // Minimum independent encounters for at least an even chance. This
  // is a planning benchmark, not a pass target or guarantee.
  const medianEncounters=Math.ceil(Math.log(.5)/logMiss);
  return {denominator,goal,source:basis.source,medianEncounters,values:[5,10,20].map(encounters=>({
   encounters,probability:-Math.expm1(encounters*logMiss)
  }))};
 }
 function lookaheadReason(row,goal){
  if(goal==='shundo'){
   const odds=lookaheadShundoOdds(row);
   return odds?'~1 in '+odds.denominator.toLocaleString('en-AU')+' if independent':'Shundo odds unverified';
  }
  if(communityLookahead(row))return goal==='hundo'?'Community-listed · hundo odds unverified':row.shiny===true&&!row.shinyUnavailable?'Community-listed · shiny possible':'Community-listed · shiny unverified';
  if(goal==='hundo'){
   if(row.kind==='Max'&&row.name==='Gigantamax Inteleon'&&row.battleMode==='max-makeup'&&exactReviewedLookahead(row)&&row.cp?.floor===10&&row.cp?.source===maxCatchReference['Gigantamax Inteleon'].source)return '1 in 216 if usual Max IV floor applies';
   const odds=lookaheadHundoOdds(row);
   return odds?'1 in '+odds.denominator.toLocaleString('en-AU')+' per encounter · usual IV floor':'Featured target · hundo odds unverified';
  }
  if(lookaheadShinyBenchmark(row))return '~1 in 20 · historical Legendary benchmark';
  return verifiedLookaheadShinyBoost(row)?'Boosted shiny chance':row.special?'Limited battle session':row.kind==='Max'?'Useful Max Battle target':row.tier==='5'?'Five-star target':'Featured rotation';
 }
 // Only exact status segments or legacy groups made entirely of known
 // status words count as form evidence. Never extract a positive marker
 // from descriptive notes such as "Not Shadow" or "No / Dynamax".
 function recordedBattleFlags(p){
  return new Set(String(p.flags??'').toLowerCase().split(/[,;|]/).flatMap(part=>{
   const tokens=part.trim().split(/[\s/]+/).filter(Boolean);
   return tokens.every(t=>/^(?:dynamax|gigantamax|shiny|shadow|lucky|purified|legendary|favourite|favorite)$/.test(t))?tokens:[];
  }));
 }
 function toxtricityGmaxForm(p,flags){
  const plain=value=>String(value??'').trim().toLowerCase().replace(/[()]/g,' ').replace(/\s+/g,' ').trim();
  const name=plain(p.name),form=plain(p.form);
  // Resolve only compatible exact Gigantamax Toxtricity labels.
  // Keep ordinary and Dynamax forms distinct, and reject conflicting labels.
  const toxLabel=value=>{
   const label=plain(value).replace(/ · /g,' ').replace(/\blowkey\b/g,'low key').replace(/\b(amped|low key) forme?\b/g,'$1');
   if(['','normal','standard','base','default'].includes(label))return {variant:'',mode:''};
   const match=/^(?:(gigantamax|dynamax) )?(amped|low key)$/.exec(label);
   const reversed=/^(amped|low key) (gigantamax|dynamax)$/.exec(label);
   if(reversed)return {variant:reversed[1],mode:reversed[2]};
   if(label==='gigantamax'||label==='dynamax')return {variant:'',mode:label};
   return match?{variant:match[2]||'',mode:match[1]||''}:null;
  };
  const toxNamed=/^(?:(.*?) )?toxtricity(?: (.*))?$/.exec(name);
  const toxName=toxNamed?toxLabel([toxNamed[1],toxNamed[2]].filter(Boolean).join(' ')):null;
  const toxForm=toxLabel(form);
  const toxGmax=toxName&&toxForm&&
   (!toxName.variant||!toxForm.variant||toxName.variant===toxForm.variant)&&
   ![toxName.mode,toxForm.mode].includes('dynamax')&&
   (flags.has('gigantamax')||(!flags.has('dynamax')&&[toxName.mode,toxForm.mode].includes('gigantamax')))&&
   !flags.has('shadow')&&!flags.has('purified');
  return toxGmax?(toxName.variant||toxForm.variant||''):null;
 }
 // Match My Pokémon's explicit Shiny marker, not words embedded in notes.
 function lookaheadShinyMarked(p){return String(p.flags||'').split(/[,;|]/).some(token=>token.trim().toLowerCase()==='shiny');}
 function lookaheadGoalRecorded(p,goal){
  const hundo=['atk','def','hp'].every(k=>typeof p[k]==='number'&&p[k]===15||typeof p[k]==='string'&&/^\d+$/.test(p[k].trim())&&Number(p[k])===15);
  const shiny=lookaheadShinyMarked(p);
  return goal==='shiny'?shiny:goal==='hundo'?hundo:goal==='shundo'&&hundo&&shiny;
 }
 function lookaheadFormProgress(row,collection,goal){
  if(row.kind!=='Max'||row.name!=='Gigantamax Toxtricity'||row.battleMode!=='max-community-day')return null;
  const recorded=new Set();
  for(const p of collection){
   const flags=recordedBattleFlags(p);
   const achieved=lookaheadGoalRecorded(p,goal);
   if(!achieved)continue;
   const form=toxtricityGmaxForm(p,flags);
   if(form!==null)recorded.add(form);
  }
  const forms=[['amped','Amped'],['low key','Low Key']].filter(([key])=>recorded.has(key)).map(([,label])=>label);
  return {forms,unknown:recorded.has(''),complete:forms.length===2};
 }
 function lookaheadOwned(row,p,goal){
  // The event reveals one of two forms after the win. Do not mark the mixed
  // target collected from an ambiguous species-only record.
  if(row.battleMode==='max-community-day')return false;
  const flags=recordedBattleFlags(p);
  const neat=s=>String(s??'').trim().toLowerCase().replace(/[()]/g,' ').replace(/\s+/g,' ').trim();
  // Match the base labels used by the Pokédex without treating an unknown
  // form as base. Only the explicit Therian/Incarnate aliases are accepted.
  const formAlias=s=>neat(s).replace(/^(therian|incarnate) forme?$/,'$1');
  const namedAlias=s=>neat(s).replace(/^galarian mr\. mime$/,'mr. mime galarian').replace(/^hisuian avalugg$/,'avalugg hisuian').replace(/^(therian|incarnate)(?: forme?)? (tornadus|thundurus|landorus)$/,'$2 $1').replace(/^(tornadus|thundurus|landorus) (therian|incarnate) forme?$/,'$1 $2');
  const actual=namedAlias(p.name),form=formAlias(p.form),normal=['','base','normal','standard','default'].includes(form);
  const actualNamedForm=/^(?:(tornadus|thundurus|landorus) (therian|incarnate)|mr\. mime galarian|avalugg hisuian)$/.test(actual);
  let exact=false;
  const target=namedAlias(row.cp?.encounter||row.name);
  if(row.kind==='Mega'&&!row.cp?.encounter)return false;
  if(row.kind==='Shadow')exact=flags.has('shadow')&&!['purified','dynamax','gigantamax'].some(f=>flags.has(f))&&actual===target.replace(/^shadow /,'')&&normal;
  else if(row.kind==='Max'){
   const mode=target.startsWith('gigantamax ')?'gigantamax':'dynamax';
   const species=target.replace(/^(?:gigantamax|dynamax) /,'');
   exact=!flags.has('shadow')&&!flags.has('purified')&&!flags.has(mode==='dynamax'?'gigantamax':'dynamax')&&((actual===species&&form===mode)||(actual===species&&normal&&flags.has(mode)&&!(mode==='dynamax'&&flags.has('gigantamax')))||(actual===target&&normal));
  }else{
   exact=!['shadow','purified','dynamax','gigantamax'].some(f=>flags.has(f))&&
    ((actual===target&&normal&&(!actualNamedForm||!form))||
     (form&&!normal&&(actual+' '+form===target||
      (actual===target&&actualNamedForm&&actual.endsWith(' '+form)))));
  }
  return !!exact&&(lookaheadGoalRecorded(p,goal));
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
  Mawile:{stats:[155,141,137],weather:['Cloudy','Snow']},
  Raikou:{stats:[241,195,207],weather:['Rainy']},
  Entei:{stats:[235,171,251],weather:['Sunny/Clear']},
  Suicune:{stats:[180,235,225],weather:['Rainy']},
  Reshiram:{stats:[275,211,205],weather:['Sunny/Clear','Windy']},
  Steelix:{stats:[148,272,181],weather:['Sunny/Clear','Snow']},
  // Exact event costume encounter CP / weather match the Leek Duck listing:
  // https://leekduck.com/events/new-years-2027/ (536/670, 413/517, 387/484).
  'Pikachu (Party Top Hat)':{stats:[112,96,111],weather:['Rainy']},
  'Jigglypuff (Ribbon)':{stats:[80,41,251],weather:['Partly Cloudy','Cloudy']},
  'Hoothoot (New Year’s Outfit)':{stats:[67,88,155],weather:['Partly Cloudy','Windy']},
  // Community rotation catch CP corroborated against exact GO base stats.
  'Mr. Mime (Galarian)':{stats:[183,169,137],weather:['Snow','Windy']},
  Aggron:{stats:[198,257,172],weather:['Snow','Partly Cloudy']},
  'Avalugg (Hisuian)':{stats:[214,238,216],weather:['Snow','Partly Cloudy']},
  // Exact standard forms: GO Hub CP references 771 and 977, cross-checked with the local GO dataset.
  Pyukumuku:{stats:[97,224,146],weather:['Rainy']},
  Dondozo:{stats:[176,178,312],weather:['Rainy']},
  'Tatsugiri (Stretchy)':{stats:[226,166,169],weather:['Windy','Rainy']},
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
 const megaEncounters={'Mega Slowbro':'Slowbro','Mega Gengar':'Gengar','Mega Glalie':'Glalie','Mega Falinks':'Falinks','Mega Froslass':'Froslass','Mega Latios':'Latios','Mega Latias':'Latias','Mega Mawile':'Mawile','Mega Steelix':'Steelix'};
 // Exact reviewed Shadow raid encounters, not purified or GO Rocket catches.
 const shadowCatchReference={
  'Shadow Dialga':{stats:[275,211,205],weather:['Snow','Windy'],floor:6,
   source:'https://db.pokemongohub.net/pokemon/483-Shadow/iv-chart'},
  'Shadow Palkia':{stats:[280,215,189],weather:['Rainy','Windy'],floor:6,source:'https://pokemongohub.net/post/guide/shadow-palkia-raid-guide/'},
  'Shadow Onix':{stats:[85,232,111],weather:['Partly Cloudy','Sunny/Clear'],floor:6,source:'https://pokemongohub.net/post/guide/onix-shadow-raid-guide/'},
  'Shadow Lapras':{stats:[165,174,277],weather:['Rainy','Snow'],floor:6,source:'https://pokemongohub.net/post/guide/shadow-lapras-raid-guide/'},
  'Shadow Stantler':{stats:[192,131,177],weather:['Partly Cloudy'],floor:6,source:'https://pokemongohub.net/post/guide/shadow-stantler-raid-guide/'}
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
 // Reviewed offline presets, not an assertion that these bosses are active.
 function maxBossPresets(){return Object.keys(weaknesses).filter(name=>/^(?:Dynamax|Gigantamax) /.test(name)).sort((a,b)=>a.localeCompare(b,'en-AU'))}
 // Net double weaknesses from the confirmed GO types of these exact forms.
 // Do not infer them for unknown forms or from a user's manual list.
 function doubleWeak(boss){
  switch(boss){
   case 'Ho-Oh':return ['Rock']; // Fire / Flying
   case 'Heatran':return ['Ground']; // Fire / Steel
   case 'Virizion':return ['Flying']; // Grass / Fighting
   case 'Garchomp':return ['Ice']; // Dragon / Ground
   case 'Landorus (Therian)':return ['Ice']; // Ground / Flying
   case 'Aggron':return ['Fighting','Ground'];
   case 'Avalugg (Hisuian)':return ['Fighting','Steel'];
   case 'Shadow Onix':return ['Water','Grass']; // Rock / Ground
   case 'Gigantamax Toxtricity':return ['Ground']; // Electric / Poison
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
 // Exact species-specific signature moves from confirmed Gigantamax forms
 // (GO Hub available G-Max list and linked move references, 30 Dec 2026).
 const signatures={
  venusaur:{name:'G-Max Vine Lash',type:'Grass',url:'https://db.pokemongohub.net/move/1045'},
  charizard:{name:'G-Max Wildfire',type:'Fire',url:'https://db.pokemongohub.net/move/1019'},
  blastoise:{name:'G-Max Cannonade',type:'Water',url:'https://db.pokemongohub.net/move/1046'},
  butterfree:{name:'G-Max Befuddle',type:'Bug',url:'https://db.pokemongohub.net/move/1020'},
  // Official debut: https://pokemongo.com/en/news/gigantamax-pikachu-max-battle-day-2026
  pikachu:{name:'G-Max Volt Crash',type:'Electric',url:'https://db.pokemongohub.net/move/1021'},
  meowth:{name:'G-Max Gold Rush',type:'Normal',url:'https://db.pokemongohub.net/move/1022'},
  machamp:{name:'G-Max Chi Strike',type:'Fighting',url:'https://db.pokemongohub.net/move/1023'},
  gengar:{name:'G-Max Terror',type:'Ghost',url:'https://db.pokemongohub.net/move/1024'},
  kingler:{name:'G-Max Foam Burst',type:'Water',url:'https://db.pokemongohub.net/move/1025'},
  lapras:{name:'G-Max Resonance',type:'Ice',url:'https://db.pokemongohub.net/move/1026'},
  snorlax:{name:'G-Max Replenish',type:'Normal',url:'https://db.pokemongohub.net/move/1028'},
  garbodor:{name:'G-Max Malodor',type:'Poison',url:'https://db.pokemongohub.net/move/1029'},
  melmetal:{name:'G-Max Meltdown',type:'Steel',url:'https://db.pokemongohub.net/move/1030'},
  rillaboom:{name:'G-Max Drum Solo',type:'Grass',url:'https://db.pokemongohub.net/move/1047'},
  cinderace:{name:'G-Max Fireball',type:'Fire',url:'https://db.pokemongohub.net/move/1048'},
  inteleon:{name:'G-Max Hydrosnipe',type:'Water',url:'https://db.pokemongohub.net/move/1049'},
  toxtricity:{name:'G-Max Stun Shock',type:'Electric',url:'https://db.pokemongohub.net/move/1038'},
  grimmsnarl:{name:'G-Max Snooze',type:'Dark',url:'https://db.pokemongohub.net/move/1041'},
  duraludon:{name:'G-Max Depletion',type:'Dragon',url:'https://db.pokemongohub.net/move/1044'}
 };
 function maxProfile(p,fastType,weaknesses,doubleWeaknesses=[]){
  const plain=value=>String(value??'').trim().toLowerCase().replace(/[()]/g,' ').replace(/\s+/g,' ').trim();
  const name=plain(p.name),form=plain(p.form);
  const exact=(species,variant)=>(name===species&&form===variant)||
   ((name===variant+' '+species||name===species+' '+variant)&&(!form||form===variant));
  const flags=recordedBattleFlags(p);
  // Exact mode in the form/name field is a recorded status, not a nickname.
  // Do not guess from arbitrary text, or conflicting Shadow/Purified records.
  const bareForm=['','normal','standard','base','default'].includes(form);
  const nameMode=/^(dynamax|gigantamax) [a-z][a-z0-9 .'-]+$/i.exec(String(p.name??'').trim())?.[1]?.toLowerCase()||
   /\((dynamax|gigantamax)\)$/i.exec(String(p.name??'').trim())?.[1]?.toLowerCase();
  let explicitMode=['dynamax','gigantamax'].includes(form)?form:bareForm?nameMode:null;
  if(explicitMode&&(flags.has('shadow')||flags.has('purified')||nameMode&&nameMode!==explicitMode||
     flags.has(explicitMode==='dynamax'?'gigantamax':'dynamax')&&!flags.has(explicitMode)))explicitMode=null;
  const toxGmax=toxtricityGmaxForm(p,flags)!==null;
  const gmaxConflict=flags.has('shadow')||flags.has('purified')||(flags.has('dynamax')&&!flags.has('gigantamax'));
  const verifiedGmax=toxGmax?'toxtricity':gmaxConflict?null:Object.keys(signatures).filter(s=>s!=='toxtricity').find(species=>
   exact(species,'gigantamax')||
   (bareForm&&(name==='gigantamax '+species||name===species+' gigantamax'||(flags.has('gigantamax')&&name===species))));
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
  else if(flags.has('gigantamax')||explicitMode==='gigantamax'){mode='Gigantamax';attackName='G-Max Attack';note='Signature type not verified; Fast Attack type is not assumed'}
  else if(flags.has('dynamax')||explicitMode==='dynamax'){mode='Dynamax';const hidden=/^hidden power\b/i.test(String(p.fast??'').trim());type=hidden?'Normal':normalizeType(fastType);if(hidden)attackName='Max Strike';note=hidden?'Hidden Power uses Normal Max Strike':type?'Based on the recorded Fast Attack':'Fast Attack type not recorded'}
  else return null;
  // Contradictory collection metadata stays visible for correction but must
  // not be promoted to an Attack/Guard/Spirit recommendation.
  const formMode=/(?:^|[ ·])(dynamax|gigantamax)(?:$|[ ·])/.exec(form)?.[1];
  const flagMode=flags.has('gigantamax')&&!flags.has('dynamax')?'gigantamax':flags.has('dynamax')&&!flags.has('gigantamax')?'dynamax':null;
  const modes=[nameMode,formMode,flagMode].filter(Boolean);
  const conflict=flags.has('shadow')||flags.has('purified')||
    modes.some(m=>m!==modes[0])||/^(?:mega|primal|eternamax)(?:$| )/.test(form);
  if(conflict){type=null;reference='';note='Conflicting recorded Max/form details. Check the collection entry before choosing a battle role.';}
  // The three trained levels and temporary Adventure Effect level 4 are
  // meaningful; a recorded 0 for Guard/Spirit means locked, not missing.
  // Unrecognised values are ignored for planning, never changed in storage.
  const level=value=>{const n=Number(value);return (typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isSafeInteger(n)&&n>=1&&n<=4?n:null};
  const locked=value=>value===0||typeof value==='string'&&value.trim()==='0';
  const match=type!==null&&weaknesses.some(t=>normalizeType(t)===type);
  const edge=match?(doubleWeaknesses.some(t=>normalizeType(t)===type)?2:1):0;
  const cp=Number(p.cp);
  return {mode,type,match,edge,attackName,note,reference,conflict,attack:level(p.maxAttack),guard:level(p.maxGuard),spirit:level(p.maxSpirit),guardLocked:locked(p.maxGuard),spiritLocked:locked(p.maxSpirit),cp:Number.isFinite(cp)&&cp>0?cp:0};
 }
 function maxRoleRows(entries,role,hasWeaknesses){
  if(role==='attack'){
   return entries.filter(e=>!e.max.conflict&&(hasWeaknesses?e.max.match:!!e.max.type))
    .sort((a,b)=>(b.max.attack??0)-(a.max.attack??0)||(b.max.edge??0)-(a.max.edge??0)||b.max.cp-a.max.cp);
  }
  if(role==='guard'||role==='spirit')return entries.filter(e=>!e.max.conflict&&e.max[role]!==null).sort((a,b)=>b.max[role]-a.max[role]||b.max.cp-a.max.cp);
  return [...entries].sort((a,b)=>Number(b.max.match)-Number(a.max.match)||(b.max.edge??0)-(a.max.edge??0)||Number(!!b.max.type)-Number(!!a.max.type)||b.max.cp-a.max.cp);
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
 return {lookahead,lookaheadNextArrival,lookaheadOwned,lookaheadFormProgress,lookaheadHundoOdds,lookaheadPurifiableHundo,lookaheadSuggestion,lookaheadReason,lookaheadShinyLabel,lookaheadMaxCP,maxMondayGuide,maxMondayHuntWindows,lookaheadEntryHint,maxResourceGuide,lookaheadEventBonuses,lookaheadShinyBenchmark,lookaheadShundoOdds,lookaheadEncounterChances,maxQuickPicks,kinds,normalize,visible,hasShiny,rotations,rotationMemberShiny,eventLineups,plannerKey,plannerChoices,catchCP,weak,maxBossPresets,time,doubleWeak,goWeaknessSearch,counterProfile,compareCounters,maxProfile,maxRoleRows};
})();
if(typeof module!=='undefined')module.exports=RaidSchedule;
