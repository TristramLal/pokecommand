// This labels the existing six-minute limit. It does not change frame sampling.
function bulkVideoScanWindow(duration){
 const seconds=Math.min(duration,360);
 const clipped=duration>seconds;
 return {
  seconds,
  progressNote:clipped?' · First 6 minutes only':'',
  finishedNote:clipped?' Only the first 6 minutes were scanned. Split the recording to scan the rest.':''
 };
}

function bulkVideoScanCompletion(count,window,stoppedAtCandidateLimit){
 if(stoppedAtCandidateLimit)return 'Scan stopped after '+count+
  ' possible Pokémon. Split the recording to scan the rest. Select and correct entries before importing.';
 if(count===0)return 'Scan finished. No Pokémon were recognised or imported.'+window.finishedNote;
 return 'Scan finished: '+count+' possible Pokémon. Select and correct entries before importing.'+window.finishedNote;
}
