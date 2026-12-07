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
  'Dynamax Deino':['Fairy','Ice','Fighting','Bug','Dragon'],'Dynamax Eevee':['Fighting']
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
     featured=name(m[1]);
     if(!featured||/[,&]|\band\b|\b(?:regional|region-exclusive)\b/i.test(featured))continue;
     kind=m[2]?'Mega':m[3]?'Shadow':'Standard';
     tier=m[4]||'';
     const expected=kind==='Shadow'?featured.replace(/^Shadow /i,''):featured;
     const listed=event.details?.raids;
     if(!Array.isArray(listed)||!listed.some(r=>name(r?.name)===expected||name(r?.name)===featured))continue;
     if(kind==='Shadow'&&!/^Shadow /i.test(featured))continue;
    }else{
     const m=category==='Max Mondays'?/^(Dynamax .+) during Max Monday$/.exec(event.title):/^(Gigantamax .+|Dynamax .+) Max Battle Day$/.exec(event.title);
     featured=name(m?.[1]);
     if(!featured||/[,&]|\band\b/i.test(featured))continue;
     kind='Max';
    }
    const id=[kind,featured,start,end].join('|');
    if(!rows.has(id))rows.set(id,{id,name:featured,kind,tier,start,end,url});
   }
  }
  return [...rows.values()];
 }
 function visible(snapshot,now,filter){
  if(!snapshot||!Number.isFinite(snapshot.checked)||snapshot.checked>now+60000||now-snapshot.checked>=day||!Array.isArray(snapshot.rows))return [];
  return snapshot.rows.filter(r=>r&&kinds.includes(r.kind)&&name(r.name)&&source(r.url)&&
   Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.end>now&&r.start<r.end&&r.start<now+14*day&&(!filter||r.kind===filter))
   .sort((a,b)=>Number(b.start<=now)-Number(a.start<=now)||a.start-b.start||a.name.localeCompare(b.name));
 }
 function weak(boss){return Object.hasOwn(weaknesses,boss)?[...weaknesses[boss]]:[]}
 // Ho-Oh is Fire/Flying, both weak to Rock; do not infer double
 // weaknesses for unknown boss forms or from a user's manual type list.
 function doubleWeak(boss){return boss==='Ho-Oh'?['Rock']:[]}
 const types=new Set('Normal Fire Water Electric Grass Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy'.split(' '));
 function normalizeType(value){
  const str=typeof value==='string'?value.trim().toLowerCase():'';
  const type=str.charAt(0).toUpperCase()+str.slice(1);
  return types.has(type)?type:null;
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
 return {kinds,normalize,visible,weak,time,doubleWeak,counterProfile,compareCounters};
})();
if(typeof module!=='undefined')module.exports=RaidSchedule;
