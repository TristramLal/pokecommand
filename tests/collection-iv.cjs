const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
for(const file of ['index.html','beta/index.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const ctx=vm.createContext({});
 for(const name of ['pokeTileIVLabel','pokeIVTotal']){
  const fn=html.split('\n').find(line=>line.startsWith('function '+name+'('));
  vm.runInContext(fn,ctx);
 }
 const label=ctx.pokeTileIVLabel;
 assert.match(label({atk:15,def:15,hp:15}),/>100% IV</);
 assert.match(label({atk:'15',def:15,hp:'14'}),/>98% IV</);
 assert.match(label({atk:0,def:'0',hp:0}),/>0% IV</);
 for(const hp of [undefined,null,'',' ',false,'oops',1.5,-1,16]) assert.equal(label({atk:15,def:15,hp}),'');
 vm.runInContext("const esc=s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;')",ctx);
 vm.runInContext(html.slice(html.indexOf('function collectionFormLabel('),html.indexOf('function pokeTileIVLabel(')),ctx);
 const form=ctx.collectionFormLabel;
 for(const [p,want] of [
  [{name:'Necrozma',form:'dusk mane'},'Fused · Dusk Mane'],
  [{name:'Dawn Wings Necrozma'},'Fused · Dawn Wings'],
  [{name:'Necrozma (Dusk Mane)',form:'Fused'},'Fused · Dusk Mane'],
  [{name:'Black Kyurem',form:'Normal'},'Fused · Black'],
  [{name:'Kyurem (White)'},'Fused · White'],
  [{name:'Therian Forme Landorus'},'Therian'],
  [{name:'Tornadus',form:'Therian Forme'},'Therian'],
  [{name:'Thundurus (Incarnate Forme)'},'Incarnate'],
  [{name:'Crowned Sword Zacian'},'Crowned Sword'],
  [{name:'Zacian (Crowned Sword)'},'Crowned Sword'],
  [{name:'Rotom',form:'Wash'},'Wash'],
  [{name:'Zacian Crowned Shield'},''],
  [{name:'Eevee (Shiny)',form:'Normal'},''],
  [{name:'Pikachu',nickname:'Black Kyurem',flags:'Shiny'},''],
  [{name:'Pikachu',form:'constructor'},'constructor'],
 ]){const before={...p};assert.equal(form(p),want);assert.deepEqual(p,before);}
 vm.runInContext(html.slice(html.indexOf('function matchesCollectionSearch('),html.indexOf('function filterPokemon(')),ctx);
 const search=(term,dex,record={name:'Pikachu',nickname:'Weekend buddy',form:'Normal'})=>ctx.matchesCollectionSearch(record,dex,term);
 assert.equal(search('#0025',25),true,'The displayed padded Dex number is searchable');
 assert.equal(search('#25',251),false,'Prefixed Dex numbers are exact, not partial IDs');
 assert.equal(search('# 0025',25),true);
 assert.equal(search('#0025',null),false);
 assert.equal(search('weekend buddy',25),true);
 assert.equal(search('pika',25),true);
 assert.equal(search('25',25),true,'Unprefixed search stays backward compatible');
 assert.equal(ctx.collectionFormBadge(''),'');
 assert.match(ctx.collectionFormBadge('<form>'),/&lt;form&gt;/);
 assert.ok(html.includes("esc(p.name)+pokeTileIVLabel(p)"));
 assert.match(html,/id="collectionImport"><summary>Import<\/summary>/);
 assert.match(html,/aria-label="Collection layout"/);
 assert.match(html,/collection-compact/);
 assert.doesNotMatch(html,/Pokédex # unknown/);
}
console.log('Stable and beta collection tile form and IV labels passed');

for(const file of ['index.html','beta/index.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const make=()=>{
  const controls=Object.fromEntries(['#search','#pokeSort','#pokeType','#pokeFlag','#pokeIV','#pokeMinCP','#pokeMaxCP','#clearCollectionSearch'].map(id=>[id,{value:'',focus(){this.focused=true}}]));
  const panel={open:false,isConnected:true,addEventListener(name,fn){assert.equal(name,'toggle');this.toggle=fn;}};
  const root={querySelector:id=>id==='.filter-panel'?panel:controls[id]};
  return {root,panel,controls};
 };
 let {root,panel,controls}=make();
 const filtered=[];
 const state=vm.createContext({document:{querySelector:id=>root.querySelector(id),getElementById:id=>root.querySelector('#'+id)},filterPokemon:(q)=>filtered.push(q)});
 vm.runInContext(html.slice(html.indexOf('const collectionFilterDefaults='),html.indexOf('function collectionFormLabel(')),state);
 state.mountCollectionFilters(root);
 assert.equal(controls['#search'].value,'');
 assert.equal(controls['#pokeSort'].value,'dex');
 state.setCollectionQuery('Fixture Eevee');
 state.setPokeFilter('sort','cpHigh');
 state.setPokeFilter('minIV','42');
 state.setPokeFilter('minCP','500');
 state.setPokeFilter('__proto__','invalid');
 panel.open=true;panel.toggle();panel.isConnected=false;
 const detached=panel;
 ({root,panel,controls}=make());
 state.mountCollectionFilters(root);
 assert.equal(controls['#search'].value,'Fixture Eevee');
 assert.equal(controls['#pokeMinCP'].value,'500');
 assert.equal(controls['#pokeIV'].value,'42');
 assert.equal(controls['#pokeSort'].value,'cpHigh');
 assert.equal(panel.open,true);
 assert.equal(filtered.at(-1),'Fixture Eevee');
 detached.open=false;detached.toggle();
 state.clearPokeFilters();
 assert.equal(controls['#pokeMinCP'].value,'');
 assert.equal(controls['#pokeIV'].value,'');
 assert.equal(controls['#pokeSort'].value,'dex');
 assert.equal(controls['#search'].value,'Fixture Eevee');
 assert.equal(filtered.at(-1),'Fixture Eevee');
 ({root,panel,controls}=make());
 state.mountCollectionFilters(root);
 assert.equal(panel.open,true,'An unmounted filter disclosure must not overwrite the current state');
 state.setCollectionQuery('x'.repeat(file==='index.html'?8200:130));
 assert.equal(filtered.at(-1).length,file==='index.html'?8192:120);
 if(file==='index.html'){
  state.setPokeFilter('flag','Purified');state.setPokeFilter('sort','cpHigh');
  assert.equal(controls['#clearCollectionSearch'].hidden,false);
  state.clearCollectionSearch();
  assert.equal(controls['#search'].focused,true);
  assert.equal(controls['#clearCollectionSearch'].hidden,true);
  state.paintCollectionFilters(root);
  assert.equal(controls['#pokeFlag'].value,'Purified');
  assert.equal(controls['#pokeSort'].value,'cpHigh');
 }else state.setCollectionQuery('');
 assert.equal(filtered.at(-1),'');
}
console.log('Collection search and visible settings survive rerendering; Clear filters keeps search text');

{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const ctx=vm.createContext({});
 vm.runInContext(html.slice(html.indexOf('function matchCollectionStatus('),html.indexOf('function filterPokemon(')),ctx);
 const good={flags:'Shadow; sHiNy | Dynamax',atk:15,def:'15',hp:15};
 assert.equal(ctx.matchCollectionStatus(good,'Shundo'),true);
 for(const record of [{...good,flags:'Not shiny'}, {...good,flags:'Shadow'}, {...good,hp:14},
  {...good,atk:16,def:14}, {...good,atk:true}, {...good,hp:undefined}, {...good,hp:''}]){
   assert.equal(ctx.matchCollectionStatus(record,'Shundo'),false);
 }
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../account-staging/shiny-controls.js'),'utf8'),ctx);
 for(const flags of ['Shiny','shiny, Shadow','Shadow; SHINY','Dynamax | Shiny','Not shiny','Shiny Shadow','almost shiny','']){
  const record={...good,flags};
  const marked=ctx.accountHasShiny(flags);
  const before={...record};
  assert.equal(ctx.matchCollectionStatus({...record,hp:14},'Shiny'),marked, flags);
  assert.equal(ctx.matchCollectionStatus(record,'Shundo'),marked, flags);
  assert.deepEqual(record,before);
 }
 assert.equal(ctx.matchCollectionStatus({...good,hp:14},'Shiny'),true);
 assert.equal(ctx.matchCollectionStatus(good,'Dynamax'),true);
 assert.equal(ctx.matchCollectionStatus({flags:'No Dynamax'},'Dynamax'),false);
 assert.equal(ctx.matchCollectionStatus({flags:'Not Shadow; Purified'},'Shadow'),false);
 assert.equal(ctx.matchCollectionStatus({flags:'Not Shadow; Purified'},'Purified'),true);
 assert.equal(ctx.matchCollectionStatus({flags:'Not Legendary, Mythical'},'Legendary'),false);
 assert.equal(ctx.matchCollectionStatus({flags:'Not Legendary, Mythical'},'Mythical'),true);
 assert.equal(ctx.matchCollectionStatus({flags:'Gigantamax'},'Dynamax'),false);

 assert.equal(ctx.matchCollectionStatus(good,''),true);
 assert.match(html,/<option>Shiny<\/option><option>Shundo<\/option>/);
 assert.match(html,/if\(!matchCollectionStatus\(p,f.flag\)\)return false/);
}
