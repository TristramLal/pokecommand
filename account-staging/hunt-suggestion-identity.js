// Keep distinct species/forms separate while recognising ordinary spelling aliases.
function huntSuggestionNameKey(value){
 const label=String(value??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase()
  .replace(/♀/g,' female ').replace(/♂/g,' male ').replace(/['’‘]/g,'')
  .replace(/[^a-z0-9]+/g,' ').trim();
 const nidoran=/^nidoran\s*(f|m|female|male)$/.exec(label);
 if(nidoran)return 'nidoran:'+(nidoran[1][0]==='f'?'female':'male');
 return label.replace(/ /g,'');
}
