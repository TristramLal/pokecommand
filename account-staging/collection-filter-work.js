// Resolve Pokémon typing only if a type filter can still affect the result.
function accountCollectionFilterMatch(p,filters,term,parsed){
 if(term&&!matchesCollectionSearch(p,dexNumber(p),term,parsed))return false;
 if(!matchCollectionStatus(p,filters.flag))return false;
 if(filters.minIV){
  const iv=pokeIVTotal(p);
  if(iv===null||iv<Number(filters.minIV))return false;
 }
 if(filters.minCP||filters.maxCP){
  const cp=Number(p.cp)||0;
  if(filters.minCP&&cp<Number(filters.minCP))return false;
  if(filters.maxCP&&cp>Number(filters.maxCP))return false;
 }
 if(!filters.type)return true;
 const wanted=filters.type.toLowerCase();
 return resolvedPokemonTypes(p).types.some(type=>type.toLowerCase()===wanted);
}
