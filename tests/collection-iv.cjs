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
 assert.ok(html.includes("pokemonPhotoTile(p)+'<h3>'+esc(p.name)+pokeTileIVLabel(p)"));
}
console.log('Stable and beta collection tile IV labels, rounding and missing IV checks passed');
