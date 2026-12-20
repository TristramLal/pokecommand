// Confirm a same-file video rescan without dismissing an existing review on iOS.
function bulkConfirmVideoRescan(root,button,file,rows){
 const existing=root.querySelector('#bulkVideoRescanConfirmation');
 if(existing){existing.querySelector('#bulkKeepVideoReview')?.focus();return;}
 const panel=document.createElement('div');
 panel.id='bulkVideoRescanConfirmation';panel.className='notice';
 panel.setAttribute('role','group');panel.setAttribute('aria-label','Restart video analysis');
 const text=document.createElement('p');
 text.textContent='Starting again replaces these scan results and any edits you made to them. Pokémon already in your collection are not affected.';
 const actions=document.createElement('div');actions.className='row';
 const keep=document.createElement('button');keep.type='button';keep.id='bulkKeepVideoReview';
 keep.textContent='Keep review';
 const restart=document.createElement('button');restart.type='button';restart.className='secondary';
 restart.textContent='Start again';
 keep.onclick=()=>{panel.remove();button.focus();};
 restart.onclick=()=>{
  const current=panel.parentNode===root&&root.isConnected&&bulkState.file===file&&bulkState.rows===rows;
  panel.remove();
  if(current)void bulkAnalyse({file,rows});
 };
 actions.append(keep,restart);panel.append(text,actions);root.prepend(panel);
 keep.focus();panel.scrollIntoView({block:'nearest'});
}
