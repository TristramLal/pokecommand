// Close buttons and the browser's Escape action ask before discarding scan work.
// A close question is a sibling of the review, not its child. Release
// the old callbacks/row closure explicitly on any confirmed review exit.
function bulkDismissCloseReview(root){
 const panel=root?.closest('dialog')?.querySelector('[data-bulk-close-review]');
 if(!panel||panel.bulkCloseRoot!==root)return;
 panel.bulkCloseRoot=null;
 panel.querySelectorAll('button').forEach(button=>button.onclick=null);
 panel.remove();
}
function bulkAskBeforeClosing(root,trigger){
 const dialog=root?.closest('dialog');
 if(!dialog?.open||!bulkState.rows.length)return false;
 const existing=dialog.querySelector('[data-bulk-close-review]');
 if(existing){existing.querySelector('[data-bulk-continue-review]')?.focus();return true;}
 const rows=bulkState.rows,prior=trigger||document.activeElement;
 const panel=document.createElement('div');
 panel.dataset.bulkCloseReview='';panel.bulkCloseRoot=root;panel.className='notice';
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
  if(!panel.isConnected||panel.bulkCloseRoot!==root)return;
  bulkDismissCloseReview(root);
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
  if(!panel.isConnected||panel.bulkCloseRoot!==root)return;
  if(dialog.open&&dialog.querySelector('#bulkResults')===root&&rows===bulkState.rows){
   bulkDismissCloseReview(root);bulkCloseGuide();
  }else keep.click();
 };
 actions.append(keep,discard);panel.append(copy,actions);root.before(panel);
 keep.focus();panel.scrollIntoView({block:'nearest'});
 return true;
}
