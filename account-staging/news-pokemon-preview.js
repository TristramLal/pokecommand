// Only preview explicitly listed encounters. The existing artwork index
// rejects unknown or ambiguous forms; names remain useful without a sprite.
function newsPokemonPreview(event){
 if(event?.claimOnly||!Array.isArray(event?.pokemon))return '';
 const byKey=new Map();
 for(const value of event.pokemon.slice(0,80)){
  if(typeof value!=='string')continue;
  const name=value.trim().slice(0,80);
  const key=name.toLowerCase();
  if(name&&!byKey.has(key))byKey.set(key,name);
 }
 const names=[...byKey.values()];
 if(!names.length)return '';
 const preview=names.slice(0,3).map(name=>{
  const art=typeof PokemonArtwork==='undefined'?null:PokemonArtwork.artwork({name});
  return '<li>'+(art?'<img src="'+esc(art)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" onerror="this.hidden=true">':'')+
   '<span>'+esc(name)+'</span></li>';
 }).join('');
 return '<ul class="event-pokemon-preview" aria-label="Pokémon listed for this event">'+preview+
  (names.length>3?'<li aria-label="'+(names.length-3)+' more Pokémon">+'+(names.length-3)+' more</li>':'')+'</ul>';
}
