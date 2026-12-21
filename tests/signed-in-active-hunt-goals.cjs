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
const ctx=vm.createContext({tab:'Hunts',esc:String,document:{querySelectorAll:()=>fakeRows,getElementById:id=>id==='clearActiveHuntSearch'?clear:empty}});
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
