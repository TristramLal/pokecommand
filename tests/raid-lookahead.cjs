const test=require('node:test');
const assert=require('node:assert/strict');
const raid=require('../raid-schedule.js');
const now=Date.parse('2026-12-23T07:00:00+10:00');
test('separates raid passes and particles and only includes confirmed qualifying tiers',()=>{
 const raidRows=raid.lookahead(null,now,{resource:'raid'});
 assert.ok(raidRows.some(r=>r.name==='Lugia'&&r.cp.normal===2115&&r.cp.boosted===2645));
 assert.ok(raidRows.every(r=>r.kind!=='Max'));
 const max=raid.lookahead(null,now,{resource:'max'});
 assert.equal(max.length,13);
 assert.ok(max.every(r=>r.kind==='Max'&&r.tier==='3'&&r.community));
 assert.ok(max.some(r=>r.name==='Dynamax Chansey'));
 const next=raid.lookahead(null,now,{week:1,resource:'raid'});
 assert.ok(next.some(r=>r.name==='Mega Falinks'));
 assert.ok(!next.some(r=>r.name==='Lugia'));
});
test('distinguishes expiring exact sessions from boss availability',()=>{
 const end=Date.parse('2026-12-23T19:00:00+10:00');
 assert.equal(raid.lookahead(null,end-1).find(r=>r.name==='Lugia').session.end,end);
 assert.equal(raid.lookahead(null,end).find(r=>r.name==='Lugia').session,null);
});
test('future Max catch CP has no raid weather boost and Shadow shiny stays unconfirmed',()=>{
 const future=Date.parse('2027-01-07T08:00:00+10:00');
 const max=raid.lookahead(null,future,{week:1,resource:'max',goal:'hundo'});
 assert.deepEqual(max.find(r=>r.name==='Gigantamax Inteleon').cp,{normal:1693});
 assert.equal(raid.lookahead(null,future,{goal:'shiny'}).some(r=>r.name==='Shadow Palkia'),false);
 assert.equal(raid.lookahead(null,future,{goal:'hundo'}).some(r=>r.name==='Shadow Palkia'),true);
});
test('collection hints require exact form and correct known goal',()=>{
 const lugia=raid.lookahead(null,now,{goal:'hundo'}).find(r=>r.name==='Lugia');
 const logged={name:'Lugia',atk:15,def:'15',hp:15,flags:'Shiny'};
 assert.equal(raid.lookaheadOwned(lugia,logged,'hundo'),true);
 assert.equal(raid.lookaheadOwned(lugia,{...logged,hp:14},'hundo'),false);
 assert.equal(raid.lookaheadOwned(lugia,{...logged,flags:'Shadow, Shiny'},'shiny'),false);
 assert.equal(raid.lookaheadOwned(lugia,{...logged,form:'Unknown'},'shiny'),false);
});
test('quick role selection prefers three distinct entries and respects known Max move mechanics',()=>{
 const fixtures=[
  {id:'a',name:'Eternatus',fast:'Poison Jab',maxAttack:3,maxGuard:3},
  {id:'b',name:'Dragonite',flags:'Dynamax',fast:'Dragon Tail',maxAttack:2},
  {id:'c',name:'Chansey',flags:'Dynamax',fast:'Hidden Power',maxSpirit:3}
 ];
 const entries=fixtures.map((p,i)=>({p,max:raid.maxProfile(p,['Poison','Dragon','Fire'][i],['Dragon'])}));
 assert.equal(entries[0].max.type,'Dragon');
 assert.equal(entries[2].max.type,'Normal');
 assert.deepEqual(raid.maxQuickPicks(entries,true).map(x=>[x.role,x.p.id]),[['attack','b'],['guard','a'],['spirit','c']]);
});
