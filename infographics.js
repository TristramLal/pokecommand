/* PokéCommand: generate a portable PNG from the displayed reference, never a collection record. */
(function(root){
 'use strict';
 const hundoSource='https://pokemongohub.net/post/featured/researching-iv-mechanics-distribution-pokemon-go/';
 const shinySource='https://www.reddit.com/r/TheSilphRoad/comments/btum0y/cresselia_shiny_rate/';
 const clip=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
 const hostAllow=new Set(['pokemongo.com','leekduck.com','pokemongohub.net','db.pokemongohub.net','reddit.com']);
 function safeSource(value){
  try{const u=new URL(value),host=u.hostname.replace(/^www\./,'');return u.protocol==='https:'&&hostAllow.has(host)&&
   !u.username&&!u.password?clip(host+u.pathname,130):'';}catch{return ''}
 }
 const label=(k,v)=>[k,v];
 const list=(items,max=10)=>Array.isArray(items)?[...new Set(items.map(x=>clip(x,150)).filter(Boolean))].slice(0,max):[];
 function eventCard(data){
  const parts=[label(data.claimOnly?'Claim window':data.dateOnly?'Announced date':'When',data.when)];
  const bullets=list(data.bonuses,6);
  if(data.note)parts.push(label('What to know',data.note));
  if(bullets.length)parts.push(label('Highlights',bullets.map(t=>'• '+t).join('\n')));
  const pokemon=list(data.pokemon,10);
  if(pokemon.length)parts.push(label('Featured Pokémon',pokemon.join(' · ')));
  const related=list(data.related,3);
  if(related.length)parts.push(label('Related raids',related.join('\n')));
  if(!data.note&&!bullets.length&&!pokemon.length&&!related.length)
   parts.push(label('Details','Bonuses and encounters aren’t listed here. Check the event source for details.'));
  return {kind:'event',title:data.title,eyebrow:data.category||'Pokémon GO event',parts,sources:[data.url]};
 }
 const regularLegendary=new Set(['Cresselia','Darkrai','Ho-Oh','Lugia','Regidrago','Regieleki','Heatran','Latias','Latios',
  'Cobalion','Terrakion','Virizion','Raikou','Entei','Suicune','Reshiram','Zekrom','Kyurem','Mewtwo',
  'Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)','Xerneas','Yveltal','Giratina (Altered)','Giratina (Origin)']);
 function raidCard(data){
  const kind=clip(data.kindName,45)||'Raid';
  const tier=/^[1-6]$/.test(String(data.tier??''))?' · '+data.tier+'★':'';
  const parts=[],sources=[data.url];
  if(data.when)parts.push(label(data.rotation?'Announced dates':'Announced window',data.when));
  else parts.push(label('Schedule','Reference only. No current raid window attached.'));
  const available=data.shinyUnavailable===true?'Not available in this event':data.shiny===true?'Possible in this listing':'Not confirmed for this listing';
  parts.push(label('Shiny availability',available));
  const ordinary=data.shiny===true&&!data.shinyUnavailable&&kind==='Standard'&&String(data.tier)==='5'&&
   regularLegendary.has(data.title)&&!/(?:raid day|raid-day|special|weekend|tour|fest|safari|shadow|mega|max)/i.test([data.eventTitle,data.url].join(' '));
  if(ordinary){parts.push(label('Estimated shiny odds','About 1 in 20 · historical community benchmark for regular Legendary raids, not a current measurement for this boss.'));sources.push(shinySource);}
  else parts.push(label('Estimated shiny odds',data.shinyUnavailable===true?'Not applicable to this event':'No verified rate for this boss and encounter.'));
  const cp=data.cp,floor=Number(cp?.floor);
  if(kind==='Shadow'&&cp?.source&&Number.isInteger(floor)&&floor>=0&&floor<15){
   parts.push(label('Hundo odds','1 in '+((16-floor)**3).toLocaleString('en-AU')+' ('+(100/(16-floor)**3).toFixed(2)+'%) · '+[floor,floor,floor].join('/')+' IV floor; assumes evenly distributed independent IVs.'));
   sources.push(cp.source);
  }else if(kind==='Standard'||kind==='Mega'){
   parts.push(label('Hundo odds','1 in 216 (0.46%) with the standard 10/10/10 raid catch floor. Event exceptions may differ. Assumes evenly distributed independent IVs.'));
   sources.push(hundoSource);
  }else parts.push(label('Hundo odds','No verified IV floor for this listing.'));
  if(Number.isInteger(cp?.normal)&&Number.isInteger(cp?.boosted)){
   parts.push(label('100% IV catch CP',cp.normal.toLocaleString('en-AU')+' normal (L20) · '+cp.boosted.toLocaleString('en-AU')+' weather-boosted (L25)'+
    (cp.encounter?' · Catches as '+cp.encounter:'')+(list(cp.weather,4).length?'\nBoosted weather: '+cp.weather.join(' or '):'')));
  }else parts.push(label('100% IV catch CP','Not verified for this exact form and encounter.'));
  const weaker=list(data.weaknesses,12),double=list(data.doubleWeak,6);
  if(weaker.length)parts.push(label('Weak to',weaker.join(' · ')+(double.length?'\nDouble weakness: '+double.join(' · '):'')));
  if(data.featuredAttack)parts.push(label('Featured attack on catch',data.featuredAttack));
  if(data.rotation)parts.push(label('Local availability','Dates are a rotation, not a daily boss schedule. Check Nearby in Pokémon GO.'));
  return {kind:'raid',title:data.title,eyebrow:kind+tier,parts,sources};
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
 function draw(canvas,model){
  const width=1080,side=64,body=width-side*2;
  const title=clip(model.title,180)||'PokéCommand guide';
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image drawing unavailable');
  const font=(weight,size)=>{ctx.font=weight+' '+size+'px system-ui, Arial, sans-serif';};
  font(800,66);const titleLines=lines(ctx,title,body-165);
  font(500,29);const parts=model.parts.filter(r=>r[1]).slice(0,12).map(([key,val])=>({
   key:clip(key,85),lines:lines(ctx,String(val).slice(0,1450),body-98)
  }));
  font(500,21);const sources=[...new Set(model.sources.map(safeSource).filter(Boolean))].slice(0,4).flatMap(v=>lines(ctx,v,body));
  const top=189+titleLines.length*74;
  const height=top+parts.reduce((sum,b)=>sum+96+b.lines.length*40,0)+110+sources.length*31;
  canvas.width=width;canvas.height=height;
  const raid=model.kind==='raid',accent=raid?'#ffcf76':'#8de5ff',secondary=raid?'#fe9694':'#c5a1ff';
  const bg=ctx.createLinearGradient(0,0,width,height);bg.addColorStop(0,'#131a39');bg.addColorStop(.6,'#0c142b');bg.addColorStop(1,'#0b0f21');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  ctx.fillStyle=accent;ctx.fillRect(0,0,width,9);
  ctx.save();ctx.strokeStyle=secondary;ctx.globalAlpha=.32;ctx.lineWidth=8;
  ctx.beginPath();ctx.arc(width-139,130,77,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(width-216,130);ctx.lineTo(width-62,130);ctx.stroke();
  ctx.fillStyle='#121a37';ctx.beginPath();ctx.arc(width-139,130,19,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
  ctx.textBaseline='top';
  const text=(value,x,y,weight,size,color='#f8faff')=>{font(weight,size);ctx.fillStyle=color;ctx.fillText(value,x,y);};
  text('POKÉCOMMAND  /  '+(raid?'RAID FIELD GUIDE':'EVENT FIELD GUIDE'),side,48,750,25,accent);
  text(clip(model.eyebrow,58).toUpperCase(),side,105,700,26,secondary);
  titleLines.forEach((line,i)=>text(line,side,149+74*i,800,66));
  let y=top;
  for(const block of parts){
   const h=80+block.lines.length*40;
   ctx.fillStyle='#202b4c';if(ctx.roundRect){ctx.beginPath();ctx.roundRect(side,y,body,h,19);ctx.fill();}else ctx.fillRect(side,y,body,h);
   ctx.fillStyle=accent;ctx.fillRect(side+22,y+24,4,h-48);
   text(block.key.toUpperCase(),side+46,y+20,750,25,accent);
   block.lines.forEach((line,i)=>text(line,side+46,y+61+i*40,500,29));
   y+=h+16;
  }
  text(sources.length?'SOURCE REFERENCES':'POKÉMON GO COMMUNITY GUIDE',side,y+10,700,20,secondary);
  sources.forEach((line,i)=>text(line,side,y+44+31*i,500,21,'#ced9f5'));
  text('Encounter details and odds can change. Check Pokémon GO.',side,height-34,500,19,'#9daccc');
  return {width,height};
 }
 async function exportGraphic(button,status){
  const payload=JSON.parse(button.dataset.pcInfographic);
  const card=payload.kind==='raid'?raidCard(payload):eventCard(payload);
  const canvas=document.createElement('canvas');
  draw(canvas,card);
  const url=canvas.toDataURL('image/png');
  if(!url.startsWith('data:image/png;base64,'))throw Error('PNG unavailable');
  const filename='pokecommand-'+card.kind+'-'+slug(card.title)+'.png';
  if(button.dataset.pcInfographicAction==='share'){
   // Build the File synchronously so the initial tap can open the iOS share sheet.
   const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
   const files=[new File([bytes],filename,{type:'image/png'})];
   try{
    // Pass only the file: an added title or URL can change the available targets.
    if(!navigator.canShare({files})){
     if(status)status.textContent='Image sharing is unavailable here. Use Download infographic.';
     return;
    }
    if(status)status.textContent='';
    await navigator.share({files});
   }catch(error){
    if(status&&error?.name!=='AbortError')status.textContent='Could not open sharing. Use Download infographic.';
   }
   return;
  }
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  document.body.append(link);link.click();link.remove();
  if(status)status.textContent='PNG download started.';
 }
 const api={eventCard,raidCard,draw,safeSource,slug};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.document.addEventListener('click',async event=>{
  const button=event.target.closest?.('button[data-pc-infographic]');
  if(!button)return;
  const status=button.parentElement?.querySelector('[data-pc-infographic-status]');
  try{await exportGraphic(button,status)}catch{
   if(status)status.textContent='Could not make the image. Try again.';
  }
 });
})(globalThis);
