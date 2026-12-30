const assert=require('node:assert/strict'),test=require('node:test');
const {artwork}=require('../pokemon-artwork.js');
const {headlinePokemon,eventCard}=require('../infographics.js');
const expected=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
const exactURL='https://leekduck.com/events/raidhour20261230/';
test('source spelling, shared suffix and exact short fallback produce the three correct Therian event poster sprites',()=>{
 const titles=['Tornadus (Therian Forme), Thundurus (Therian Forme), and Landorus (Therian Forme) Raid Hour',
  'Tornadus, Thundurus, and Landorus (Therian Formes) Raid Hour','Therian trio Raid Hour'];
 for(const title of titles){
  const data={title,url:exactURL,category:'Raid Hour',when:'fixture time'};
  assert.deepEqual(headlinePokemon(data,artwork),expected);
  const before=globalThis.PokemonArtwork;globalThis.PokemonArtwork={artwork};
  try{
   const card=eventCard(data);
   assert.deepEqual(card.artwork.map(a=>a.name),expected);
   assert.deepEqual(card.artwork.map(a=>artwork(a).split('/').at(-1)),['10019.png','10020.png','10021.png']);
   const withStructured=eventCard({...data,pokemon:expected.map(n=>n.replace('Therian','Therian Forme'))});
   assert.deepEqual(withStructured.artwork.map(a=>a.name),expected);
  }finally{globalThis.PokemonArtwork=before}
 }
 assert.deepEqual(headlinePokemon({title:titles[2],url:'https://leekduck.com/events/unknown/'},artwork),[]);
 assert.deepEqual(headlinePokemon({title:titles[0],claimOnly:true},artwork),[]);
 assert.deepEqual(headlinePokemon({title:titles[1],dateOnly:true},artwork),[]);
 assert.deepEqual(headlinePokemon({title:'Raikou, Entei, and Suicune Raid Hour'},artwork),['Raikou','Entei','Suicune']);
 assert.deepEqual(headlinePokemon({title:'Tornadus (Incarnate Forme), Thundurus (Therian Forme), and Landorus (Therian Forme) Raid Hour'},artwork),['Tornadus (Incarnate)','Thundurus (Therian)','Landorus (Therian)']);
});
