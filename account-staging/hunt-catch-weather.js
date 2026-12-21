// Present only the CP and weather supplied by the exact encounter reference.
function huntSuggestionCatchCP(option){
 if(option?.goal!=='hundo')return '';
 const {normal,boosted,weather}=option.cp||{};
 if(!Number.isInteger(normal)||normal<1)return '';
 const plain='Hundo CP: '+normal+' normal';
 if(!Number.isInteger(boosted)||boosted<1)return plain;
 const conditions=Array.isArray(weather)?weather.filter(value=>typeof value==='string'&&value.trim()):[];
 return plain+' · '+boosted+' weather boosted'+(conditions.length?' ('+conditions.join(' or ')+')':'');
}
