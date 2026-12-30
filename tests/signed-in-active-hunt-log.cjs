const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const a=src.indexOf('const huntCountKeys='),b=src.indexOf('function huntTallyButton(',a);
assert.ok(a>=0&&b>a);
const ctx=vm.createContext({esc:String});
vm.runInContext(src.slice(a,b),ctx);
test('active hunt history shows just recent logged outcomes and supports legacy entries',()=>{
 const history=[{outcome:'shiny'},{outcome:'hundo'},...Array.from({length:5},()=>({outcome:'normal'})),
  {outcome:'unsafe&value'},{shiny:true},{outcome:'shundo',time:'2026-12-21T04:00:00Z'}];
 const hunt={id:'sample',normal:50,history};
 const initial=structuredClone(hunt);
 const html=ctx.activeHuntHistory(hunt,true);
 assert.match(html,/data-hunt-log="sample" open><summary>Recent encounters/);
 assert.match(html,/<li>Shundo · .*<li>Shiny<\/li><li>Normal/);
 assert.doesNotMatch(html,/Hundo|unsafe|#\d/);
 assert.match(ctx.activeHuntHistory(hunt),/data-hunt-log="sample"><summary>/);
 assert.equal(ctx.activeHuntHistory({id:'legacy',normal:42}), '');
 assert.deepEqual(hunt,initial);
 assert.match(src,/details\[open\]\[data-hunt-log\]/);
});

test('an unrecognised latest imported history entry is not advertised as undoable',()=>{
 const hunt={id:'sample',normal:2,history:[{outcome:'normal'},{outcome:'unknown',shiny:true}]};
 const html=ctx.activeHuntHistory(hunt);assert.match(html,/latest imported result is unknown/);assert.doesNotMatch(html,/Undo removes the most recent entry/);assert.match(html,/<li>Normal<\/li>/);
 assert.match(ctx.activeHuntHistory({id:'bad',history:[{outcome:'unknown'}]}),/latest imported result is unknown/);
});
