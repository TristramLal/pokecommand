// Confirm a same-source rescan without dismissing the existing review on iOS.
function bulkAllowRescan(mode,restart){
 const isVideo=mode==='video';
 const modal=document.getElementById('modal'),root=modal?.querySelector('#bulkResults');
 const button=modal?.querySelector(isVideo?'#bulkAnalyse':'#bulkAnalyseImages');
 if(!modal?.open||!root||!button)return false;
 const source=isVideo?bulkState.file:bulkState.imageFiles,rows=bulkState.rows;
 if(restart?.root===root&&restart?.source===source&&restart?.rows===rows){
  if(typeof bulkDismissCloseReview==='function')bulkDismissCloseReview(root);
  root.querySelectorAll('.bulk-frame').forEach(img=>img.bulkReleaseUrl?.());
  root.replaceChildren();
  return true;
 }
 const existing=root.querySelector('[data-bulk-rescan-confirm]');
 if(existing){existing.querySelector('[data-bulk-keep-review]')?.focus();return false;}
 const panel=document.createElement('div');
 panel.dataset.bulkRescanConfirm='';panel.className='notice';
 panel.setAttribute('role','group');
 panel.setAttribute('aria-label',isVideo?'Restart video analysis':'Restart screenshot analysis');
 const text=document.createElement('p');
 text.textContent='Starting again replaces these scan results and any edits you made to them. Pokémon already in your collection are not affected.';
 const actions=document.createElement('div');actions.className='row';
 const keep=document.createElement('button');keep.type='button';keep.dataset.bulkKeepReview='';
 keep.textContent='Keep review';
 const start=document.createElement('button');start.type='button';start.className='secondary';
 start.textContent='Start again';
 keep.onclick=()=>{panel.remove();button.focus();};
 start.onclick=()=>{
  const current=panel.parentNode===root&&modal.open&&modal.querySelector('#bulkResults')===root&&
   !bulkState.busy&&rows===bulkState.rows&&source===(isVideo?bulkState.file:bulkState.imageFiles);
  panel.remove();
  if(current)void (isVideo?bulkAnalyse:bulkAnalyseImages)({root,source,rows});
 };
 actions.append(keep,start);panel.append(text,actions);root.prepend(panel);
 keep.focus();panel.scrollIntoView({block:'nearest'});
 return false;
}
