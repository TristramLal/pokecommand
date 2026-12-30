/* PokéCommand: generate a portable PNG from the displayed reference, never a collection record. */
(function(root){
 'use strict';
 const hundoSource='https://pokemongohub.net/post/featured/researching-iv-mechanics-distribution-pokemon-go/';
 const shinySource='https://www.reddit.com/r/TheSilphRoad/comments/btum0y/cresselia_shiny_rate/';
 const clip=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
 const hostAllow=new Set(['pokemongo.com','leekduck.com','pokemongohub.net','db.pokemongohub.net','pokebattler.com','reddit.com']);
 function safeSource(value){
  try{const u=new URL(value),host=u.hostname.replace(/^www\./,'');return u.protocol==='https:'&&hostAllow.has(host)&&
   !u.username&&!u.password?clip(host+u.pathname,130):'';}catch{return ''}
 }
 const label=(k,v)=>[k,v];
 const list=(items,max=10)=>Array.isArray(items)?[...new Set(items.map(x=>clip(x,150)).filter(Boolean))].slice(0,max):[];
 // The feed sometimes puts the entire lineup in the headline (not details).
 // Only recognize named event formats, and validate every headline name as artwork.
 function headlinePokemon(data,resolve=root.PokemonArtwork?.artwork){
  if(!resolve||data.claimOnly||data.dateOnly)return [];
  const title=clip(data.title,180).replace(/\s+[–—]\s+Pokémon GO$/i,'');
  const format='(?:Raid Hour|(?:Pokémon )?Spotlight Hour|Max Monday|Max Battle Day|Community Day(?: Classic)?)';
  const prefix=title.match(new RegExp('^'+format+'\\s*[:–—]\\s*(.+)$','i'));
  const suffix=title.match(new RegExp('^(.+?)\\s+(?:(?:during|in)\\s+)?'+format+'$','i'))||
   title.match(/^(.+?)\s+in\s+(?:[1-6]-star Raid Battles|(?:Mega|Shadow|Super Mega) Raids|Max Battles)$/i);
  let exact=prefix?.[1]||suffix?.[1];if(!exact)return [];
  if(title==='Therian trio Raid Hour'&&data.url==='https://leekduck.com/events/raidhour20261230/'){
   const names=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
   return names.every(name=>resolve({name}))?names:[];
  }
  const parts=exact.replace(/,?\s+and\s+/gi,',').split(/\s*[,/&+]\s*/).map(name=>name.trim()).filter(Boolean);
  if(!parts.length||parts.length>8)return [];
  const formMarker=/\s*\((Therian|Incarnate)(?: Forme?s?)?\)$/i;
  const shared=parts.at(-1).match(formMarker);
  // A repeated per-boss form is not a shared suffix. Preserve the
  // explicitly listed form on every named boss and never append it twice.
  const shareForm=parts.length>1&&shared&&parts.slice(0,-1).every(name=>!formMarker.test(name)&&!/[()]/.test(name)&&!/^(?:Therian|Incarnate)\s/i.test(name));
  const names=parts.map((name,i)=>{
   if(shareForm)return (i===parts.length-1?name.slice(0,shared.index):name)+' ('+shared[1]+')';
   return name.replace(formMarker,' ($1)');
  });
  return names.every(name=>resolve({name}))?[...new Set(names)]:[];
 }
 function eventCard(data){
  const parts=[label(data.claimOnly?'Claim window':data.dateOnly?'Announced date':'When',data.when)];
  const bullets=list(data.bonuses,6);
  if(data.note)parts.push(label('What to know',data.note));
  if(bullets.length)parts.push(label('Highlights',bullets.map(t=>'• '+t).join('\n')));
  const pokemon=list([...(Array.isArray(data.pokemon)?data.pokemon:[]),...headlinePokemon(data)].map(name=>
   typeof name==='string'?name.replace(/\s*\((Therian|Incarnate) Forme?s?\)$/i,' ($1)'):name),10);
  if(pokemon.length)parts.push(label('Featured Pokémon',pokemon.join(' · ')));
  const related=list(data.related,3);
  if(related.length)parts.push(label('Related raids',related.join('\n')));
  if(!data.note&&!bullets.length&&!pokemon.length&&!related.length)
   parts.push(label('Details','Bonuses and encounters aren’t listed here. Check the event source for details.'));
  return {kind:'event',title:data.title,eyebrow:data.category||'Pokémon GO event',parts,sources:[data.url],artwork:pokemon.map(name=>({name}))};
 }
 const regularLegendary=new Set(['Cresselia','Darkrai','Ho-Oh','Lugia','Regidrago','Regieleki','Heatran','Latias','Latios',
  'Cobalion','Terrakion','Virizion','Raikou','Entei','Suicune','Reshiram','Zekrom','Kyurem','Mewtwo',
  'Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)','Xerneas','Yveltal','Giratina (Altered)','Giratina (Origin)']);
 const posterCatchCP={
  'Ho-Oh':{normal:2207,boosted:2759,weather:['Sunny / Clear','Windy'],source:'https://www.pokebattler.com/raids/HO_OH'},
  'Lugia':{normal:2115,boosted:2645,weather:['Windy'],source:'https://www.pokebattler.com/raids/LUGIA'}
 };
 function raidCard(data){
  const kind=clip(data.kindName,45)||'Raid';
  const tier=/^[1-6]$/.test(String(data.tier??''))?' · '+data.tier+'★':'';
  const parts=[],sources=[data.url];
  if(data.when)parts.push(label(data.rotation?'Announced dates':'Announced window',data.when));
  else parts.push(label('Schedule','Reference only. No current raid window attached.'));
  const available=data.shinyUnavailable===true?'Not available in this event':data.shinyBoosted===true?'Boosted shiny chance · exact rate unconfirmed':data.shiny===true?'Possible in this listing':'Not confirmed for this listing';
  parts.push(label('Shiny availability',available));
  const ordinary=data.shiny===true&&!data.shinyUnavailable&&!data.shinyBoosted&&!data.community&&!data.special&&kind==='Standard'&&String(data.tier)==='5'&&
   regularLegendary.has(data.title)&&!/(?:raid day|raid-day|special|weekend|tour|fest|safari|shadow|mega|max)/i.test([data.eventTitle,data.url].join(' '));
  if(ordinary){parts.push(label('Estimated shiny odds','About 1 in 20 · historical community benchmark for regular Legendary raids, not a current measurement for this boss.'));sources.push(shinySource);}
  else parts.push(label('Estimated shiny odds',data.shinyUnavailable===true?'Not applicable to this event':'No verified rate for this boss and encounter.'));
  const exact=kind==='Standard'&&String(data.tier)==='5'&&Object.hasOwn(posterCatchCP,data.title)?posterCatchCP[data.title]:null;
  const cp=data.cp||exact,floor=Number(cp?.floor);
  if(exact&&cp===exact)sources.push(exact.source);
  const maxCatch=kind==='Max'&&cp?.level===20&&Number.isInteger(cp.normal)&&typeof cp.source==='string';
  const conditionalHundo=maxCatch&&floor===10?216:null;
  let hundo=null;
  if(kind==='Shadow'&&cp?.source&&Number.isInteger(floor)&&floor>=0&&floor<15){
   parts.push(label('Hundo odds','1 in '+((16-floor)**3).toLocaleString('en-AU')+' ('+(100/(16-floor)**3).toFixed(2)+'%) · '+[floor,floor,floor].join('/')+' IV floor; assumes evenly distributed independent IVs.'));
   hundo=(16-floor)**3;
   sources.push(cp.source);
  }else if((kind==='Standard'||kind==='Mega')&&(data.community===true||data.special===true)){
   // Neither a community lineup nor an unusual battle session alone verifies
   // the encounter-specific floor. Exact catch CP is independent of the odds.
   const scope=data.community===true?'community listing':'special event';
   parts.push(label('Hundo odds','No verified IV floor for this '+scope+'. Standard raid odds apply only if the usual floor is confirmed for this encounter.'));
  }else if(kind==='Standard'||kind==='Mega'){
   parts.push(label('Hundo odds','1 in 216 (0.46%) with the standard 10/10/10 raid catch floor. Event exceptions may differ. Assumes evenly distributed independent IVs.'));
   hundo=216;
   sources.push(hundoSource);
  }else if(conditionalHundo){
   parts.push(label('Hundo odds','1 in 216 (0.46%) if the usual 10/10/10 Max IV floor applies. Event-specific odds are not confirmed.'));
  }else parts.push(label('Hundo odds','No verified IV floor for this listing.'));
  if(maxCatch){
   parts.push(label('100% IV catch CP',cp.normal.toLocaleString('en-AU')+' (level 20 Max Battle)'+
    (Number.isInteger(cp.minimum)?' · Typical range: '+cp.minimum.toLocaleString('en-AU')+'–'+cp.normal.toLocaleString('en-AU'):'')+' · Level 25 weather-boosted catch CP is not applicable.'));
   sources.push(cp.source);
  }else if(Number.isInteger(cp?.normal)&&Number.isInteger(cp?.boosted)){
   parts.push(label('100% IV catch CP',cp.normal.toLocaleString('en-AU')+' normal (L20) · '+cp.boosted.toLocaleString('en-AU')+' weather-boosted (L25)'+
    (cp.encounter?' · Catches as '+cp.encounter:'')+(list(cp.weather,4).length?'\nBoosted weather: '+cp.weather.join(' or '):'')));
  }else parts.push(label('100% IV catch CP','Not verified for this exact form and encounter.'));
  const weaker=list(data.weaknesses,12),double=list(data.doubleWeak,6);
  if(weaker.length)parts.push(label('Weak to',weaker.join(' · ')+(double.length?'\nDouble weakness: '+double.join(' · '):'')));
  if(data.featuredAttack)parts.push(label('Featured attack on catch',data.featuredAttack));
  if(data.rotation)parts.push(label('Local availability','Dates are a rotation, not a daily boss schedule. Check Nearby in Pokémon GO.'));
  if(data.community===true)parts.push(label('Community listing','Timing and eligibility are community-reported. Check official updates and local availability.'));
  const tox=kind==='Max'&&data.title==='Gigantamax Toxtricity';
  const shinyArt=data.shiny===true&&!data.shinyUnavailable;
  if(tox)parts.push(label('Form reference',shinyArt?'Normal artwork uses Amped G-Max; shiny artwork uses Low Key G-Max. Either form may appear after battle; art does not predict the encounter.':'Artwork uses Amped G-Max as a reference. Either Amped or Low Key may appear after battle.'));
  return {kind:'raid',title:data.title,eyebrow:kind+tier,parts,sources,weaknesses:weaker,doubleWeak:double,
   artwork:[{name:tox?'Toxtricity (Amped Gmax)':data.title},...(shinyArt?[{name:tox?'Toxtricity (Low Key Gmax)':data.title,shiny:true}]:[])],
   stats:{ordinary,available,hundo,conditionalHundo,floor:hundo===216||conditionalHundo?10:hundo?floor:null,cp,kind,maxCatch,unavailable:data.shinyUnavailable===true}};
 }
 function slug(value){return clip(value,110).toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'guide'}
 function lines(ctx,value,maxWidth){
  const out=[];
  for(const para of String(value).split('\n')){
   let line='';
   for(let word of para.trim().split(/\s+/)){
    if(line&&ctx.measureText(line+' '+word).width>maxWidth){out.push(line);line='';}
    while(word.length>1&&ctx.measureText(word).width>maxWidth){
     let n=word.length-1;
     while(n>1&&ctx.measureText(word.slice(0,n)).width>maxWidth)n--;
     out.push(word.slice(0,n));word=word.slice(n);
    }
    if(word)line+=(line?' ':'')+word;
   }
   if(line)out.push(line);
  }
  return out;
 }
 const palettes={
  fire:['#ff9d66','#ffc86f','#6b2947'],water:['#77deff','#8ebaff','#174b73'],
  psychic:['#fcb9fb','#b0b8ff','#492c7b'],nature:['#b8ef93','#86ffe3','#226158'],
  shadow:['#e7aaff','#ff92be','#4b2475'],steel:['#a9f5fc','#dce5ff','#294969'],
  festival:['#ffe19a','#fcaee0','#633c6b']
 };
 const typeInk={Fire:'#ff9269',Water:'#8bdcff',Electric:'#ffde7b',Grass:'#a2ed98',Ice:'#a5f3fc',
  Fighting:'#ffab91',Poison:'#daa5ff',Ground:'#f3c992',Flying:'#b9caff',Psychic:'#ffa6e2',Bug:'#c9e986',
  Rock:'#e5c084',Ghost:'#d4adff',Dragon:'#bab6ff',Dark:'#c9bdce',Steel:'#a9dfed',Fairy:'#ffb8de'};
 function paletteFor(model){
  const s=[model.title,model.eyebrow,...(model.artwork?.map(x=>x.name)||[])].join(' ');
  if(/shadow/i.test(s))return palettes.shadow;
  if(/ho-oh|cinderace|charcadet|charmander|reshiram|fire|heatran|entei/i.test(s))return palettes.fire;
  if(/lugia|splash|fishing|water|popplio|inteleon|squirtle|glalie|snow|froslass|chingling hatch|winter/i.test(s))return palettes.water;
  if(/mewtwo|psychic|clone|giratina|necrozma|lunala|cresselia/i.test(s))return palettes.psychic;
  if(/mega skarmory|dialga|steel/i.test(s))return palettes.steel;
  if(/treecko|grass|gible|hatch/i.test(s))return palettes.nature;
  return palettes.festival;
 }
 function statsFor(model){
  const s=model.stats,cp=s?.cp;
  if(!s)return [];
  const number=value=>Number.isInteger(value)?value.toLocaleString('en-AU'):'Not verified';
  const cpOk=Number.isInteger(cp?.normal)&&Number.isInteger(cp?.boosted);
  return [
   ['✦','SHINY RATE',s.ordinary?'~1 in 20':s.unavailable?'Unavailable':'Not verified',
    s.ordinary?'Historical community estimate · ~5%':s.available],
   ['★','HUNDO RATE',s.hundo?'1 in '+number(s.hundo):s.conditionalHundo?'~1 in '+number(s.conditionalHundo):'Not verified',
    s.hundo?(100/s.hundo).toFixed(2)+'% · '+Array(3).fill(s.floor).join('/')+' IV floor':s.conditionalHundo?'If usual 10/10/10 Max floor applies':'IV floor unknown for this listing'],
   ['◎',s.maxCatch?'MAX HUNDO CP':'NORMAL HUNDO CP',cpOk||s.maxCatch?number(cp.normal):'Not verified',cpOk||s.maxCatch?'Level 20 catch':'Exact encounter CP not available'],
   ['◈',s.maxCatch?'WEATHER-BOOSTED CATCH':'BOOSTED HUNDO CP',s.maxCatch?'N/A':cpOk?number(cp.boosted):'Not verified',s.maxCatch?'Max catches at level 20':cpOk?'Level 25 · '+(list(cp.weather,4).join(' / ')||'weather boost'):'Exact encounter CP not available']
  ];
 }
 function drawingPlan(ctx,model,pictures){
  const raid=model.kind==='raid',box=984;
  ctx.font='900 73px system-ui, Arial, sans-serif';
  const title=lines(ctx,clip(model.title,180)||'PokéCommand guide',box-58);
  const when=model.parts[0];
  ctx.font='650 29px system-ui, Arial, sans-serif';
  const dateText=clip(when?.[1],320);
  const dates=lines(ctx,dateText.length>74?dateText.replace(/ to /,'\nTO  '):dateText,box-98);
  const order=raid?pictures.slice(0,2):pictures.slice(0,4);
  const artwork=order.length?raid?369:302:158;
  const header=149+title.length*81+artwork+44+Math.max(1,dates.length)*38+25;
  ctx.font='500 29px system-ui, Arial, sans-serif';
  const omit=new Set(raid?['Shiny availability','Estimated shiny odds','Hundo odds','100% IV catch CP','Weak to']:[]);
  const rows=model.parts.slice(1).filter(r=>r[1]&&!omit.has(r[0])).slice(0,10).map(([key,val])=>({
   key:clip(key,64),lines:lines(ctx,String(val).slice(0,1450),box-82)
  }));
  const chips=list(model.weaknesses,12);
  const meta=raid?(model.stats?.cp?.encounter?54:0)+(chips.length?((Math.ceil(chips.length/5))*51+61):0)+120:0;
  const height=header+(raid?314:0)+meta+rows.reduce((sum,r)=>sum+75+r.lines.length*39,0)+(order.length?104:86);
  return {raid,title,dates,artwork,header,rows,chips,height,order};
 }
 function draw(canvas,model,pictures=[]){
  const width=1080,left=48,box=width-2*left,ctx=canvas.getContext('2d');if(!ctx)throw Error('Image drawing unavailable');
  const p=drawingPlan(ctx,model,pictures);
  canvas.width=width;canvas.height=p.height;
  const [hot,cool,base]=paletteFor(model),ink='#f9faff',quiet='#c2ceed';
  const font=(weight,size)=>{ctx.font=weight+' '+size+'px system-ui, Arial, sans-serif';};
  const text=(s,x,y,size=29,weight=650,color=ink,align='left')=>{font(weight,size);ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y);};
  const rect=(x,y,w,h,r,fill,stroke)=>{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}};
  const glow=(x,y,r,color)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);};
  ctx.textBaseline='top';
  const bg=ctx.createLinearGradient(0,0,width,p.height);
  bg.addColorStop(0,'#080c21');bg.addColorStop(.25,base);bg.addColorStop(.6,'#101932');bg.addColorStop(1,'#080f23');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,p.height);
  glow(215,p.header*.63,570,hot+'92');glow(890,p.header*.66,545,cool+'90');
  let seed=11419;
  function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  for(let i=0;i<180;i++){
   const x=rand()*width,y=rand()*(p.header+110),r=rand()*3.7+1;
   ctx.globalAlpha=.12+rand()*.52;ctx.fillStyle=i%3?cool:hot;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  const beamY=161+p.title.length*81+p.artwork*.62;
  for(let i=0;i<7;i++){
   ctx.strokeStyle=(i%2?cool:hot)+'40';ctx.lineWidth=i%3+1;ctx.beginPath();
   ctx.moveTo(0,beamY+6*i);ctx.bezierCurveTo(185,beamY-150+i*14,680,beamY+165-i*12,1080,beamY-75+8*i);ctx.stroke();
  }
  for(let i=0;i<9;i++){
   const x=i%2===0?-20:width+20,sign=i%2===0?1:-1,py=beamY-205+(i%5)*83;
   const g=ctx.createLinearGradient(x,py,x+sign*290,py);
   g.addColorStop(0,(i%2?cool:hot)+'68');g.addColorStop(1,'transparent');ctx.fillStyle=g;
   ctx.beginPath();ctx.moveTo(x,py);ctx.lineTo(x+sign*(270+(i%3)*34),py-100);
   ctx.lineTo(x,py+14+(i%3)*11);ctx.closePath();ctx.fill();
  }
  ctx.fillStyle=hot;ctx.fillRect(0,0,width,8);ctx.fillStyle=cool;ctx.fillRect(0,p.height-7,width,7);
  rect(left,34,235,45,21,'#11182b',hot+'a9');text('◈  POKÉCOMMAND',left+117,44,21,850,hot,'center');
  text(p.raid?'RAID FIELD GUIDE':'EVENT FIELD GUIDE',width-left,47,21,800,cool,'right');
  text(clip(model.eyebrow,58).toUpperCase(),width/2,103,24,850,cool,'center');
  ctx.save();ctx.shadowColor='#020514';ctx.shadowBlur=12;ctx.shadowOffsetY=5;
    p.title.forEach((line,i)=>{
   const ty=146+i*81,fill=ctx.createLinearGradient(0,ty,0,ty+82);
   fill.addColorStop(0,ink);fill.addColorStop(.5,ink);fill.addColorStop(1,cool);
   text(line,width/2,ty,73,900,fill,'center');
  });ctx.restore();
  let hero=149+p.title.length*81;
  const n=p.order.length;
  const icon= p.raid?'◉':/raid|max battle/i.test(model.eyebrow)?'✦':/research|pass/i.test(model.eyebrow)?'◇':/community/i.test(model.eyebrow)?'✧':'◈';
  if(n===0){
   glow(width/2,hero+67,134,hot+'8a');
   ctx.strokeStyle=cool+'9c';ctx.lineWidth=3;
   for(let r of [46,62,76]){ctx.beginPath();ctx.arc(width/2,hero+71,r,0,Math.PI*2);ctx.stroke();}
   text(icon,width/2,hero+46,49,900,ink,'center');
  }
  p.order.forEach(({image,img,subject},i)=>{
   const source=image||img, x=n===1?540:n===2?276+i*526:width/2+(i-(n-1)/2)*(n===3?320:243), maxW=n===1?540:n===2?475:n===3?304:232;
   const maxH=p.artwork-45;
   const ratio=Math.min(maxW/source.naturalWidth,maxH/source.naturalHeight);
   const w=source.naturalWidth*ratio,h=source.naturalHeight*ratio,y=hero+(maxH-h)/2;
   glow(x,hero+maxH*.59,Math.min(maxW*.5,220),(subject.shiny?hot:cool)+'a0');
   ctx.save();ctx.shadowColor=subject.shiny?hot:cool;ctx.shadowBlur=22;ctx.drawImage(source,x-w/2,y,w,h);ctx.restore();
   if(subject.shiny){text('✦',x+maxW*.33,hero+20,45,850,hot,'center');text('✧',x-maxW*.32,hero+55,28,850,ink,'center');}
   const name=p.raid?(subject.shiny?'SHINY '+subject.name.toUpperCase():subject.name.toUpperCase()):subject.name;
   font(800,20);const caption=lines(ctx,name,maxW-22).slice(0,2);
   rect(x-maxW/2+10,hero+maxH-4,maxW-20,caption.length===2?53:36,17,'#080e25',cool+'80');
   caption.forEach((line,j)=>text(line,x,hero+maxH+3+j*21,20,800,ink,'center'));
  });
  let y=hero+p.artwork+2;
  const dateHead=model.parts[0]?.[0]||'Schedule';
  const dateH=62+38*Math.max(1,p.dates.length);
  rect(left,y,box,dateH,22,'#121a32',cool+'be');
  text(dateHead.toUpperCase(),width/2,y+10,22,850,hot,'center');
  p.dates.forEach((line,i)=>text(line,width/2,y+44+38*i,29,680,ink,'center'));
  y+=dateH+24;
  if(p.raid){
   const tiles=statsFor(model),tileWidth=(box-16)/2;
   tiles.forEach(([glyph,key,value,sub],i)=>{
    const col=i%2, tx=left+col*(tileWidth+16), ty=y+Math.floor(i/2)*157,tone=col?hot:cool;
    const panel=ctx.createLinearGradient(tx,ty,tx+tileWidth,ty+143);panel.addColorStop(0,'#172846');panel.addColorStop(1,'#12182e');
    rect(tx,ty,tileWidth,141,19,panel,tone+'d0');
    text(glyph,tx+22,ty+16,21,850,tone);
    text(key,tx+54,ty+16,22,850,tone);
    text(value,tx+22,ty+42,value.length>10?36:48,900,ink);
    font(650,21);const subs=lines(ctx,sub,tileWidth-44).slice(0,2);
    subs.forEach((line,j)=>text(line,tx+22,ty+94+j*21,21,650,quiet));
   });
   y+=314;
   if(model.stats.cp?.encounter){
    text('CATCH ENCOUNTER  ·  '+model.stats.cp.encounter,width/2,y+4,25,820,hot,'center');y+=54;
   }
   if(p.chips.length){
    text('WEAKNESSES',left+4,y+2,23,850,cool);
    p.chips.forEach((chip,i)=>{
     const double=model.doubleWeak?.includes(chip),tone=typeInk[chip]||hot;
     const x=left+(i%5)*198,cy=y+40+Math.floor(i/5)*51;
     rect(x,cy,190,43,14,'#17243e',tone+'aa');
     text((double?'◆  ':'')+chip,x+95,cy+8,23,800,tone,'center');
    });
    y+=Math.ceil(p.chips.length/5)*51+48;
    if(model.doubleWeak?.length){text('◆  Double weakness',left+4,y,21,650,quiet);y+=23;}
   }
   const caveat=model.stats.ordinary?'Shiny odds are a historical benchmark, not a current measured rate.':'Shiny availability and a measured rate are separate.';
   text(caveat,left+4,y+5,20,600,quiet);
   text(model.stats.hundo?'Hundo odds assume equally likely IVs; encounter-specific floors can differ.':'Hundo odds are not assumed without a known IV floor.',left+4,y+32,20,600,quiet);
   y+=77;
  }
  const symbols={'What to know':'✦','Highlights':'★','Featured Pokémon':'◉','Related raids':'◆','Featured attack on catch':'⚡','Local availability':'◇'};
  for(const r of p.rows){
   const h=63+r.lines.length*39;
   rect(left,y,box,h,19,'#14213a',cool+'65');
   text(symbols[r.key]||'◇',left+19,y+13,23,880,hot);
   text(r.key.toUpperCase(),left+52,y+13,23,850,hot);
   r.lines.forEach((line,i)=>text(line,left+27,y+49+i*39,29,510,ink));
   y+=h+12;
  }
  const footer=ctx.createLinearGradient(left,0,width-left,0);
  footer.addColorStop(0,hot+'88');footer.addColorStop(1,cool+'50');
  ctx.fillStyle=footer;ctx.fillRect(left,p.height-61,box,1);
  text('POKÉCOMMAND  ·  UNOFFICIAL COMMUNITY GUIDE',left+4,p.height-49,17,750,cool);
  if(p.order.length)text('Pokémon artwork via PokéAPI',width-left,p.height-49,17,600,quiet,'right');
  text('Encounter details and odds can change. Check Pokémon GO.',left+4,p.height-30,17,600,quiet);
  return {width,height:p.height};
 }
 const artCache=new Map();
 const artPattern=/^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/[a-f0-9]{40}\/sprites\/pokemon\/other\/(?:official-artwork|home)\/(?:shiny\/)?[1-9][0-9]{0,5}\.png$/;
 function illustration(subject){
  let url;
  try{url=root.PokemonArtwork?.artwork({name:subject.name,flags:subject.shiny?'Shiny':''});}catch{return null;}
  if(!url||!artPattern.test(url))return null;
  const cached=artCache.get(url);
  if(cached&&(!cached.errorAt||Date.now()-cached.errorAt<30000)){
   artCache.delete(url);artCache.set(url,cached);return cached;
  }
  const img=new Image(),entry={image:null,pending:null};
  img.crossOrigin='anonymous';
  img.referrerPolicy='no-referrer';
  entry.pending=new Promise(resolve=>{
   const finish=ok=>{
    clearTimeout(timer);img.onload=img.onerror=null;entry.pending=null;
    if(ok&&img.naturalWidth>0&&img.naturalHeight>0)entry.image=img;
    else entry.errorAt=Date.now();
    resolve();
   };
   const timer=setTimeout(()=>finish(false),1600);
   img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=url;
  });
  artCache.set(url,entry);
  if(artCache.size>42)artCache.delete(artCache.keys().next().value);
  return entry;
 }
 function cardFor(button){
  const payload=JSON.parse(button.dataset.pcInfographic);
  return payload.kind==='raid'?raidCard(payload):eventCard(payload);
 }
 function picturesFor(card){
  const selected=[];
  for(const subject of card.artwork||[]){
   const entry=illustration(subject);
   if(entry)selected.push({subject,entry});
   if(selected.length===4)break;
  }
  return selected;
 }
 // Keep only the last prepared file, tied to the same live share button.
 let preparedShare=null;
 async function shareGraphic(button,status,file){
  if(navigator.userActivation?.isActive===false){
   preparedShare={button,payload:button.dataset.pcInfographic,file};
   if(status)status.textContent='Infographic ready. Tap Share infographic again.';
   return;
  }
  const files=[file];
  try{
   // Pass only the file: an added title or URL can change the available targets.
   if(!navigator.canShare({files})){
    if(status)status.textContent='Image sharing is unavailable here. Use Download infographic.';
    return;
   }
   if(status)status.textContent='';
   document.dispatchEvent(new Event('pokecommand:infographic-share-open'));
   try{await navigator.share({files});}
   finally{document.dispatchEvent(new Event('pokecommand:infographic-share-close'));}
  }catch(error){
   if(status&&error?.name!=='AbortError')status.textContent='Could not open sharing. Use Download infographic.';
  }
 }
 async function exportGraphic(button,status){
  const sharing=button.dataset.pcInfographicAction==='share';
  if(sharing){
   const retry=preparedShare;
   preparedShare=null;
   if(retry?.button===button&&retry.payload===button.dataset.pcInfographic)
    return shareGraphic(button,status,retry.file);
  }
  const card=cardFor(button),art=picturesFor(card);
  const pending=art.map(x=>x.entry.pending).filter(Boolean);
  if(pending.length){
   if(status)status.textContent='Preparing infographic…';
   await Promise.all(pending);
  }
  const render=pictures=>{const canvas=document.createElement('canvas');draw(canvas,card,pictures);return canvas.toDataURL('image/png');};
  let url,pictures=art.filter(x=>x.entry.image).map(({subject,entry})=>({subject,image:entry.image}));
  try{url=render(pictures);}catch(error){if(!pictures.length)throw error;url=render([]);}
  if(!url.startsWith('data:image/png;base64,'))throw Error('PNG unavailable');
  const filename='pokecommand-'+card.kind+'-'+slug(card.title)+'.png';
  if(sharing){
   // Even synchronous PNG generation may outlast the first gesture on iOS.
   const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
   return shareGraphic(button,status,new File([bytes],filename,{type:'image/png'}));
  }
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  document.body.append(link);link.click();link.remove();
  if(status)status.textContent='PNG download started.';
 }
 const api={eventCard,raidCard,draw,safeSource,slug,statsFor,paletteFor,headlinePokemon};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else{
  const target='button[data-pc-infographic]:not([data-pc-infographic-action])';
  const warm=button=>{try{picturesFor(cardFor(button));}catch{}};
  if(typeof IntersectionObserver==='function'&&typeof MutationObserver==='function'){
   const visible=new IntersectionObserver(entries=>{
    for(const seen of entries)if(seen.isIntersecting){visible.unobserve(seen.target);warm(seen.target);}
   },{rootMargin:'96px'});
   const observe=node=>{
    if(node.matches?.(target))visible.observe(node);
    node.querySelectorAll?.(target)?.forEach(button=>visible.observe(button));
   };
   observe(document);
   new MutationObserver(records=>{
    for(const record of records){
     for(const node of record.addedNodes)observe(node);
     for(const node of record.removedNodes){
      if(node.matches?.(target))visible.unobserve(node);
      node.querySelectorAll?.(target)?.forEach(button=>visible.unobserve(button));
     }
    }
   }).observe(document.body,{childList:true,subtree:true});
  }
  const busy=new WeakSet();
  root.document.addEventListener('click',async event=>{
   const button=event.target.closest?.('button[data-pc-infographic]');
   if(!button||busy.has(button))return;
   const status=button.parentElement?.querySelector('[data-pc-infographic-status]');
   busy.add(button);
   try{await exportGraphic(button,status)}catch{
    if(status)status.textContent='Could not make the image. Try again.';
   }finally{busy.delete(button);}
  });
 }
})(globalThis);
