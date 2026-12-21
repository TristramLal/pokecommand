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
