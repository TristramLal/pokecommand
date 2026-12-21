const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

test('collection filtering calls type resolution only for reachable candidates',()=>{
 const visited=[];
 const scope=vm.createContext({
  matchesCollectionSearch:(p,dex,term)=>term[0]==='#'?Number(term.slice(1))===dex:p.name.toLowerCase().includes(term),
  dexNumber:p=>p.dex,
  matchCollectionStatus:(p,flag)=>!flag||p.flag===flag,
  pokeIVTotal:p=>p.iv??null,
  resolvedPokemonTypes:p=>{visited.push(p.id);return {types:p.types}},
 });
 vm.runInContext(readFileSync(path.join(__dirname,'collection-filter-work.js'),'utf8'),scope);
 const run=(rows,filters,term='')=>rows.filter(p=>scope.accountCollectionFilterMatch(p,filters,term)).map(p=>p.id);
 const p=(id,data)=>({id,name:'Growlithe',dex:58,flag:'Shiny',iv:45,cp:400,types:['Fire'],...data});
 const rows=[p('eligible'),p('too-low',{cp:199}),p('too-high',{cp:901}),p('unknown-iv',{iv:null}),
  p('low-iv',{iv:42}),p('wrong-status',{flag:''}),p('wrong-type',{types:['Water']}),
  ...Array.from({length:1000},(_,i)=>p('other-'+i,{name:'Pikachu',dex:25,types:['Electric']}))];
 const filters={flag:'Shiny',minCP:'200',maxCP:'900',minIV:'45'};
 assert.deepEqual(run(rows,filters,'growlithe'),['eligible','wrong-type']);
 assert.deepEqual(visited,[],'no type filter makes every type lookup unnecessary');
 assert.deepEqual(run(rows,{...filters,type:'fIrE'},'growlithe'),['eligible']);
 assert.deepEqual(visited,['eligible','wrong-type'],'name, status and numeric filters discard other candidates first');
 visited.length=0;
 assert.equal(run(rows,{type:'Electric'},'#0025').length,1000);
 assert.equal(visited.length,1000);
});
