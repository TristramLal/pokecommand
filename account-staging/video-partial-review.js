// Stop a signed-in video scan at its existing cancellation boundary. Only
// rows already retained in this review are eligible; never save automatically.
function bulkPartialVideoReview(state,scanButton){
 const dialog=document.getElementById('modal'),root=dialog?.querySelector('#bulkResults');
 if(!dialog?.open||!root||!scanButton)return null;
 const file=state.file,rows=state.rows;
 const current=()=>dialog.open&&root.isConnected&&dialog.querySelector('#bulkResults')===root
  &&state===bulkState&&state.file===file&&state.rows===rows;
 let requested=false;
 const stop=document.createElement('button');
 stop.type='button';stop.id='bulkStopAndReview';stop.className='secondary';stop.hidden=true;
 stop.textContent='Stop and review';
 stop.onclick=()=>{
  if(requested||!state.busy||state.cancel||!current()||!rows.length)return;
  requested=true;state.cancel=true;stop.disabled=true;
  bulkStatus('Stopping after the current frame. Your recognised Pokémon will stay in the review.');
 };
 scanButton.after(stop);
 return {
  ready(){if(!requested&&!state.cancel&&current()&&rows.length)stop.hidden=false;},
  finish(){
   stop.remove();
   if(!requested||!current())return;
   // Cancellation stopped the decoder; the retained review may now be imported.
   state.cancel=false;
   bulkLog('video-stopped-for-review',{candidates:rows.length});
   bulkReview();
   bulkStatus('Video scan stopped. Review the '+rows.length+(rows.length===1?' candidate':' candidates')+' already found. No Pokémon were imported.');
   const heading=root.querySelector('h3');
   if(heading){
    heading.tabIndex=-1;heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'nearest'});
   }
  }
 };
}
