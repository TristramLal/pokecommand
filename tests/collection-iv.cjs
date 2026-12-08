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
 assert.equal(ctx.collectionFormBadge(''),'');
 assert.match(ctx.collectionFormBadge('<form>'),/&lt;form&gt;/);
 assert.ok(html.includes("esc(p.name)+pokeTileIVLabel(p)"));
 assert.match(html,/id="collectionImport"><summary>Import<\/summary>/);
 assert.match(html,/aria-label="Collection layout"/);
 assert.match(html,/collection-compact/);
 assert.doesNotMatch(html,/Pokédex # unknown/);
}
console.log('Stable and beta collection tile form and IV labels passed');
