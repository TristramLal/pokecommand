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
 const html=readFileSync(path.join(__dirname,'../index.html'),'utf8');
 vm.runInContext(html.slice(html.indexOf('function collectionKnownPositiveInteger('),html.indexOf('function collectionNumericTerm(')),scope);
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

test('CP bounds match only known positive integer observations, consistent with pasted GO search',()=>{
 const scope=vm.createContext({
  matchesCollectionSearch:()=>true,dexNumber:()=>25,matchCollectionStatus:()=>true,
  pokeIVTotal:()=>45,resolvedPokemonTypes:()=>({types:['Electric']})
 });
 const html=readFileSync(path.join(__dirname,'../index.html'),'utf8');
 vm.runInContext(html.slice(html.indexOf('function matchesCollectionSearch('),html.indexOf('function filterPokemon(')),scope);
 vm.runInContext(readFileSync(path.join(__dirname,'collection-filter-work.js'),'utf8'),scope);
 const rows=[
  {id:'ten',cp:10},{id:'low',cp:' 300 '},{id:'upper',cp:1500},{id:'high',cp:1501},
  {id:'none'},{id:'blank',cp:''},{id:'null',cp:null},{id:'negative',cp:-20},
  {id:'zero',cp:0},{id:'false',cp:false},{id:'hex',cp:'0x12'},{id:'exponent',cp:'1e3'},
  {id:'fraction',cp:100.5},{id:'array',cp:[100]},{id:'huge',cp:Number.MAX_SAFE_INTEGER+1}
 ];
 const original=JSON.stringify(rows);
 const filter=f=>rows.filter(p=>scope.accountCollectionFilterMatch(p,f,'')).map(p=>p.id);
 // The filter and equivalent GO query use the same known CP semantics.
 const search=q=>rows.filter(p=>scope.collectionNumericTerm(p,25,q)).map(p=>p.id);
 assert.deepEqual(filter({maxCP:'1500'}),['ten','low','upper']);
 assert.deepEqual(filter({maxCP:'1500'}),search('cp-1500'));
 assert.deepEqual(filter({minCP:'300'}),['low','upper','high']);
 assert.deepEqual(filter({minCP:'300'}),search('cp300-'));
 assert.deepEqual(filter({minCP:'300',maxCP:'1500'}),search('cp300-1500'));
 assert.deepEqual(filter({}),rows.map(p=>p.id),'unknown CP remains visible without CP bounds');
 assert.deepEqual(filter({minCP:'0'}),search('cp0-'));
 assert.equal(JSON.stringify(rows),original);
});
