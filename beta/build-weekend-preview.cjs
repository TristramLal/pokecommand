'use strict';
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
// Keep the preview's presentation and event logic byte-identical to the live app.
// This shell deliberately has no account, collection, browser storage, network feed or service worker.
const style=app.match(/<style>([\s\S]*?)<\/style>/)?.[1];
const start=app.indexOf('function isDashboardEvent('),end=app.indexOf('async function refreshLiveEvents(');
const schedule=app.match(/src="\.\/(raid-schedule\.js\?v=\d+)"/)?.[1];
if(!style||!schedule||start<0||end<=start)throw Error('Preview could not locate the event module in the live release.');
const liveEvents=app.slice(start,end);
const html=`<!doctype html>
<!-- Generated from the live PokéCommand styles and event module by beta/build-weekend-preview.cjs. -->
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="pokecommand-clone-art" content="../weekend-clone.svg?v=1">
<meta name="theme-color" content="#11122b"><meta name="robots" content="noindex"><title>PokéCommand weekend preview</title>
<link rel="icon" href="../icon.svg?v=2"><style>${style}
.preview-controls{max-width:616px;margin:12px auto;padding:12px;border:1px solid #a17343;border-radius:14px;background:#282235;color:#fff4e1}
.preview-title{margin:0 0 4px;font-size:1.03rem}.preview-controls p{margin:5px 0;font-size:.83rem}
.preview-steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:9px 0}
.preview-steps button{min-width:0;min-height:44px;padding:7px 9px;text-align:left;font-size:.83rem;background:#322f52;border:1px solid #83839e;line-height:1.2;overflow-wrap:anywhere}
.preview-steps button[aria-pressed=true]{outline:2px solid #ffcf77;outline-offset:-2px;background:#453557}
.preview-steps time{font-size:.7rem;color:#f0dbaa;display:block;margin-bottom:2px}
.preview-foot{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between}
.preview-tag{color:#fff3d0;background:#3b2c31;border:1px solid #ac8b72;border-radius:10px;padding:6px 8px;font-size:.75rem}
#previewNoBanner{max-width:616px;margin:10px auto;color:#e8ddff;padding:8px 12px}
#previewNoBanner:empty,#previewInfo:empty,main .event-feed-foot,main .event-empty{display:none}
@media(max-width:650px){.preview-controls,#previewNoBanner{margin-inline:12px}}
</style></head><body data-region="kanto" data-weekend-preview="true">
<header><div><small><span id="headerRegion">KANTO</span><span class="header-tagline"> · YOUR TRAINER HQ</span></small><h1><span class="brand-mark" aria-hidden="true">◈ </span>PokéCommand</h1></div><span class="preview-tag">Preview only</span></header>
<aside id="weekendHighlight" aria-label="Weekend event highlight" hidden></aside><dialog id="weekendEventPopup" aria-labelledby="weekendPopupHeading"></dialog>
<dialog id="modal" aria-label="Event plan"></dialog><p id="weekendPreferenceStatus" class="weekend-pref-status" role="status"></p><p id="previewNoBanner"></p>
<section class="preview-controls" aria-labelledby="previewHeading">
 <h2 class="preview-title" id="previewHeading">Saturday event test</h2>
 <p>Try the event pop-up and My Event Plan for Saturday, 19 December. Reopen tests your choice without changing your phone’s clock or collection.</p>
 <div class="preview-steps" role="group" aria-label="Simulated Saturday time">
  <button type="button" data-preview-step="0"><time>5:45 am AEST</time>Before raids</button>
  <button type="button" data-preview-step="1"><time>2:00 pm AEST</time>Armored Mewtwo</button>
  <button type="button" data-preview-step="2"><time>5:00 pm AEST</time>Evening Clone raids</button>
  <button type="button" data-preview-step="3"><time>9:00 pm AEST</time>Event over</button>
 </div>
 <div class="preview-steps"><button type="button" id="previewReopen">Reopen preview</button><button type="button" id="previewRestore">Turn today’s pop-ups back on</button>
 <button type="button" data-preview-step="4"><time>Sunday · 5:20 pm AEST</time>Try the next day</button></div>
 <div class="preview-foot"><small id="previewPhase" role="status" aria-live="polite"></small><a href="../">Back to live app</a></div>
</section>
<main><h2 id="newsEventsHeading" tabindex="-1">Today</h2><p class="notice" id="previewInfo" role="status"></p>
 <section id="todayEvent"></section><section id="liveEvents" hidden></section>
</main>
<script src="../${schedule}"></script>
<script>
(() => {
 const NativeDate=window.Date;
 const steps=['2026-12-19T05:45:00+10:00','2026-12-19T14:00:00+10:00','2026-12-19T17:00:00+10:00','2026-12-19T21:00:00+10:00','2026-12-20T17:20:00+10:00'];
 const phases=['Before raids','Armored Mewtwo','Evening Clone raids','Event over','Sunday sample event'];
 const times=['5:45 am','2:00 pm','5:00 pm','9:00 pm','5:20 pm'];
 let phase=1,tab='Today';
 const Date=class extends NativeDate {static now(){return NativeDate.parse(steps[phase]);}};
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const eventFeed={events:[],checked:Date.now()};
 const eventFeedError='';
 const data={hunts:[]},huntSuggestionSources={floor:''};
 function huntSuggestionActive(){return null}
 function beginSuggestedHunt(){
  document.querySelector('#modal [data-event-plan-hunt]').textContent='Preview only · no hunt saved';
  return false;
 }
 function modal(title,html){
  const d=document.getElementById('modal');
  d.innerHTML='<h2>'+title+'</h2>'+html+'<p><button type="button" class="secondary">Close preview</button></p>';
  d.querySelector('p:last-child button').onclick=()=>d.close();
  d.showModal();
 }
 function refreshLiveEvents(){}
 function openScheduledRaid(){
  tab='Today';render();
  document.getElementById('previewInfo').textContent='In the live app, Build my best team opens the raid builder. This preview doesn’t use or change your collection.';
 }
 function render(){
  const heading=document.getElementById('newsEventsHeading');
  heading.textContent=tab==='News'?'News & events':'Today';
  document.body.dataset.region=tab==='News'?'kalos':'kanto';
  document.getElementById('headerRegion').textContent=tab==='News'?'KALOS':'KANTO';
  document.getElementById('todayEvent').hidden=tab!=='Today';
  eventFeed.checked=Date.now();
  eventFeed.events=phase===4?[{title:'Sunday Community Day sample',category:'Community Day',
   start:NativeDate.parse('2026-12-20T16:00:00+10:00'),end:NativeDate.parse('2026-12-20T18:30:00+10:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST'}]:[];
  renderLiveEvents();
  const notice=document.getElementById('previewNoBanner');
  notice.textContent=phase===3?'Back to normal: the weekend banner and colours have cleared.':'';
 }
${liveEvents}
 // The live renderer uses inline handlers for these three controls.
 window.replayWeekendPopup=replayWeekendPopup;
 window.openWeekendHighlights=openWeekendHighlights;
 window.openFeaturedEventRaid=openFeaturedEventRaid;
 window.openEventPlan=openEventPlan;
 window.refreshLiveEvents=refreshLiveEvents;
 for(const button of document.querySelectorAll('[data-preview-step]')){
  button.onclick=()=>setPhase(Number(button.dataset.previewStep));
 }
 function setPhase(value){
  if(!Number.isInteger(value)||!steps[value])return;
  weekendPopupSeen.clear();
  phase=value;tab='Today';newsEventQuery='';newsEventGroup='all';
  document.getElementById('previewInfo').textContent='';
  for(const button of document.querySelectorAll('[data-preview-step]'))
   button.setAttribute('aria-pressed',String(Number(button.dataset.previewStep)===value));
  document.getElementById('previewPhase').textContent='Showing '+phases[phase]+' · '+times[phase]+' AEST';
  render();
 }
 document.getElementById('previewReopen').onclick=reopenWeekendVisit;
 document.getElementById('previewRestore').onclick=()=>{
  setWeekendPopupsHidden(false);
  document.getElementById('weekendPreferenceStatus').textContent='Preview pop-ups are on again.';
  reopenWeekendVisit();
 };
 setPhase(phase);
})();
</script></body></html>
`;
const file=path.join(__dirname,'weekend-preview.html');
if(process.argv.includes('--check')){
 if(fs.readFileSync(file,'utf8')!==html)throw Error('Weekend preview is out of date; regenerate it from the live event code.');
 console.log('Weekend preview uses the unchanged live styles and event code');
}else fs.writeFileSync(file,html);
