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
  'Landorus (Therian)':['Ice','Water']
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
 const megaEncounters={'Mega Slowbro':'Slowbro','Mega Gengar':'Gengar'};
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
  if(exact('zacian','crowned sword')){mode='Crowned Sword';type='Steel';attackName='Behemoth Blade'}
  else if(exact('zamazenta','crowned shield')){mode='Crowned Shield';type='Steel';attackName='Behemoth Bash'}
  else if(name==='eternatus'&&(!form||form==='normal')){mode='Eternatus';note='Special Max Attack type not verified'}
  else if(verifiedGmax){
   const signature=signatures[verifiedGmax];
   mode='Gigantamax';attackName=signature.name;type=signature.type;reference=signature.url;
   note='Signature G-Max Move, independent of the Fast Attack';
  }
  else if(flags.has('gigantamax')){mode='Gigantamax';attackName='G-Max Attack';note='Signature type not verified; Fast Attack type is not assumed'}
  else if(flags.has('dynamax')){mode='Dynamax';type=normalizeType(fastType);note=type?'Based on the recorded Fast Attack':'Fast Attack type not recorded'}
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
 return {kinds,normalize,visible,hasShiny,rotations,rotationMemberShiny,eventLineups,plannerKey,plannerChoices,catchCP,weak,time,doubleWeak,goWeaknessSearch,counterProfile,compareCounters,maxProfile,maxRoleRows};
})();
if(typeof module!=='undefined')module.exports=RaidSchedule;
