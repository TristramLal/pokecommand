// Close buttons and the browser's Escape action ask before discarding scan work.
function bulkAskBeforeClosing(root,trigger){
 const dialog=root?.closest('dialog');
 if(!dialog?.open||!bulkState.rows.length)return false;
 const existing=dialog.querySelector('[data-bulk-close-review]');
 if(existing){existing.querySelector('[data-bulk-continue-review]')?.focus();return true;}
 const rows=bulkState.rows,prior=trigger||document.activeElement;
 const panel=document.createElement('div');
 panel.dataset.bulkCloseReview='';panel.className='notice';
 panel.setAttribute('role','group');
 panel.setAttribute('aria-label','Discard scan review?');
 const copy=document.createElement('p');
 copy.textContent='Closing discards these scan results and your review edits. Pokémon already added to your collection are not affected.';
 const actions=document.createElement('div');actions.className='row';
 const keep=document.createElement('button');keep.type='button';keep.dataset.bulkContinueReview='';
 keep.textContent='Keep reviewing';
 const discard=document.createElement('button');discard.type='button';discard.className='secondary';
 discard.textContent='Discard review';
 keep.onclick=()=>{
  panel.remove();
  // Continue at the selected review instead of the discard control on touch.
  // Escape returns a keyboard user to the field they were using.
  requestAnimationFrame(()=>{
   if(!dialog.open||dialog.querySelector('#bulkResults')!==root||dialog.querySelector('[data-bulk-close-review]'))return;
   const review=root.querySelector('[data-bulk-include]:checked')||root.querySelector('[data-bulk-include]');
   const destination=trigger?review:(prior?.isConnected&&dialog.contains(prior)?prior:review);
   destination?.focus({preventScroll:true});
  });
 };
 discard.onclick=()=>{
  if(dialog.open&&dialog.querySelector('#bulkResults')===root&&rows===bulkState.rows){
   panel.remove();bulkCloseGuide();
  }else keep.click();
 };
 actions.append(keep,discard);panel.append(copy,actions);root.before(panel);
 keep.focus();panel.scrollIntoView({block:'nearest'});
 return true;
}
