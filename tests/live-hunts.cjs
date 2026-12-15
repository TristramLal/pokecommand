const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const hunt={id:'old-hunt',name:'Shadow Tornadus',normal:55,shiny:6,history:[{shiny:true,time:'2026-11-18T08:00:00Z'}]};
const initial=structuredClone(hunt);
const collection=[{id:'existing-pokemon',name:'Eternatus'}];
const data={hunts:[hunt],pokemon:structuredClone(collection),community:[]};
let fail=true,confirmed=true,writes=0,stored=null;
const ctx=vm.createContext({KEY:'pokecommand:data:v1',data,render:()=>{},alert:()=>{},confirm:()=>confirmed,localStorage:{setItem(key,value){
 assert.equal(key,'pokecommand:data:v1');
 if(fail)throw Error('quota');
 writes++;
 stored=JSON.parse(value);
}}});
ctx.reportCollectionSaveError=()=>{};
ctx.writeCollection=()=>ctx.localStorage.setItem(ctx.KEY,JSON.stringify(ctx.data));
vm.runInContext(html.slice(html.indexOf('function huntCompleted('),html.indexOf('function modal(')),ctx);
assert.equal(ctx.huntCompleted(hunt),false);
assert.equal(ctx.completeHunt(hunt.id),false);
assert.deepEqual(hunt,initial,'Failed completion leaves old hunts unchanged');
assert.equal(ctx.addRaid(hunt.id,true),false);
assert.equal(ctx.undoRaid(hunt.id),false);
assert.deepEqual(hunt,initial,'Failed raid changes leave counts and history unchanged');
fail=false;
confirmed=false;
assert.equal(ctx.completeHunt(hunt.id),false);
assert.equal(writes,0);
confirmed=true;
assert.equal(ctx.completeHunt(hunt.id),true);
assert.equal(ctx.huntCompleted(stored.hunts[0]),true);
assert.deepEqual(stored.pokemon,collection);
assert.deepEqual(Object.fromEntries(Object.entries(stored.hunts[0]).filter(([key])=>key!=='completedAt')),initial);
assert.equal(ctx.addRaid(hunt.id,false),false);
assert.equal(ctx.undoRaid(hunt.id),false);
assert.equal(writes,1);
assert.equal(ctx.reopenHunt(hunt.id),true);
assert.equal(ctx.huntCompleted(stored.hunts[0]),false);
assert.deepEqual(stored.hunts[0].history,initial.history);
assert.deepEqual(stored.pokemon,collection);
const typed={id:'typed',name:'Eevee',goal:'shundo',normal:4,shiny:1,hundo:2,history:[]};
data.hunts.push(typed);
const plain=v=>JSON.parse(JSON.stringify(v));
const rateFixtures=[
 [{raids:0,shundos:0},'—'],
 [{raids:4320,shundos:0},'0.0%'],
 [{raids:4320,shundos:1},'0.023%'],
 [{raids:100000,shundos:1},'0.001%'],
 [{raids:100001,shundos:1},'&lt;0.001%'],
 [{raids:10,shundos:1},'10.0%']
];
for(const [counts,expected] of rateFixtures){
 const text=ctx.huntStats({shinies:0,hundos:0,...counts},'shundo');
 assert.ok(text.includes('<b>'+expected+'</b><small>Observed rate</small>'),text);
}
assert.equal(ctx.huntGoal(hunt),'shiny');
assert.equal(ctx.huntGoal(typed),'shundo');
assert.equal(ctx.huntGoal({goal:'constructor'}),'shiny');
assert.equal(ctx.addRaid(typed.id,'hundo'),true);
assert.equal(ctx.addRaid(typed.id,'shundo'),true);
assert.deepEqual(plain(ctx.huntTotals([typed])),{raids:9,shinies:2,hundos:4,shundos:1},'Each encounter counts once; shundo qualifies for all three goals');
assert.deepEqual(plain(typed.history.map(t=>t.outcome)),['hundo','shundo']);
assert.equal(ctx.undoRaid(typed.id),true);
assert.deepEqual(plain(ctx.huntTotals([typed])),{raids:8,shinies:1,hundos:3,shundos:0});
assert.equal(ctx.addRaid(typed.id,'__proto__'),false);
delete typed.shundo;
fail=true;
const beforeFailed=structuredClone(typed);
assert.equal(ctx.addRaid(typed.id,'shundo'),false);
assert.deepEqual(plain(typed),beforeFailed,'A failed first shundo does not add fields or mutate history');
fail=false;
assert.equal(ctx.undoRaid(hunt.id),true,'Original boolean-only history still undoes the right counter');
assert.equal(hunt.shiny,5);
assert.deepEqual(stored.pokemon,collection);
assert.match(html,/<h3>Active hunts<\/h3>/);
assert.match(html,/Completed hunts/);
assert.match(html,/Complete hunt/);
assert.match(html,/Reopen hunt/);
assert.match(html,/data\.hunts\.filter\(h=>!huntCompleted\(h\)\)\.length\+.*Active hunts/);

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const h={...initial,completedAt:'2026-12-02T00:00:00Z'};
 const second={id:'second',name:'Kyurem',normal:'9',shiny:'1',completedAt:'2026-12-01T00:00:00Z'};
 const empty={id:'empty',name:'No raids',normal:0,shiny:0,completedAt:'2026-11-28T00:00:00Z'};
 const active={id:'active',name:'Reshiram',goal:'hundo',normal:20,shiny:20,hundo:10};
 const data={hunts:[active,empty,second,h]};
 const input=structuredClone(data);
 const context=vm.createContext({data,tab:'Hunts',out:'',
  card:(title,body)=>'<section><h3>'+title+'</h3>'+body+'</section>',
  btn:(label)=>'<button>'+label+'</button>',esc:String});
 vm.runInContext(source.slice(source.indexOf('function huntCompleted('),source.indexOf('function setHuntCompleted(')),context);
 const block=source.slice(source.indexOf("if(tab==='Hunts'){"),source.indexOf("if(tab==='Pokémon'){"));
 const render=()=>{vm.runInContext(block,context);return context.out};
 let output=render();
 const summary=()=>output.split('<h3>Lifetime shiny hunt totals')[1].split('</section>')[0];
 assert.match(output,/<h3>Active hunts<\/h3>.*?Reshiram.*?>10<.*?Hundos/);
 assert.match(output,/<details class="card hunt-completed"><summary><strong>Completed hunts \(3\)<\/strong><\/summary>/);
 assert.ok(output.indexOf('Completed hunts (3)')<output.indexOf('Shadow Tornadus'));
 assert.match(summary(),/Completed hunts only.*>71<.*>7<.*>9\.9%<.*Observed rate/);
 assert.match(output,/<h3>Shadow Tornadus<\/h3>.*?>61<.*?>6<.*?>9\.8%</);
 assert.match(output,/<h3>No raids<\/h3>[^]*?>—<\/b>/);
 assert.ok(output.indexOf('Shadow Tornadus')<output.indexOf('Kyurem'));
 assert.deepEqual(data,input,'Rendering does not change stored records or order');
 h.completedAt=null;
 output=render();
 assert.match(summary(),/>10<.*>1<.*>10\.0%</);
 h.completedAt='2026-12-03T00:00:00Z';
 output=render();
 assert.match(summary(),/>71<.*>7<.*>9\.9%</);
 data.hunts=[active];
 output=render();
 assert.doesNotMatch(output,/Lifetime .* hunt totals/);
 assert.match(output,/Completed hunts \(0\)/);
}
console.log('Hunt goals, single-count logging, old-history undo, goal summaries and completed disclosure passed');
