const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const RaidSchedule=require('../raid-schedule.js'),src=fs.readFileSync('index.html','utf8');
const ctx=vm.createContext({RaidSchedule,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),
 raidDisclosure:(key,title,body,expanded)=>'<details data-key="'+key+'"'+(expanded.has(key)?' open':'')+'><summary>'+title+'</summary>'+body+'</details>',
 raidCatchHTML:(name,kind)=>String(RaidSchedule.catchCP(name,kind).normal),
 raidInfographic:(row,name,rotation)=>'<button data-poster="'+name+'" data-shiny="'+RaidSchedule.rotationMemberShiny(row,name)+'" data-rotation="'+rotation+'">Infographic</button>'});
vm.runInContext(src.slice(src.indexOf('function raidShinyBadge('),src.indexOf('function raidFeaturedAttack(')),ctx);
const names=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
const row={id:'fixture',kind:'Standard',tier:'5',names,shinyNames:[names[0],names[2]]};
test('exact grouped cards show individual plans, conditional shiny labels, catch CP and poster for each displayed boss',()=>{
 assert.match(ctx.raidRotationShinySummary(row),/2 of 3 listed bosses shiny possible/);
 assert.match(ctx.raidRotationShinySummary({...row,names:[names[0],names[2]]}),/All listed bosses shiny possible/);
 assert.equal(ctx.raidRotationShinySummary({...row,names:[names[1]]}),'');
 const html=ctx.raidRotationBossCards(row,new Set(['rotation-boss:fixture:'+names[2]]));
 const cards=html.match(/<article[\s\S]*?<\/article>/g);
 assert.equal(cards.length,3);
 for(const [i,card] of cards.entries()){
  assert.ok(card.includes('data-rotation-boss="'+names[i]+'"'));assert.ok(card.includes('aria-label="Plan battle against '+names[i]+'"'));
  assert.ok(card.includes('data-poster="'+names[i]+'" data-shiny="'+(i!==1)+'" data-rotation="true"'));
  assert.ok(card.includes(String(RaidSchedule.catchCP(names[i],'Standard').normal)));
  assert.equal(card.includes('>Shiny possible<'),i!==1);assert.equal(card.includes('" open>'),i===2);
 }
});
test('rotation phase changes at announced start and invalidates cached view',()=>{
 const start=Date.parse('2026-12-30T06:00:00+10:00');
 assert.equal(ctx.raidRotationPhase({start},start-1),'Upcoming rotation');
 assert.equal(ctx.raidRotationPhase({start},start),'Current rotation');
 assert.match(src,/rotations\.map\(r=>raidRotationPhase\(r,now\)\)/);
});
