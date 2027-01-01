// Signed-in photo recovery only; works on locally scanned frames, never creates Pokémon.
const pcPhotoRecovery = (() => {
 const text=value=>String(value??'').trim().toLowerCase().normalize('NFC').replace(/\s+/g,' ');
 const int=(value,lo,hi)=>/^\d+$/.test(String(value??'').trim())&&Number(value)>=lo&&Number(value)<=hi?Number(value):null;
 const variant=p=>[...new Set(text(p.flags).split(',').map(s=>s.trim())
  .filter(s=>['shiny','shadow','purified','dynamax','gigantamax','costume'].includes(s)))].sort();
 function key(p){
  const numbers=[int(p.cp,10,99999),...['atk','def','hp'].map(k=>int(p[k],0,15))];
  if(!text(p.name)||numbers.some(x=>x===null))return '';
  return JSON.stringify([text(p.name),text(p.form),...numbers,variant(p)]);
 }
 function plan(rows,collection,hasImage){
  const candidates=new Map(),selected=new Map();
  for(const p of collection){
   const k=key(p);if(!k)continue;
   if(!candidates.has(k))candidates.set(k,[]);
   candidates.get(k).push(p);
  }
  for(const row of rows){const k=key(row.p);if(k)selected.set(k,(selected.get(k)??0)+1);}
  const matches=[];
  for(const row of rows){
   const k=key(row.p),pool=candidates.get(k)??[];
   if(!k||pool.length!==1||selected.get(k)!==1)continue;
   const record=pool[0];
   if(!record.id||hasImage(record.id))continue;
   if(['maxHP','currentHP'].some(field=>text(record[field])&&text(row.p[field])&&
       int(record[field],0,9999)!==int(row.p[field],0,9999)))continue;
   matches.push({record,frame:row.frame,fingerprint:JSON.stringify([k,text(record.maxHP),text(record.currentHP)])});
  }
  return matches;
 }
 return {plan};
})();
if(typeof module==='object'&&module.exports)module.exports=pcPhotoRecovery;

function offerBulkPhotoRecovery(root){
 if(!stageAccountToggle||root.querySelector('[data-photo-recovery]'))return;
 const button=(label)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;return b;};
 const section=document.createElement('section');section.dataset.photoRecovery='';
 const preview=button('Find existing Pokémon for photos');
 const attach=button('Attach matched photos only');attach.hidden=true;
 const message=document.createElement('p');message.className='muted';message.setAttribute('role','status');
 const summary=document.createElement('ul');
 section.append(preview,attach,message,summary);root.append(section);
 let confirmed=null;
 const occupied=id=>stagePhotos.has(id)||stageRemoteIds.has(id);
 const selection=()=>{
  const numbers=[...root.querySelectorAll('[data-bulk-include]:checked')].map(x=>Number(x.dataset.bulkInclude));
  if(!numbers.length||new Set(numbers).size!==numbers.length)return null;
  const rows=numbers.map(i=>bulkReadReviewRow(root,i));
  if(rows.some(row=>row.error||!row.frame))return null;
  return {rows,matches:pcPhotoRecovery.plan(rows,data.pokemon,occupied)};
 };
 const label=p=>p.name+' · '+p.cp+' CP · '+[p.atk,p.def,p.hp].join('/')+' IV';
 const same=(a,b)=>a&&b&&a.matches.length===b.matches.length&&a.matches.every((item,i)=>
  item.record.id===b.matches[i].record.id&&item.frame===b.matches[i].frame&&item.fingerprint===b.matches[i].fingerprint);
 preview.onclick=()=>{
  confirmed=null;attach.hidden=true;summary.replaceChildren();
  const selected=selection();
  if(!selected){message.textContent='Select and check at least one complete frame first.';return;}
  confirmed=selected;
  const count=confirmed.matches.length;
  message.textContent=count+' unique missing appraisal photos matched. '+(selected.rows.length-count)+
   ' skipped (already has a photo, no exact match, or multiple matches). No Pokémon will be added or edited.';
  for(const {record} of confirmed.matches){
   const item=document.createElement('li');item.textContent=label(record);summary.append(item);
  }
  attach.hidden=!count;
 };
 attach.onclick=async()=>{
  if(bulkState.busy||!confirmed?.matches.length)return;
  const plan=confirmed;
  if(!same(plan,selection())){message.textContent='The review changed. Find matching Pokémon again.';attach.hidden=true;return;}
  preview.disabled=attach.disabled=true;bulkState.busy=true;
  try{
   for(const {frame} of plan.matches)await validatePokemonPhoto(frame);
   stageAssertActive();
   if(!section.isConnected||!same(plan,selection()))throw Error('Matches changed; no photos were attached.');
   for(const {record,frame} of plan.matches)stagePhotos.set(record.id,frame);
   stageDirty('pokemon');
   if(typeof refreshCollectionImages==='function')void refreshCollectionImages(null,plan.matches.map(({record})=>record.id)).catch(()=>{});
   message.textContent='Attached '+plan.matches.length+' appraisal photos to existing Pokémon. Keep the app open until they save automatically.';
   attach.hidden=true;
   confirmed=null;
  }catch(error){if(section.isConnected)message.textContent='No photos attached. '+error.message}
  finally{bulkState.busy=false;preview.disabled=attach.disabled=false}
 };
}
