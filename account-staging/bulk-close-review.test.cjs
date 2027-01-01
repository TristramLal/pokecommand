const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'bulk-close-review.js'),'utf8');

function fixture(){
 let activePanel=null,closed=0,focused=0;
 const state={rows:[{name:'Synthetic Eevee',blob:new Blob(['sample'])}]};
 const row=()=>({focus(){focused++}});
 const make=tag=>({
  tag,dataset:{},children:[],isConnected:false,onclick:null,
  setAttribute(){},append(...nodes){this.children.push(...nodes)},
  querySelector(needle){return this.querySelectorAll('button').find(b=>needle==='[data-bulk-continue-review]'&&Object.hasOwn(b.dataset,'bulkContinueReview'))},
  querySelectorAll(needle){return needle==='button'?this.children.flatMap(n=>n.tag==='button'?[n]:n.querySelectorAll(needle)):[]},
  focus(){focused++},scrollIntoView(){},
  click(){this.onclick?.()},
  remove(){this.isConnected=false;if(activePanel===this)activePanel=null},
 });
 const dialog={open:true,querySelector(needle){return needle==='#bulkResults'?root:needle==='[data-bulk-close-review]'?activePanel:null},contains:()=>true};
 const root={closest:()=>dialog,before(panel){panel.isConnected=true;activePanel=panel},querySelector:()=>row()};
 const ctx=vm.createContext({bulkState:state,document:{activeElement:row(),createElement:make},requestAnimationFrame:fn=>fn(),bulkCloseGuide:()=>{closed++}});
 vm.runInContext(code,ctx);
 return {ctx,state,root,dialog,get panel(){return activePanel},get closed(){return closed},get focused(){return focused}};
}
test('superseded close confirmation detaches callbacks and cannot discard the same live review later',()=>{
 const f=fixture(),original=f.state.rows;
 assert.equal(f.ctx.bulkAskBeforeClosing(f.root),true);
 const panel=f.panel,buttons=panel.querySelectorAll('button'),staleDiscard=buttons[1].onclick,staleKeep=buttons[0].onclick;
 assert.equal(f.ctx.bulkAskBeforeClosing(f.root),true);
 assert.equal(f.panel,panel);
 f.ctx.bulkDismissCloseReview(f.root);
 assert.equal(f.panel,null);assert.equal(panel.bulkCloseRoot,null);
 assert.ok(buttons.every(b=>b.onclick===null));
 assert.equal(f.state.rows,original);assert.equal(f.state.rows[0].blob.size,6);
 staleDiscard();staleKeep();
 assert.equal(f.closed,0);assert.equal(f.panel,null);
 assert.equal(f.ctx.bulkAskBeforeClosing(f.root),true);
 f.panel.querySelectorAll('button')[1].click();
 assert.equal(f.closed,1);assert.equal(f.panel,null);
});
test('keeping a live review returns focus without dropping rows; old root cannot dismiss the active question',()=>{
 const f=fixture(),original=f.state.rows,other={closest:()=>f.dialog};
 f.ctx.bulkAskBeforeClosing(f.root,{});
 const panel=f.panel;
 f.ctx.bulkDismissCloseReview(other);assert.equal(f.panel,panel);
 const focusBefore=f.focused;
 panel.querySelectorAll('button')[0].click();
 assert.equal(f.panel,null);assert.equal(f.state.rows,original);assert.equal(f.closed,0);assert.ok(f.focused>focusBefore);
});
test('compiled review exit paths explicitly release the sibling confirmation without touching source data',()=>{
 const build=fs.readFileSync(path.join(__dirname,'build.mjs'),'utf8');
 const replacement=fs.readFileSync(path.join(__dirname,'bulk-replace-review.js'),'utf8');
 const rescan=fs.readFileSync(path.join(__dirname,'video-rescan-confirm.js'),'utf8');
 assert.match(build,/function bulkCancelGuide\(root,reason\)\{\\n bulkDismissSourceReplacement\(root\);bulkDismissCloseReview\(root\);/);
 assert.match(build,/async function bulkCommit\(confirmed=null\)[\s\S]*?bulkDismissSourceReplacement\(root\);bulkDismissCloseReview\(root\);/);
 assert.match(replacement,/if\(current\)\{\s*if\(typeof bulkDismissCloseReview==='function'\)bulkDismissCloseReview\(root\);/);
 assert.match(rescan,/if\(restart\?\.root===root&&restart\?\.source===source&&restart\?\.rows===rows\)\{\s*if\(typeof bulkDismissCloseReview==='function'\)bulkDismissCloseReview\(root\);/);
});
