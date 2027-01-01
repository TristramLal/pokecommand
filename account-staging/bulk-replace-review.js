// A newly selected valid media source is not permission to discard a
// populated review. Keep the previous source, frames and field edits until
// the trainer explicitly confirms replacing them inside the app.
function bulkDismissSourceReplacement(root){
 const panel=root?.querySelector?.('[data-bulk-source-replacement]');
 if(!panel)return;
 if(panel.bulkReplacement)panel.bulkReplacement.files=[];
 panel.bulkReplacement=null;panel.remove();
}
function bulkAllowSourceReplacement(mode,input,files,confirmation){
 const dialog=document.getElementById('modal'),root=dialog?.querySelector('#bulkResults');
 const existing=root?.querySelector('[data-bulk-source-replacement]');
 if(confirmation){
  const current=!!existing&&existing.bulkReplacement===confirmation&&dialog.open&&root===confirmation.root&&
   bulkState.rows===confirmation.rows&&bulkState.file===confirmation.video&&bulkState.imageFiles===confirmation.images&&!bulkState.busy&&!bulkState.cancel&&
   mode===confirmation.mode&&files.length===confirmation.files.length&&files.every((f,i)=>f===confirmation.files[i]);
  if(existing?.bulkReplacement===confirmation)bulkDismissSourceReplacement(root);
  if(current){
   if(typeof bulkDismissCloseReview==='function')bulkDismissCloseReview(root);
   if(typeof bulkPendingConfirmation!=='undefined')bulkPendingConfirmation=null;
   dialog.querySelectorAll('input[type="file"]').forEach(el=>{try{el.value=''}catch{}});
  }
  return current;
 }
 if(!bulkState.rows.length)return true;
 if(!dialog?.open||!root||bulkState.busy||bulkState.cancel||!files.length)return false;
 bulkDismissSourceReplacement(root);
 const pending={root,rows:bulkState.rows,video:bulkState.file,images:bulkState.imageFiles,mode,files:[...files]};
 // Keep exactly the accepted candidate files in the confirmation, not the
 // browser's FileList. If the user keeps reviewing it releases immediately.
 if(input)try{input.value=''}catch{}
 const panel=document.createElement('div');panel.dataset.bulkSourceReplacement='';panel.className='notice';
 panel.bulkReplacement=pending;
 panel.setAttribute('role','group');panel.setAttribute('aria-label','Replace scan review?');
 const copy=document.createElement('p');copy.textContent='Choosing this '+(mode==='video'?'video':'screenshot batch')+' will discard the current scan results and review edits. Pokémon already added to your collection are unaffected.';
 const actions=document.createElement('div');actions.className='row';
 const keep=document.createElement('button');keep.type='button';keep.textContent='Keep review';
 const replace=document.createElement('button');replace.type='button';replace.className='secondary';replace.textContent='Replace review';
 keep.onclick=()=>{
  if(panel.bulkReplacement!==pending)return;
  bulkDismissSourceReplacement(root);
  bulkStatus('Current review kept. Your edits are unchanged.');
  (root.querySelector('[data-bulk-include]:checked')||root.querySelector('[data-bulk-include]'))?.focus({preventScroll:true});
 };
 replace.onclick=()=>{
  if(panel.bulkReplacement!==pending)return;
  const selected=[...pending.files];
  if(!selected.length||!dialog.open||dialog.querySelector('#bulkResults')!==root||!root.contains(panel)||bulkState.busy||bulkState.cancel){bulkDismissSourceReplacement(root);return;}
  (mode==='video'?bulkChoose:bulkChooseImages)({files:selected},pending);
 };
 actions.append(keep,replace);panel.append(copy,actions);root.prepend(panel);keep.focus();panel.scrollIntoView({block:'nearest'});
 return false;
}
