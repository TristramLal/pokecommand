(function(root){
 'use strict';
 function evaluate(scenario,backup,planner,image){
  if(scenario!=='empty'&&scenario!=='overlap')throw Error('Unknown sample scenario.');
  const pokemon=Array.from({length:47},(_,i)=>({id:'review-source-'+i,name:'Eevee',cp:150+i,atk:10,def:11,hp:12}));
  const source=backup.validate({format:'pokecommand-backup',version:2,records:{
   version:1,trainer:'Example source',pokemon,hunts:[{id:'review-hunt',name:'Sample Eevee hunt',completed:true}],community:[]
  },photos:pokemon.slice(0,44).map(p=>({...image,id:p.id})),teams:[]});
  const existing=scenario==='overlap'?[
   {...pokemon[0]},{...pokemon[1],cp:999},{...pokemon[2],id:'review-different-id'}
  ]:[];
  const current={profile:{name:'Example destination',level:42},collection:{
   version:1,trainer:'Example destination',pokemon:existing,hunts:[],community:[{id:'review-local-event',name:'Sample meetup'}]
  },photos:existing.length?[{...image,id:existing[0].id}]:[],teams:[]};
  const normalize=v=>String(v??'').trim().toLowerCase();
  const key=p=>!normalize(p.name)||!normalize(p.cp)||['atk','def','hp'].some(k=>!normalize(p[k]))?'':
   JSON.stringify(['name','form','cp','atk','def','hp'].map(k=>normalize(p[k])));
  const existingIds=new Set(existing.map(p=>p.id));
  const existingStats=new Set(existing.map(key).filter(Boolean));
  const appraisalMatches=pokemon.filter(p=>!existingIds.has(p.id)&&existingStats.has(key(p))).length;
  // This known no-team v2 fixture can be compared using the sample planner's v3
  // shape. The demo has no file input and never reads or writes an account.
  const result=planner.plan(current,{...source,version:3},()=>{throw Error('Unexpected sample raid team.')});
  return {backup:source.counts,additions:result.additions,idConflicts:result.conflicts.length,appraisalMatches,
   alreadyPresent:pokemon.length-result.additions.pokemon-result.conflicts.filter(x=>x.kind==='Pokémon').length};
 }
 if(typeof module==='object'&&module.exports){module.exports={evaluate};return}
 const dialog=document.getElementById('stage-destination-dialog'), report=document.getElementById('stage-destination-report');
 const choice=document.getElementById('stage-destination-scenario');
 const labels={pokemon:'Pokémon',photos:'appraisal photos',hunts:'hunts',teams:'raid teams'};
 function clear(){
  for(const value of report.querySelectorAll('dd'))value.textContent='';
  choice.value='overlap';
 }
 function dismiss(){
  if(dialog.open)dialog.close();
  clear();
 }
 function update(){
  stageAssertActive();
  const result=evaluate(choice.value,root.CollectionBackup,root.StageSampleImport,root.StagePhotoFixtures[0]);
  const list=Object.keys(labels).map(k=>result.additions[k]+' '+(result.additions[k]===1&&k!=='pokemon'?labels[k].slice(0,-1):labels[k])).join(', ');
  report.querySelector('[data-additions]').textContent=list;
  report.querySelector('[data-already]').textContent=result.alreadyPresent;
  report.querySelector('[data-conflicts]').textContent=result.idConflicts;
  report.querySelector('[data-matches]').textContent=result.appraisalMatches;
 }
 document.getElementById('stage-destination-preview').addEventListener('click',()=>{
  if(!stageValid||stageClosed||document.hidden||dialog.open)return;
  choice.value='overlap';update();dialog.showModal();
 });
 document.getElementById('stage-destination-close').addEventListener('click',dismiss);
 document.addEventListener('stage-cover',dismiss);
 dialog.addEventListener('close',()=>{if(!dialog.open)clear()});
 choice.addEventListener('change',()=>{if(dialog.open&&stageValid&&!stageClosed&&!document.hidden)update()});
})(globalThis);
