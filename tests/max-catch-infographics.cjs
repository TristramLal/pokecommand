const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const RaidSchedule=require('../raid-schedule.js'),{raidCard,statsFor,draw}=require('../infographics.js'),{artwork}=require('../pokemon-artwork.js');
const html=fs.readFileSync('index.html','utf8');
const ctx=vm.createContext({RaidSchedule,esc:String,infographicButton:x=>x,raidRotationDate:{format:()=>''},raidCompactWindow:()=>''});
vm.runInContext(html.slice(html.indexOf('function raidCatchHTML('),html.indexOf('function raidShinyBadge(')),ctx);
test('Max catch references flow to the schedule and actual raid poster with no weather-boosted CP or guessed event odds',()=>{
 for(const [name,cp,conditional] of [['Gigantamax Inteleon',1693,true],['Dynamax Beldum',558,false],['Dynamax Chansey',717,false],['Gigantamax Toxtricity',1486,false],['Dynamax Roggenrola',688,true],['Dynamax Slowpoke',700,true],['Dynamax Mareanie',555,true],['Dynamax Trapinch',728,true]]){
  const details=ctx.raidCatchHTML(name,'Max');
  assert.match(details,new RegExp('>'+cp+'<'));
  assert.match(details,/Level 20 Max Battle.*weather-boosted catch CP is not applicable/s);
  const payload=ctx.raidInfographic({name,kind:'Max',shiny:true});
  assert.equal(payload.cp.normal,cp);
  assert.equal(payload.cp.boosted,undefined);
  const model=raidCard(payload),stats=statsFor(model);
  assert.equal(model.stats.hundo,null);assert.equal(model.stats.conditionalHundo,conditional?216:null);
  assert.equal(stats[1][2],conditional?'~1 in 216':'Not verified');
  assert.equal(stats[2][1],'MAX HUNDO CP');assert.equal(stats[2][2],cp.toLocaleString('en-AU'));
  assert.equal(stats[3][2],'N/A');
  assert.ok(model.sources.includes(payload.cp.source));
  assert.match(model.parts.find(p=>p[0]==='100% IV catch CP')[1],/level 20 Max Battle.*not applicable/);
  if(conditional)assert.match(model.parts.find(p=>p[0]==='Hundo odds')[1],/if the usual.*not confirmed/);
  const draws=[],gradient={addColorStop(){}};
  const context=new Proxy({font:'',measureText(t){return {width:String(t).length*(Number(/(\d+)px/.exec(this.font)?.[1])||29)*.6}},fillText(t,x,y){draws.push({t,x,y})},createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get(o,k){return k in o?o[k]:()=>{}}});
  const canvas={getContext:()=>context};
  draw(canvas,model,[]);
  const text=draws.map(d=>d.t).join(' ');
  assert.match(text,/MAX HUNDO CP/);assert.ok(text.includes(cp.toLocaleString('en-AU')));assert.match(text,/N\/A/);assert.ok(!text.includes('Level 25 ·'));
  assert.ok(draws.every(d=>d.y>=0&&d.y<canvas.height));
 }
 assert.equal(ctx.raidCatchHTML('Dynamax Unknown','Max'),'');
 const unknown=raidCard(ctx.raidInfographic({name:'Dynamax Unknown',kind:'Max'}));
 assert.equal(statsFor(unknown)[2][2],'Not verified');assert.equal(statsFor(unknown)[3][2],'Not verified');
});
test('G-Max Toxtricity poster uses verified artwork without guessing a collection form, and distinguishes boosted/community cases',()=>{
 assert.equal(artwork({name:'Gigantamax Toxtricity'}),null);
 const model=raidCard(ctx.raidInfographic({name:'Gigantamax Toxtricity',kind:'Max',tier:'6',shiny:true,community:true}));
 assert.deepEqual(model.artwork,[{name:'Toxtricity (Amped Gmax)'},{name:'Toxtricity (Low Key Gmax)',shiny:true}]);
 assert.match(artwork({name:model.artwork[0].name}),/\/official-artwork\/10219\.png$/);
 assert.match(artwork({name:model.artwork[1].name,flags:'Shiny'}),/\/official-artwork\/shiny\/10228\.png$/);
 assert.match(model.parts.find(p=>p[0]==='Form reference')[1],/Either form may appear.*does not predict/);
 assert.match(model.parts.find(p=>p[0]==='Community listing')[1],/community-reported/);
 const froslass=raidCard(ctx.raidInfographic({name:'Mega Froslass',kind:'Mega',boosted:true,shiny:true}));
 assert.match(froslass.parts.find(p=>p[0]==='Shiny availability')[1],/Boosted shiny chance.*unconfirmed/);
 assert.equal(froslass.stats.ordinary,false);
 const lugia=raidCard(ctx.raidInfographic({name:'Lugia',kind:'Standard',tier:5,shiny:true}));
 assert.equal(statsFor(lugia)[2][2],'2,115');assert.equal(statsFor(lugia)[3][2],'2,645');assert.equal(statsFor(lugia)[1][2],'1 in 216');
});


test('exact January Max Monday shiny correction does not guess a tier or extend the 3-star+ Lookahead',()=>{
 for(const [species,day] of [['Roggenrola','04'],['Slowpoke','11'],['Mareanie','18'],['Trapinch','25']]){
  const boss='Dynamax '+species,date='2027-01-'+day,now=Date.parse(date+'T07:00:00+10:00');
  const event={category:'Max Mondays',title:boss+' during Max Monday',start_time:date+'T06:00:00',end_time:date+'T21:00:00',is_local_time:true,article_url:'https://leekduck.com/events/max-mondays-'+date+'/',details:{}};
  const normalize=e=>RaidSchedule.normalize({'Max Mondays':[e]})[0];
  const row=normalize(event);assert.equal(row.name,boss);assert.equal(row.tier,'');assert.equal(RaidSchedule.hasShiny(row),true);
  assert.ok(RaidSchedule.weak(boss).length>=3);
  const snapshot={checked:now,rows:[row]};
  assert.ok(RaidSchedule.visible(snapshot,now,'Max').some(r=>r.name===boss&&RaidSchedule.hasShiny(r)));
  assert.ok(!RaidSchedule.lookahead(snapshot,now,{goal:'hundo',resource:'max'}).some(r=>r.name===boss));
  assert.equal(RaidSchedule.hasShiny(normalize({...event,end_time:date+'T20:59:00'})),false);
  assert.equal(RaidSchedule.hasShiny(normalize({...event,article_url:'https://leekduck.com/events/other-session/'})),false);
 }
 assert.equal(RaidSchedule.lookaheadMaxCP('Dynamax Galarian Slowpoke','Max'),null);
});
