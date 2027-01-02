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

function bulkVideoScanCompletion(count,window,stoppedAtCandidateLimit,coverage={}){
 const missing=coverage.skippedFrames>0&&coverage.skippedFrames<=coverage.sampledFrames?
  ' Video decoding missed '+coverage.skippedFrames+' of '+coverage.sampledFrames+
  ' sampled frames. Results may be incomplete. Try a shorter recording or H.264 MP4 export if catches are missing.':'';
 if(stoppedAtCandidateLimit)return 'Scan stopped after '+count+
  ' possible Pokémon. Split the recording to scan the rest. Select and correct entries before importing.'+missing;
 if(count===0)return 'Scan finished. No Pokémon were recognised or imported.'+window.finishedNote+missing;
 return 'Scan finished: '+count+' possible Pokémon. Select and correct entries before importing.'+window.finishedNote+missing;
}
