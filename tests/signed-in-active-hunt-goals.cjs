const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const a=src.indexOf('function huntCompleted('),end=src.indexOf('function huntCount(value)',a);
assert.ok(a>=0&&end>a);
const fakeRows=['shiny','hundo','shundo'].map((goal,i)=>({dataset:{activeHuntGoal:goal,activeHuntName:['Flabébé','Ho-Oh','Kyurem'][i]},hidden:false}));
const empty={hidden:true};
const clear={hidden:true};
const completedRows=['Eevee','Ho-Oh'].map(name=>({dataset:{completedHuntName:name},hidden:false}));
const ctx=vm.createContext({tab:'Hunts',esc:String,document:{querySelectorAll:s=>s.includes('completedHuntRows')?completedRows:fakeRows,getElementById:id=>id.startsWith('clear')?clear:empty}});
vm.runInContext(src.slice(a,end),ctx);
test('active hunt goal filter counts legacy shiny and keeps completed state independent',()=>{
 const hunts=[{name:'Legacy'},{name:'New hundo',goal:'hundo'},{name:'New shundo',goal:'shundo'}];
 let html=ctx.renderActiveHuntList(hunts,h=>h.name);
 assert.match(html,/All goals \(3\).*Shiny \(1\).*Hundo \(1\).*Shundo \(1\)/);
 ctx.setActiveHuntGoal('hundo');
 assert.deepEqual(fakeRows.map(r=>r.hidden),[true,false,true]);
 assert.equal(empty.hidden,true);
 assert.equal(vm.runInContext('completedHuntGoal',ctx),'all');
 html=ctx.renderActiveHuntList(hunts,h=>h.name);
 assert.match(html,/data-active-hunt-goal="shiny" data-active-hunt-name="Legacy" hidden/);
 assert.match(html,/data-active-hunt-goal="hundo" data-active-hunt-name="New hundo">New hundo/);
 assert.match(ctx.renderActiveHuntList([hunts[0]],h=>h.name),/id="activeHuntGoalEmpty" class="muted" role="status">/);
 // A new, edited or reopened hunt outside the filter must not disappear.
 ctx.revealActiveHuntGoal(hunts[2]);
 assert.equal(vm.runInContext('activeHuntGoal',ctx),'all');
 ctx.setActiveHuntGoal('constructor');
 assert.equal(vm.runInContext('activeHuntGoal',ctx),'all');
 assert.deepEqual(hunts,[{name:'Legacy'},{name:'New hundo',goal:'hundo'},{name:'New shundo',goal:'shundo'}]);
});

test('name search works with goal filters and existing hunts stay visible after explicit navigation',()=>{
 assert.equal(ctx.activeHuntNameMatches('Flabébé','flabebe'),true);
 assert.equal(ctx.activeHuntNameMatches('Crowned Sword Zacian','zacian crown'),true);
 ctx.setActiveHuntSearch('ho oh');
 assert.deepEqual(fakeRows.map(r=>r.hidden),[true,false,true]);
 assert.equal(empty.textContent,'1 matching active hunt');
 assert.equal(clear.hidden,false);
 ctx.setActiveHuntGoal('shiny');
 assert.deepEqual(fakeRows.map(r=>r.hidden),[true,true,true]);
 assert.match(empty.textContent,/No active hunts match this name and goal/);
 ctx.revealActiveHuntGoal({name:'Kyurem',goal:'shundo'});
 assert.equal(vm.runInContext('activeHuntGoal',ctx),'all');
 assert.equal(vm.runInContext('activeHuntQuery',ctx),'');
 assert.equal(vm.runInContext('completedHuntGoal',ctx),'all');
});

test('completed name search stays separate and keeps a goal subset intact',()=>{
 const hunts=[{name:'Eevee'},{name:'Ho-Oh'}];
 ctx.setCompletedHuntSearch('Ho oh');
 assert.equal(vm.runInContext('activeHuntQuery',ctx),'');
 assert.deepEqual(completedRows.map(r=>r.hidden),[true,false]);
 assert.equal(empty.textContent,'1 matching completed hunt');
 assert.match(ctx.renderCompletedHuntList(hunts,'shiny',h=>h.name),/data-completed-hunt-name="Eevee" hidden/);
 assert.match(ctx.renderCompletedHuntList([hunts[0]],'shiny',h=>h.name),/No completed hunts match this name and goal/);
 assert.deepEqual(hunts,[{name:'Eevee'},{name:'Ho-Oh'}]);
 ctx.setCompletedHuntSearch('');
 assert.deepEqual(completedRows.map(r=>r.hidden),[false,false]);
 assert.equal(clear.hidden,true);
});

test('hunt search knows explicit Nidoran forms and punctuation-free spellings',()=>{
 const match=ctx.activeHuntNameMatches;
 for(const query of ['nidoran♀','Nidoran ♀','Nidoran F','nidoran-female']){
  assert.equal(match('Nidoran♀',query),true,query);
  assert.equal(match('Nidoran♂',query),false,query);
 }
 for(const query of ['nidoran♂','Nidoran ♂','Nidoran M','Nidoran Male']){
  assert.equal(match('Nidoran♂',query),true,query);
  assert.equal(match('Nidoran♀',query),false,query);
 }
 assert.equal(match('Nidoran♀','nidoran'),true);
 assert.equal(match('Nidoran♂','nidoran'),true);
 assert.equal(match('Nidoran F','Nidoran♀'),true);
 assert.equal(match('Nidoran♀','nidoran fire'),false);
 assert.equal(match("Galarian Farfetch’d",'farfetchd'),true);
 assert.equal(match('Ho-Oh','hooh'),true);
 assert.equal(match('Ho Oh','hooh'),false);
});
