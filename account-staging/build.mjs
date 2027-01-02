import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {OCR_PINS} from './pinned-ocr.mjs';
import {fixedSpec,importLabSpec} from './rehearsal/fixture.mjs';
const root = new URL('../',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const files = ['raid-schedule.js','collection-backup.js','raid-parties.js','raid-movesets.js','pokemon-art-index.js','pokemon-artwork.js','appraisal-scanner.js','bulk-import.js','icon.svg','pokedex.js','pokedex.css','pokedex-data.json','weekend-clone.svg','infographics.js'];
const assets=Object.fromEntries(await Promise.all(files.map(async name=>['/'+name,await read(name)])));
for(const name of ['sample-import.js','sample-ui.js','client.js','photo-format.js','photo-fixtures.js','destination-preview.js'])
  assets['/stage-'+name]=await read('account-staging/'+name);
assets['/rehearsal/']=await read('account-staging/rehearsal/rehearsal.html');
assets['/rehearsal/rehearsal.js']=await read('account-staging/rehearsal/rehearsal.js');
assets['/import-lab/']=assets['/rehearsal/']
 .replace('<h1>Synthetic backup rehearsal</h1>','<h1>Large backup import lab</h1>')
 .replace('<title>Synthetic backup rehearsal</title>','<title>Large backup import lab</title>')
 .replace('48 generated HEIC photos, 24 MiB, one completed hunt and one raid team','47 Pokémon, 44 HEIC photos (about 9.7 MiB), one completed hunt and one raid team')
 .replace('max="96"','max="45"').replace('0 of 96','0 of 45')
 .replace('</section>','<button id="edit" hidden>Rename sample hunt</button><p id="hunt"></p></section>')
 .replace('/rehearsal/rehearsal.js','/import-lab/rehearsal.js');
assets['/import-lab/rehearsal.js']=assets['/rehearsal/rehearsal.js'];
assets['/private-import/']=await read('account-staging/importer/index.html');
assets['/private-import/app.js']=await read('account-staging/importer/app.js');
assets['/private-import/backup.js']=(await read('collection-backup.js'))+'\n'+(await read('account-staging/photo-format.js'));
assets['/friends/']=await read('account-staging/friends/page.html');
assets['/friends/ui.js']=await read('account-staging/friends/ui.js');
function replaceOnce(source,pattern,sub){
  const next=source.replace(pattern,sub);
  if(next===source)throw Error('Staging build cannot locate source anchor: '+pattern);
  return next;
}
let shell=await read('index.html');
const replace=(pattern,sub)=>{shell=replaceOnce(shell,pattern,sub)};
// Skip costly type lookups on collection rows the other filters already rejected.
const collectionFilterWork=await read('account-staging/collection-filter-work.js');
replace('function filterPokemon(q){',()=>collectionFilterWork+'\nfunction filterPokemon(q){');
replace("p=>{let n=dexNumber(p),types=resolvedPokemonTypes(p).types,iv=pokeIVTotal(p);if(!matchesCollectionSearch(p,n,term,parsed))return false;if(f.type&&!types.some(t=>t.toLowerCase()===f.type.toLowerCase()))return false;if(!matchCollectionStatus(p,f.flag))return false;if(f.minIV&&(iv===null||iv<Number(f.minIV)))return false;if(!collectionCPBoundsMatch(p,f))return false;return true}", "p=>accountCollectionFilterMatch(p,f,term,parsed)");
// Recover an empty filtered collection without erasing the query or sort order.
replace(" pokemonFilters={...collectionFilterDefaults};\n paintCollectionFilters(document);",
 " pokemonFilters={...collectionFilterDefaults,sort:pokemonFilters.sort};\n paintCollectionFilters(document);");
replace("function collectionFormLabel(p){", `function clearEmptyAccountCollection(){
 clearPokeFilters();
 document.querySelector('.filter-panel summary')?.focus({preventScroll:true});
}
function emptyAccountCollection(total,search,filters){
 if(!total)return '<p class="muted">No Pokémon in this collection yet.</p>';
 const filtered=Object.keys(collectionFilterDefaults).some(key=>key!=='sort'&&filters[key]!==collectionFilterDefaults[key]);
 const message=filtered?'No Pokémon match your current filters.':search?'No Pokémon match your search.':'No Pokémon to show.';
 return '<p class="muted">'+message+'</p>'+(filtered?
  '<button type="button" class="secondary collection-clear-empty" onclick="clearEmptyAccountCollection()">Clear collection filters</button>':'');
}
function collectionFormLabel(p){`);
replace(":'<p class=\"muted\">No Pokémon match your filters.</p>');list.querySelectorAll",
 ":emptyAccountCollection(data.pokemon.length,term,f));list.querySelectorAll");
replace('</style>',`.collection-clear-empty{min-height:44px;margin:0 0 .6rem}</style>`);
// Recover active Hunt matches without clearing the Pokémon name or changing a hunt.
replace("function activeHuntFilterMessage(shown){", `function showAllActiveHuntGoals(){
 const selector=document.getElementById('activeHuntGoalFilter');
 if(!selector||tab!=='Hunts')return;
 selector.value='all';setActiveHuntGoal('all');
 selector.focus({preventScroll:true});
}
function activeHuntFilterMessage(shown){`);
replace("+'>'+message+'</p><div id=\"activeHuntRows\">'+rows+'</div>';",
 "+'>'+message+'</p><button id=\"activeHuntClearEmptyGoal\" class=\"secondary hunt-empty-goal\" type=\"button\" onclick=\"showAllActiveHuntGoals()\"'+(shown||selected==='all'?' hidden':'')+'>Show all active goals</button><div id=\"activeHuntRows\">'+rows+'</div>';");
replace(" if(clear)clear.hidden=!activeHuntQuery;", ` if(clear)clear.hidden=!activeHuntQuery;
 const showAll=document.getElementById('activeHuntClearEmptyGoal');
 if(showAll)showAll.hidden=Boolean(shown)||activeHuntGoal==='all';`);
replace('</style>',`.hunt-empty-goal{min-height:44px;margin:0 0 .6rem}.hunt-empty-goal[hidden]{display:none}</style>`);
// Rolycoly's standard GO form: bundled Dex base stats (#837), not research CP.
assets['/raid-schedule.js']=replaceOnce(assets['/raid-schedule.js'], ' const catchReference={',
 ' const catchReference={\n  Rolycoly:{stats:[73,91,102],weather:[\"Partly Cloudy\"]},');

assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 "  const update=()=>{\n   Object.assign(filters,{q:q.value",
 `  const clearQuery=button('Clear search',()=>{q.value='';update();q.focus({preventScroll:true});});
  clearQuery.hidden=!q.value;
  const update=()=>{
   clearQuery.hidden=!q.value;
   Object.assign(filters,{q:q.value`);
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 "return el('div',{class:'dex-controls'},el('label',{class:'dex-q'},'Search the Pokédex',q),",
 "return el('div',{class:'dex-controls'},el('div',{class:'dex-q dex-search-line'},el('label',{},'Search the Pokédex',q),clearQuery),");
assets['/pokedex.css']+='\n.dex-search-line{display:flex;align-items:end;gap:7px;flex-wrap:wrap}.dex-search-line label{flex:1 1 9rem;min-width:0}.dex-search-line button{min-height:44px}.dex-search-line button[hidden]{display:none}\n';
// Let a filtered Pokédex search recover without retyping a species or form.
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 'clearMatchingFilters=null;', 'clearMatchingFilters=null,clearDexFiltersKeepSearch=null;');
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'], '  resetBrowseFilters=()=>{',
 `  clearDexFiltersKeepSearch=()=>{
   type.value=category.value='';
   if(collection)collection.value='';
   include.checked=shiny.checked=false;
   update();
   type.focus({preventScroll:true});
  };
  resetBrowseFilters=()=>{`);
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 "   cta.append(button('Clear search and filters',()=>resetBrowseFilters?.()));",
 `   const hasRefinements=Boolean(filters.type||filters.category||filters.include||filters.shiny||filters.collection);
   if(filters.q.trim()&&hasRefinements)cta.append(button('Clear filters, keep search',()=>clearDexFiltersKeepSearch?.()));
   cta.append(button('Clear search and filters',()=>resetBrowseFilters?.()));`);
// Listing or finding a Dex number doesn't need a text descriptor for every form.
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 "  const numeric=/^0*(\\d+)$/.exec(tokens.join(' '));",
 "  const numeric=/^0*(\\d+)$/.exec(tokens.join(' '));\n  const needsWords=tokens.length>0&&!numeric;");
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 `   for(const form of forms){`,
 `   const speciesOnly=!exactForms&&!category&&!type&&needsWords&&!variants&&
    tokens.every(t=>norm(p.name).includes(t));
   for(const form of forms){
    if(speciesOnly&&form!==base)continue;`);
assets['/pokedex.js']=replaceOnce(assets['/pokedex.js'],
 `    const details=dataOf(p,form);
    if(type&&!details.types.includes(type))continue;
    const descriptor=norm([p.name,form.l,form.c,form.id,...details.types,variants?'shadow purified':''].join(' '));
    if(tokens.length&&!numeric&&!tokens.every(t=>descriptor.includes(t)))continue;
    if(!exactForms&&!category&&!type&&!numeric&&tokens.length&&!variants&&tokens.every(t=>norm(p.name).includes(t))&&form!==base)continue;`,
 `    const types=type||needsWords?dataOf(p,form).types:null;
    if(type&&!types.includes(type))continue;
    if(needsWords){
     const descriptor=norm([p.name,form.l,form.c,form.id,...types,variants?'shadow purified':''].join(' '));
     if(!tokens.every(t=>descriptor.includes(t)))continue;
    }`);
// Clear just the News search without disturbing either selector.
replace(" function setNewsEventSearch(value){newsEventQuery=String(value??'').slice(0,100);renderLiveEvents()}",
 ` function setNewsEventSearch(value){
  newsEventQuery=String(value??'').slice(0,100);
  const clear=document.getElementById('newsClearSearch');if(clear)clear.hidden=!newsEventQuery;
  renderLiveEvents();
 }
 function clearNewsEventQuery(){
  const input=document.getElementById('newsEventSearch');if(!input)return;
  input.value='';input.focus({preventScroll:true});setNewsEventSearch('');
 }`);
replace("  const timeSelect=document.getElementById('newsEventWindow');if(timeSelect)timeSelect.value='all';\n  renderLiveEvents();",
 "  const timeSelect=document.getElementById('newsEventWindow');if(timeSelect)timeSelect.value='all';\n  setNewsEventSearch('');");
replace('<div class="news-filterfields"><input id="newsEventSearch"',
 '<div class="news-filterfields"><div class="news-query"><input id="newsEventSearch"');
replace(`oninput="setNewsEventSearch(this.value)"><select id="newsEventGroup"`,
 `oninput="setNewsEventSearch(this.value)"><button id="newsClearSearch" type="button" class="secondary" onclick="clearNewsEventQuery()"'+(newsEventQuery?'':' hidden')+'>Clear search</button></div><select id="newsEventGroup"`);
replace('</style>',`.news-query{min-width:0;display:flex;gap:6px;align-items:stretch}.news-query input{min-width:0;flex:1}.news-query button{flex:0 0 auto;min-height:44px}.news-query button[hidden]{display:none}@media(max-width:600px){.news-query{grid-column:1/-1}}</style>`);
// Change only the selectors when clearing News filters, not the typed search.
replace(" function resetNewsEventSearch(){", ` function clearNewsEventFilters(){
  newsEventGroup='all';newsEventWindow='all';
  const groupSelect=document.getElementById('newsEventGroup');
  const timeSelect=document.getElementById('newsEventWindow');
  if(groupSelect)groupSelect.value='all';
  if(timeSelect){timeSelect.value='all';timeSelect.focus({preventScroll:true});}
  renderLiveEvents();
 }
 function resetNewsEventSearch(){`);
replace('onclick="resetNewsEventSearch()">Clear filters','onclick="clearNewsEventFilters()">Clear filters');
replace(" const timingDates=timingRange?", ` const clearEmptyFilters=feedback.empty&&(group!=='all'||window!=='all')?
  '<button type="button" class="secondary news-clear-empty" onclick="clearNewsEventFilters()">Clear event filters</button>':'';
 const timingDates=timingRange?`);
replace("+renderJanuaryDateNotices(dateNotices)+renderFebruaryDateNotices(februaryNotices)+empty+notice", "+renderJanuaryDateNotices(dateNotices)+renderFebruaryDateNotices(februaryNotices)+empty+clearEmptyFilters+notice");
replace('</style>',`.news-clear-empty{min-height:44px;margin:.25rem 0 .55rem}</style>`);
// Show a compact, lazy-loaded picture strip for explicitly listed News Pokémon.
const newsPokemonPreview=await read('account-staging/news-pokemon-preview.js');
replace(' function renderEventTile(e,highlight=false,includeNewsTools=false){',
 ()=>newsPokemonPreview+'\n function renderEventTile(e,highlight=false,includeNewsTools=false){');
replace("actions+eventInfographic(e,url)+",
 "actions+(includeNewsTools?newsPokemonPreview(e):'')+eventInfographic(e,url)+");
replace('</style>',`.event-pokemon-preview{display:flex;flex-wrap:wrap;gap:4px;margin:.45rem 0 .55rem;padding:0;list-style:none;min-width:0}.event-pokemon-preview li{display:inline-flex;align-items:center;gap:.25rem;max-width:100%;overflow-wrap:anywhere;padding:.12rem .4rem;border-radius:.55rem;background:#fff1;font-size:.75rem}.event-pokemon-preview img{width:1.5rem;height:1.5rem;object-fit:contain;flex:none}.event-pokemon-preview img[hidden]{display:none}</style>`);
replace('official.map(e=>renderEventTile(e,true))','official.map(e=>renderEventTile(e,true,!dashboard))');
// Give text searches every counted News result without expanding ordinary browsing.
replace(" const section=(heading,rows)=>rows.length?", ` const sectionLimit=terms.length?Infinity:24;
 const section=(heading,rows)=>rows.length?`);
replace("rows.slice(0,24).map(e=>renderEventTile(e,false,!dashboard))",
 "rows.slice(0,sectionLimit).map(e=>renderEventTile(e,false,!dashboard))");
replace("(rows.length>24?","(rows.length>sectionLimit?");
// Give saved lineup search an explicit, accessible way back to the full list.
replace(
 '<label>Find a saved lineup<input type="search" placeholder="Boss, raid type, lineup or Pokémon"></label><p class="muted" role="status"></p>',
 '<div class="raid-boss-search"><label>Find a saved lineup<input type="search" placeholder="Boss, raid type, lineup or Pokémon"></label><button type="button" class="secondary" aria-label="Clear saved lineup search" data-raid-lineup-clear hidden>Clear search</button></div><p class="muted" role="status"></p>');
replace("  const search=root.querySelector('input[type=search]'),summary=root.querySelector(':scope > [role=status]');",
 `  const search=root.querySelector('input[type=search]'),summary=root.querySelector(':scope > [role=status]');
  const clear=root.querySelector('[data-raid-lineup-clear]');`);
replace("   more.hidden=matches.length<=limit;",
 `   if(clear)clear.hidden=!search.value;
   more.hidden=matches.length<=limit;`);
replace("  if(search){search.value=query;search.oninput=()=>{limit=pageSize;render()}}",
 `  if(search){
   search.value=query;
   search.oninput=()=>{limit=pageSize;render()};
   clear.onclick=()=>{search.value='';limit=pageSize;render();search.focus({preventScroll:true})};
  }`);
// Keep browsing compact, but do not count search matches hidden behind Show more.
replace("const visible=list.slice(0,5),more=list.slice(5);",
 "const visible=queryActive?list:list.slice(0,5),more=queryActive?[]:list.slice(5);");
// Make the recovery action visible where a filtered schedule has no results.
replace("  root.append(p);\n }\n root.querySelector('#raidScheduleTier')",
 `  root.append(p);
  if(!raidScheduleBusy&&activeRaidScheduleFilters()){
   const clear=document.createElement('button');
   clear.type='button';
   clear.id='raidClearEmptyFilters';
   clear.className='secondary';
   clear.textContent='Clear raid filters';
   clear.onclick=()=>{
    resetRaidScheduleFilters();
    const field=document.getElementById('raidBossSearch');
    const summary=root.querySelector('[data-raid-disclosure="filters"] summary');
    (raidScheduleQuery.trim()?field:summary)?.focus({preventScroll:true});
   };
   root.append(clear);
  }
 }
 root.querySelector('#raidScheduleTier')`);
replace('</style>','#raidClearEmptyFilters{min-height:44px;margin-top:.35rem}</style>');
// Share Hunt search's Pokémon spelling and Nidoran gender rules with raids.
replace(/function raidScheduleBossMatches\(name,query\)\{[\s\S]*?\n\}(?=\nfunction raidScheduleMatchSummary)/,
 'function raidScheduleBossMatches(name,query){return activeHuntNameMatches(name,query)}');
// Report the feed separately from what the trainer's current filters can show.
replace("function raidScheduleStatus({busy,error,snapshot,now,hasAnnouncements,hasSavedListings}){",
 "function raidScheduleStatus({busy,error,snapshot,now,hasAnnouncements,hasSavedListings,hasVisibleSaved=true,hasVisibleAnnouncements=true}){");
replace("  if(fresh&&hasSavedListings)return 'Refresh failed. Showing recent saved community listings.';",
 `  if(fresh&&hasSavedListings)return hasVisibleSaved?'Refresh failed. Showing recent saved community listings.':
   'Refresh failed. Saved community listings are available, but none match this view.';
  if(hasAnnouncements&&!hasVisibleAnnouncements)return 'Community listings unavailable. No official announcements match this view.';`);
replace(` const announcements=lineups.length>0||rotations.some(r=>!r.group);
 const status=raidScheduleStatus({busy:raidScheduleBusy,error:raidScheduleError,
  snapshot:raidScheduleCache,now,hasAnnouncements:announcements,hasSavedListings:rows.length>0||rotations.some(r=>r.group)});`,
 ` const hasVisibleAnnouncements=lineups.length>0||rotations.some(r=>!r.group);
 const hasVisibleSaved=rows.length>0||rotations.some(r=>r.group);
 const checkingFallback=raidScheduleError&&!raidScheduleBusy;
 const allRotations=checkingFallback?RaidSchedule.rotations(now,'',raidScheduleCache):rotations;
 const hasAnnouncements=hasVisibleAnnouncements||checkingFallback&&
  (RaidSchedule.eventLineups(now,'').length>0||allRotations.some(r=>!r.group));
 const hasSavedListings=hasVisibleSaved||checkingFallback&&
  (RaidSchedule.visible(raidScheduleCache,now,'').length>0||allRotations.some(r=>r.group));
 const status=raidScheduleStatus({busy:raidScheduleBusy,error:raidScheduleError,
  snapshot:raidScheduleCache,now,hasAnnouncements,hasSavedListings,hasVisibleSaved,hasVisibleAnnouncements});`);
// Tolerate ordinary keyboard spellings and form words without relaxing exact # searches.
replace(
 "return [p.name,p.nickname,p.flags,p.form,collectionFormLabel(p),dex?'#'+dex:'',dex||''].join(' ').toLowerCase().includes(token);",
 `const query=token.normalize('NFKD').replace(/\\p{Diacritic}/gu,'');
 const nidoran=huntSuggestionNameKey(query);
 if(nidoran.startsWith('nidoran:'))return huntSuggestionNameKey(p.name)===nidoran;
 const fields=[p.name,p.nickname,p.flags,p.form,collectionFormLabel(p),dex?'#'+dex:'',dex||''].join(' ');
 if(fields.toLowerCase().includes(token))return true;
 return /[a-z0-9♀♂]/.test(query)&&activeHuntNameMatches(fields,query);`);
// During a retry, show what is actually available instead of repeating a stale error.
replace("if(eventFeedPending)return 'Refreshing…';", "if(eventFeedPending)return eventFeed?'Refreshing · showing saved events':'Checking for events…';");
replace("const error=!eventFeed&&eventFeedError?", "const error=!eventFeedPending&&!eventFeed&&eventFeedError?");
replace(". Try again when online.</p>", ". Use Refresh events to try again.</p>");
// A redraw in Hunts keeps the trainer's explicitly opened history visible.
replace(" const renderHunt=(h,done)=>{", ` const historyOpen=Boolean(document.querySelector('#view details.hunt-completed[open]'));
 const openCompletedLogs=new Set(Array.from(document.querySelectorAll('#view details.hunt-completed details[open][data-completed-hunt-log]'),d=>d.dataset.completedHuntLog));
 const renderHunt=(h,done)=>{`);
replace("done?completedHuntHistory(h):activeHuntHistory", "done?completedHuntHistory(h,openCompletedLogs.has(String(h.id))):activeHuntHistory");
replace('<details class="card hunt-completed"><summary', `<details class="card hunt-completed"'+(historyOpen?' open':'')+'><summary`);
replace('function completedHuntHistory(h){','function completedHuntHistory(h,open=false){');
replace(
 `(rows?'<details><summary>Recent encounters</summary>'`,
 `(rows?'<details data-completed-hunt-log="'+esc(String(h.id))+'"'+(open?' open':'')+'><summary>Recent encounters</summary>'`);
// Reset the completed-hunt dropdowns without clearing the typed search.
replace('function completedHuntFilterMessage(shown,goal){', `function clearCompletedHuntFilters(){
 if(tab!=='Hunts'||(completedHuntGoal==='all'&&completedHuntResultFilter==='all'))return;
 completedHuntGoal='all';completedHuntResultFilter='all';
 restoreCompletedHuntFilter('completedHuntGoalFilter');
}
function completedHuntFilterMessage(shown,goal){`);
replace(`+'</p><div id="completedHuntRows">'+rows+'</div>';`, `+'</p>'+
  '<button id="completedHuntClearFilters" class="secondary" type="button" onclick="clearCompletedHuntFilters()"'+(shown||(goal==='all'&&completedHuntResultFilter==='all')?' hidden':'')+'>Clear completed hunt filters</button><div id="completedHuntRows">'+rows+'</div>';`);
replace(` if(clear)clear.hidden=!completedHuntQuery;
 if(status){`, ` if(clear)clear.hidden=!completedHuntQuery;
 const reset=document.getElementById('completedHuntClearFilters');
 if(reset)reset.hidden=shown>0||(completedHuntGoal==='all'&&completedHuntResultFilter==='all');
 if(status){`);
// Reuse the raid catch table's verified weather on hundo suggestions.
const huntCatchWeather=await read('account-staging/hunt-catch-weather.js');
replace('function paintHuntSuggestions(){',()=>huntCatchWeather+'\nfunction paintHuntSuggestions(){');
replace(`  const cpLabel=huntSuggestionCPLabel(option);`,
 `  const cpLabel=option.goal==='hundo'&&!['Max Battle','Field Research'].includes(option.kind)?huntSuggestionCatchCP(option):huntSuggestionCPLabel(option);`);
// Match same-goal active hunts without collapsing Nidoran or named forms.
const huntSuggestionIdentity=await read('account-staging/hunt-suggestion-identity.js');
replace('function huntSuggestionActive(hunts,option){',()=>huntSuggestionIdentity+'\nfunction huntSuggestionActive(hunts,option){');
replace('newsEventNorm(h.name)===newsEventNorm(option.name)','huntSuggestionNameKey(h.name)===huntSuggestionNameKey(option.name)');
replace("const key=r.name.toLowerCase()+'|'+r.kind;","const key=huntSuggestionNameKey(r.name)+'|'+r.kind;");
// Only the signed-in app passes its current tab's records to the read-only Dex.
for(const target of ['GoPokedex.mount(node);','GoPokedex.mount(node)}']){
 replace(target,target.replace('mount(node)','mount(node,{readCollection:()=>data.pokemon})'));
}
replace(/<link rel="manifest"[^>]*>/,'');
replace(/<link rel="apple-touch-icon"[^>]*>/,'');
replace(/<script>\s*window\.safeAppUpdate[\s\S]*?<\/script>/,'');
replace(/<script src="\.\/cloud-backup-core[^>]*><\/script><script src="\.\/cloud-backup-ui[^>]*><\/script>/,'');
replace(/(<script src="\.\/pokemon-artwork[^>]*><\/script>)/,'$1<script id="stage-boot" type="application/json">__STAGING_BOOT__</script><script src="/stage-photo-format.js"></script><script src="/stage-client.js"></script>');
replace(/<body>/,'<body><section id="stage-gate"><p id="stage-gate-text" role="status">Checking this staging sign-in…</p><button type="button" id="stage-retry">Try again</button> <a href="/">Reopen staging</a></section><aside id="stage-panel"><strong>Private staging · synthetic data only</strong><p>Use test Pokémon only. This copy is separate from the live app. Save a test snapshot before leaving. To see changes saved on another device, check for saved changes.</p><button type="button" id="stage-save">Save test snapshot</button> <button type="button" id="stage-check-saved">Check for saved changes</button> <button type="button" id="stage-export" hidden>Prepare staging backup</button> <a id="stage-export-link" hidden>Download staging JSON</a> <button type="button" id="stage-sample-preview">Preview sample backup</button> <button type="button" id="stage-batch-preview">Preview 42-photo sample</button> <button type="button" id="stage-mixed-preview">Preview mixed photo sample</button> <button type="button" id="stage-destination-preview">Try read-only destination preview</button> <a href="/rehearsal/">Large backup rehearsal</a> <a href="/import-lab/">Large backup import lab</a> <a href="/compare/">Compare your backup (read only)</a> <a id="stage-signout" href="/cdn-cgi/access/logout">Sign out</a><p id="stage-status" role="status"></p></aside>');
replace('</body>','<dialog id="stage-sample-dialog"><h2>Generated sample backup</h2><p>Only the built-in test file is used. This does not open a live backup.</p><p id="stage-sample-detail" role="status"></p><ul id="stage-sample-issues"></ul><button type="button" id="stage-sample-apply" hidden>Add sample items</button> <button type="button" id="stage-sample-close">Close</button></dialog><dialog id="stage-destination-dialog" aria-labelledby="stage-destination-title"><h2 id="stage-destination-title">Read-only destination preview</h2><p>Both sides use generated examples, not your backup or account. Nothing can be imported from this preview.</p><label for="stage-destination-scenario">Sample destination</label> <select id="stage-destination-scenario"><option value="overlap">Has some saved Pokémon</option><option value="empty">No saved Pokémon</option></select><dl id="stage-destination-report" aria-live="polite"><dt>Would add</dt><dd data-additions></dd><dt>Pokémon already present</dt><dd data-already></dd><dt>Conflicts with saved items (kept as-is)</dt><dd data-conflicts></dd><dt>Possible repeat scans (still counted as additions)</dt><dd data-matches></dd></dl><p>Matching appraisal stats don’t prove two Pokémon are the same. The destination trainer profile and meetups stay as they are.</p><button type="button" id="stage-destination-close">Close</button></dialog><script src="/stage-sample-import.js"></script><script src="/stage-photo-fixtures.js"></script><script src="/stage-sample-ui.js"></script><script src="/stage-destination-preview.js"></script></body>');
replace('</style>','\nhtml:not([data-stage-open]) body>*:not(#stage-gate):not(script){display:none!important} html[data-stage-open] #stage-gate{display:none} #stage-panel,#stage-gate{margin:0 auto;padding:12px;max-width:900px;color:#eefcff;background:#172f48} #stage-panel a,#stage-gate a{color:#a6ecff} #stage-status{min-height:20px;margin:4px 0}.stage-photo-issue{display:flex!important;flex-direction:column;justify-content:center;gap:.5rem;padding:.8rem;text-align:center;font-size:1rem!important} #stage-destination-dialog{box-sizing:border-box;width:min(92vw,34rem);max-height:85vh;overflow:auto} #stage-destination-report dt{margin-top:10px;font-weight:700} #stage-destination-report dd{margin:2px 0 0}\n</style>');
// Only explicit, successfully validated Pokémon editor actions opt into auto-save.
replace('function save(){','function save(autoPokemon=false){');
replace('try{writeCollection()}catch(error){','try{if(autoPokemon)stageWithPokemonEdit(()=>writeCollection());else writeCollection()}catch(error){');
replace("if(save()&&typeof after==='function')after()","if(save(['Add Pokémon','Edit Pokémon','Review appraisal import'].includes(title))&&typeof after==='function')after()");
replace('return \'<h2>My Pokémon</h2><div class="collection-toolbar">\'', 'return \'<h2>My Pokémon</h2><div id="myPokemonSync" class="collection-sync" hidden><p id="myPokemonSyncStatus" role="status"></p><button type="button" class="secondary" onclick="stageOpenCollectionSync()">Account sync</button></div><div class="collection-toolbar">\'');
replace("view.innerHTML=pokemonSectionNav()+(pokemonSection==='dex'?'<div id=\"goPokedex\"></div>':collectionWorkspace());", "$&stagePaintCollectionSync();");
replace('</style>','[hidden].collection-sync{display:none} .collection-sync{margin:0 0 .7rem;padding:.55rem .7rem;border:1px solid currentColor;border-radius:.6rem;display:flex;align-items:center;justify-content:space-between;gap:.35rem .65rem;flex-wrap:wrap} .collection-sync p{margin:0;flex:1 1 10rem} .collection-sync button{min-height:44px}</style>');
replace(/<button[^>]*onclick="safeAppUpdate\(this\)"[^>]*>[\s\S]*?<\/button>/g,'');
replace(/if\('serviceWorker'in navigator\)navigator\.serviceWorker\.register.*?;\n/,'\n');
replace(/const KEY='pokecommand:data:v1';const defaults=\(\)=>\(.*?\);let/, "const KEY='pokecommand:data:v1';const defaults=()=>({version:1,trainer:'Trainer',hunts:[],pokemon:[],community:[]});let");
replace(/const PHOTO_DB=.*?async function showPokemonPhotos\(\)\{/, `const photoUrls=new Map();
async function validatePokemonPhoto(file){
 stageAssertActive();
 stageReadingPhoto++;
 try{
  if(stageBoot.chunked&&file.size>8*1024*1024)throw Error('This appraisal exceeds the 8 MiB per-photo limit.');
  const mime=StagePhotoFormat.inspect(file.type,new Uint8Array(await file.slice(0,StagePhotoFormat.headerBytes).arrayBuffer()));
  stageAssertActive();
  if(!mime)throw Error('Unsupported photo format. The original was kept.');
 }finally{stageReadingPhoto--;}
}
async function savePokemonPhoto(id,file){
 await validatePokemonPhoto(file);
 stageAssertActive();
 stagePhotos.set(id,file);stageDirty('pokemon');
}
async function showPokemonPhotos(){`);
replace(/ let db;\s*try\{\s*db=await photoDatabase\(\);\s*const images=new Map\(\);[\s\S]*?const photo=images.get\(id\),art=node.dataset.pokeArt;/, ` try{
  for(const node of nodes){
   if(!node.isConnected)continue;
   const id=node.dataset.pokePhoto;
   const accountBeta=Boolean(document.getElementById('account-beta-reopen'));
   const knownPhoto=stageRemoteIds.has(id)||stagePhotos.has(id);
   const photo=await stageLoadPhoto(id).catch(()=>undefined),art=node.dataset.pokeArt;
   if(!node.isConnected||!stageValid||stageClosed||document.hidden)continue;
   if(accountBeta&&knownPhoto&&!photo){
    node.replaceChildren(document.createTextNode('Saved appraisal couldn’t load.'));
    node.classList.add('stage-photo-issue');
    if(node.closest('#detailPhoto')){
     const retry=document.createElement('button');
     retry.type='button';retry.className='secondary';retry.textContent='Retry photo';
     retry.addEventListener('click',()=>{
      retry.disabled=true;
      stageRemoteCache.delete(id);
      showPokemonPhotos();
     });
     node.append(retry);
    }
    continue; // Never disguise an unreadable saved appraisal as species artwork.
   }`);
replace(/\}catch\(e\)\{console.warn\('Pokémon photos unavailable',e\)\}finally\{if\(db\)db.close\(\)\}/,"}catch(e){console.warn('Pokémon photos unavailable',e)}");
replace(/image.onerror=\(\)=>\{if\(image.isConnected\)image.replaceWith\(node\)\};/, "image.onerror=()=>{if(image.isConnected){if(photo){node.textContent='Saved appraisal not supported by this browser';node.removeAttribute('data-poke-photo');}image.replaceWith(node)}};");
// A photo can be attached without re-running OCR or overwriting the saved Pokémon details.
replace(/(function editPokemon\(id\)\{[^\n]+?)(,f=>\{let obj=\{id:id\|\|uid\(\)\};[^\n]+?)(else data\.pokemon\.push\(obj\))(\}\);const form=)/,
 (all,start,changes,push,finish)=> start+`+(stageBoot.chunked?'<label>Appraisal photo (optional)<input type="file" name="stageAppraisal" accept="image/*,.heic,.heif,.avif"></label>':'')`+changes+push+`;
  const photo=f.get('stageAppraisal');
  if(photo?.size)return ()=>savePokemonPhoto(obj.id,photo).then(()=>render()).catch(error=>{
   if(!stageClosed)document.getElementById('stage-status').textContent='Appraisal not attached: '+error.message;
  });`+finish);
// The Pokémon tile opens the inline editor, not the Add Pokémon form.
replace(/^function showPokemonDetail\(id\)\{[^\n]+/m,line=>{
 const photoPicker="'<div id=\"detailPhotoPicker\" hidden><label for=\"detailAppraisal\">Change appraisal photo (optional)</label><input id=\"detailAppraisal\" type=\"file\" accept=\"image/*,.heic,.heif,.avif\"><p class=\"muted\">Choose a photo, then tap Save changes and Save to account.</p><p id=\"detailPhotoStatus\" role=\"status\"></p></div>'";
 if(line.includes('+localAppraisalPhotoControls()+')){
  line=replaceOnce(line,"+localAppraisalPhotoControls()+","+(document.getElementById('account-beta-reopen')?"+photoPicker+":'')+");
  line=replaceOnce(line,'mountLocalPhotoEditor(d,p);','');
 }else{
 line=replaceOnce(line,"+pokemonPhotoTile(p)+'</div><p", "+pokemonPhotoTile(p)+'</div>'+(document.getElementById('account-beta-reopen')?"+photoPicker+":'')+'<p");
 }
 line=replaceOnce(line,"let editing=false;function toggle(on){editing=on;",`const picker=d.querySelector('#detailPhotoPicker'),fileInput=d.querySelector('#detailAppraisal'),photoStatus=d.querySelector('#detailPhotoStatus');
 const detailSave=d.querySelector('#detailSave');
 let editing=false;function toggle(on){editing=on;
  if(picker){picker.hidden=!on;if(!on){fileInput.value='';photoStatus.textContent='';}}
 `);
 line=replaceOnce(line,"d.querySelector('#detailSave').addEventListener('click',()=>{","detailSave.addEventListener('click',async()=>{");
 line=replaceOnce(line,"if(!collectionCanWrite())return;Object.assign(p,saveAutomaticTyping({...p,...changes},p));if(!save())return;",`if(!collectionCanWrite())return;
 const file=fileInput?.files[0];
 if(file){
  detailSave.disabled=true;photoStatus.textContent='Checking the selected photo…';
  try{
   await validatePokemonPhoto(file);
   if(!d.open||!editing||!fileInput.isConnected||fileInput.files[0]!==file)return;
   stageAssertActive();
  }catch(error){
   if(photoStatus.isConnected&&editing)photoStatus.textContent=error.message;
   return;
  }finally{detailSave.disabled=false;}
 }
 Object.assign(p,saveAutomaticTyping({...p,...changes},p));if(!save(true))return;
 if(file){
  stagePhotos.set(id,file);stageDirty('pokemon');
  d.querySelector('#detailPhoto').innerHTML=pokemonPhotoTile(p);
  render();
 }
 `);
 line=replaceOnce(line,"toggle(false)});d.querySelector('#detailDelete')","toggle(false);if(picker)d.querySelector('#detailNotice').textContent='Changes saved in this tab. Keep the app open for automatic account save, or use Save to account.'});d.querySelector('#detailDelete')");
 return line;
});
// One toggle in add/edit, appraisal review, and the Pokémon detail dialog.
const shinyControls=await read('account-staging/shiny-controls.js');
replace('function field(k,label,value=',()=>shinyControls+'\nfunction field(k,label,value=');
replace('</style>','.account-shiny-row{margin:8px 0 13px}.bulk-review-tools .account-shiny-row{margin:0}.account-shiny-row button{min-height:44px;border:1px solid #8194ab}.account-shiny-row [aria-pressed=true]{background:#514019;color:#fff3bc;border-color:#ffd66c;font-weight:750}</style>');
replace("modal(id?'Edit Pokémon':'Add Pokémon',keys.map","modal(id?'Edit Pokémon':'Add Pokémon',accountShinyButton()+keys.map");
replace("const form=document.querySelector('#modal #editform');mountRaidMovesetRating(form,",
 "const form=document.querySelector('#modal #editform');accountBindShinyForm(form);mountRaidMovesetRating(form,");
replace(/^function openAppraisalReview\(\)\{[^\n]+/m,line=>{
 line=replaceOnce(line,"+field('name','Pokémon name / species'",`+accountShinyButton()+'<input type="hidden" name="flags" value="">'+field('name','Pokémon name / species'`);
 line=replaceOnce(line,"hp:f.get('hp'),fast:","hp:f.get('hp'),flags:f.get('flags'),fast:");
 return replaceOnce(line,"const form=document.getElementById('editform');mountScanFormPicker",
  "const form=document.getElementById('editform');accountBindShinyForm(form);mountScanFormPicker");
});
replace(/(function showPokemonDetail\(id\)\{[^]*?)(let editing=false;function toggle\(on\)\{editing=on;)/,
 (all,start)=>replaceOnce(start,"+collectionFormBadge(collectionFormLabel(p))+"," +collectionFormBadge(collectionFormLabel(p))+accountShinyButton()+")+
 "let editing=false;const paintShiny=accountBindShinyDetail(d,p,()=>editing);function toggle(on){editing=on;paintShiny();");
// Bulk screenshot/video review: reuse the same per-record Shiny control.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "Text-based suggestions are experimental; add missing Shadow, Shiny, Purified or other flags manually.",
 "Text suggestions are experimental. Use the Shiny button for a verified shiny, and check other flags manually.");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `+'</div><button class="secondary"`,
 `+'</div><div class="row bulk-review-tools">'+accountShinyButton()+'<button class="secondary"`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'View captured frame</button></div>', 'View captured frame</button></div></div>');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  mountScanFormPicker(locate('name'),locate('form'),'bulkScanFormPicker-'+i);",
 `  const shiny=locate('flags')?.closest('.bulk-row')?.querySelector('[data-account-shiny]');
  shiny?.setAttribute('aria-label','Shiny for candidate '+(i+1));
  accountBindShinyToggle(shiny,locate('flags'));
  mountScanFormPicker(locate('name'),locate('form'),'bulkScanFormPicker-'+i);`);
replace(/async function readBackupPhotos\(ids\)\{[\s\S]*?\n\}\nfunction encodeBackupPhoto/, 'async function readBackupPhotos(ids){const saved=await stageSavedPhotos(new Set(ids));return ids.map(id=>stagePhotos.get(id)??saved.get(id));}\nfunction encodeBackupPhoto');
replace(/const privateCloudEndpoint=.*?;/,"const privateCloudEndpoint='';");
replace(/const pokemonCloud=createPokémonCloudControls\([\s\S]*?\);\npokemonCloud\?\.start\(\);/,'const pokemonCloud=null;');
replace(/async function restore\(file\)\{[^\n]+?(?=async function requestPortrait)/,"async function restore(){alert('Real backup import is disabled in staging.');}");
// Do not show the local app's optional launcher after opening the account itself.
if(shell.includes('function optionalAccountEntry(){')){
 replace(/function optionalAccountEntry\(\)\{[\s\S]*?\n\}/,'');
 replace("modal('Settings & backups',optionalAccountEntry()+","modal('Settings & backups',");
}
// Both recovery entry points use this renderer. Real backup files never belong in staging.
replace(/function backupControls\(advanced=true\)\{[\s\S]*?(?=\nfunction combineControls)/,`function backupControls(){
 return '<h3>Generated backups only</h3><p class="notice">Do not use your real PokéCommand backup here. To export your saved staging copy, use Prepare staging backup at the top of the page.</p>'+
  '<p>Use a generated sample to test backup recovery, or open the separate 24 MiB rehearsal.</p>'+
  '<p><button type="button" class="secondary" onclick="document.getElementById(\\'modal\\').close();document.getElementById(\\'stage-sample-preview\\').focus()">Go to sample backups</button> <a href="/rehearsal/">Open large backup rehearsal</a></p>';
}`);
replace(/function preparePokemonRecovery\([^\n]+\{[\s\S]*?(?=\nasync function)/,'function preparePokemonRecovery(){}\n');
replace(/Version (0\.13\.[0-9]+)/,'Staging · $1');
replace(/<meta name="pokecommand-build" content="(0\.13\.[0-9]+)"/,'<meta name="pokecommand-build" content="staging-$1"');
replace(/Saved on this device only\. No Pokémon GO sign-in needed\./,'Use Save test snapshot to keep this staging profile.');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],/const BULK_DIAG_ENDPOINT[\s\S]*?(?=\nfunction bulkStatus)/,'async function bulkAutoReport(){}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],/Anonymised recognition diagnostics are automatically submitted to private storage after scanning \(verification may be required\)\./,'Automatic reports are disabled in staging.');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'Diagnostic reporting will start after analysis.','Automatic reports are disabled in staging.');
// Retry the rendered tiles only after all draft appraisal images have been saved.
if(shell.includes('function refreshCollectionImages(')){
 assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
  "  document.getElementById('modal').close();\n  alert('Imported '+added.length",
  "  document.getElementById('modal').close();\n  void refreshCollectionImages(null,added.map(row=>row.id)).catch(()=>{});\n  alert('Imported '+added.length");
}
// Photo recovery has its own review action; it never enters the Pokémon import path.
const photoRecovery=await read('account-staging/bulk-photo-recovery.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkFramePreview(i){',
 ()=>photoRecovery+'\nfunction bulkFramePreview(i){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  mountScanFormPicker(locate('name'),locate('form'),'bulkScanFormPicker-'+i);\n }\n}",
 "  mountScanFormPicker(locate('name'),locate('form'),'bulkScanFormPicker-'+i);\n }\n offerBulkPhotoRecovery(root);\n}");
// Account bulk imports modify the in-tab draft; saving an account is still explicit.
const accountBulkDraft="typeof stageAccountToggle!=='undefined'&&Boolean(stageAccountToggle)";
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'No existing Pokémon will be overwritten.</p>',
 "No existing Pokémon will be overwritten.</p>'+("+accountBulkDraft+"?'<p class=\"notice\">Imports are prepared in this tab. Keep the app open for automatic account save, or use Save to account.</p>':'')+'");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "alert('Imported '+added.length+' Pokémon.'",
 "alert(("+accountBulkDraft+"?'Added to your unsaved account changes: ':'Imported ')+added.length+' Pokémon.'");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "+' Review their details in your collection.');",
 "+("+accountBulkDraft+"?' Tap Save to account and wait for confirmation. Closing this tab first will lose these imports.':' Review their details in your collection.'));");

// Report which accepted screenshots produced no review result.
const screenshotFailures=await read('account-staging/screenshot-failure-summary.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'async function bulkAnalyseImages(){',
 ()=>screenshotFailures+'\nasync function bulkAnalyseImages(){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 ' let failures=0;',' let failures=0;const failedScreenshots=[];');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 '    failures++;','    failures++;failedScreenshots.push(i+1);');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "if(failures)bulkStatus('Finished with '+failures+' unreadable screenshot(s). Review '+state.rows.length+' results; no Pokémon have been imported.');",
 "if(failures)bulkStatus(bulkScreenshotFailureSummary(failedScreenshots,state.rows.length));");
// Keep zero-result advice specific to the selected media; do not change recognition.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "if(!rows.length){root.innerHTML='<p class=\"notice\">No Pokémon names or appraisal bars were recognised. Try a clearer recording.</p>';return}",
 `if(!rows.length){
  const screenshots=bulkState.imageFiles?.length>0&&!bulkState.file;
  root.innerHTML=screenshots?
   '<p class="notice">No Pokémon were recognised in these screenshots. Try an uncropped Appraise screenshot with the name and all three IV bars visible. PNG or JPEG is best if the file could not be opened.</p>':
   '<p class="notice">No Pokémon were recognised in this video. Keep Appraise open, pause for 2–3 seconds on each Pokémon, and try a short clip first.</p>';
  return;
 }`);
// Screenshot indexes refer to the accepted batch, not video seconds.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'hp:bars.hp,time:i,blob:file,raw,include:false',
 'hp:bars.hp,time:i,screenshotIndex:i+1,screenshotCount:files.length,blob:file,raw,include:false');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `<small>Frame at '+p.time.toFixed(1)+'s · '+(p.observations||1)+' observation(s)</small>`,
 `<small>'+(p.screenshotIndex?'Screenshot '+p.screenshotIndex+' of '+p.screenshotCount:'Frame at '+p.time.toFixed(1)+'s · '+(p.observations||1)+' observation(s)')+'</small>`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `+i+')">View captured frame</button>`,
 `+i+')">'+(p.screenshotIndex?'View screenshot':'View captured frame')+'</button>`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "img.alt='Captured Pokémon appraisal frame';",
 "img.alt=p.screenshotIndex?'Pokémon appraisal screenshot':'Captured Pokémon appraisal frame';");
// Use live field validity to explain selection readiness beside the import button.
const bulkReviewSelection=await read('account-staging/bulk-review-selection.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'function bulkSelectReview(select){',
 ()=>bulkReviewSelection+'\nfunction bulkSelectReview(select){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 ` '<div class="row"><button type="button" onclick="bulkCommit()">`,
 ` (${accountBulkDraft}?'<p id="bulkReviewReady" class="muted" role="status"></p><button type="button" class="secondary" id="bulkReviewCorrection" hidden>Go to first correction</button>':'')+'<div class="row"><button type="button" onclick="bulkCommit()">`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],' offerBulkPhotoRecovery(root);',
 ` if(${accountBulkDraft})bulkMountAccountSelection(root);
 offerBulkPhotoRecovery(root);`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " const status=document.getElementById('bulkSelectionStatus');",
 " accountBulkSelectionRefresh.get(root)?.updateAll();\n const status=document.getElementById('bulkSelectionStatus');");

// Native confirmation can blur an installed iPhone app and lock its session.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'onclick="bulkCommit()">Import selected Pokémon</button><button',
 'id="bulkImportSelected" onclick="bulkCommit()">Import selected Pokémon</button><button');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkFramePreview(i){',
 `let bulkPendingConfirmation=null;
function bulkImportFeedback(message,{focus=false}={}){
 const feedback=document.getElementById('bulkImportFeedback');
 if(feedback){
  feedback.textContent=message;feedback.hidden=false;
  if(focus){feedback.focus({preventScroll:true});feedback.scrollIntoView({block:'nearest'});}
 }
 bulkStatus(message);
}
function bulkConfirmInApp(root,expected,summary){
 root.querySelector('#bulkImportConfirmation')?.remove();
 const feedback=root.querySelector('#bulkImportFeedback');
 if(feedback){feedback.hidden=true;feedback.textContent='';}
 const panel=document.createElement('div');panel.id='bulkImportConfirmation';
 panel.className='notice';panel.setAttribute('role','group');panel.setAttribute('aria-label','Confirm Pokémon import');
 const copy=document.createElement('p');copy.textContent=summary;copy.style.whiteSpace='pre-line';
 const action=document.createElement('button');action.type='button';action.textContent='Add to collection';
 const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Back to review';
 const controls=document.createElement('div');controls.className='row';controls.append(action,cancel);panel.append(copy,controls);
 const trigger=root.querySelector('#bulkImportSelected');
 bulkPendingConfirmation=expected;
 action.onclick=()=>{panel.remove();void bulkCommit(expected);};
 cancel.onclick=()=>{bulkPendingConfirmation=null;panel.remove();trigger?.focus();};
 root.querySelector('#bulkImportFeedback').before(panel);
 action.focus();
 panel.scrollIntoView({block:'nearest'});
}
function bulkFramePreview(i){`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "</div>';\n if(typeof mountScanFormPicker",
 `</div><p id="bulkImportFeedback" class="notice" role="status" tabindex="-1" style="white-space:pre-line" hidden></p>';\n if(typeof mountScanFormPicker`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'async function bulkCommit(){','async function bulkCommit(confirmed=null){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " if(errors.length){alert(errors.join('\\n'));return}\n if(!rows.length){alert('Select at least one complete Pokémon.');return}",
 ` if(errors.length||!rows.length){
  const message=errors.length?errors.join('\\n'):'Select at least one complete Pokémon.';
  if(${accountBulkDraft}){
   bulkPendingConfirmation=null;
   root.querySelector('#bulkImportConfirmation')?.remove();
   bulkImportFeedback('Nothing was added. '+message,{focus:true});
  }else alert(message);
  return;
 }`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " if(!confirm('Add '+rows.length+' Pokémon to your collection? Existing entries will remain unchanged.'+duplicateMessage))return;\n if(typeof collectionCanWrite==='function'&&!collectionCanWrite())return;",
 ` const summary='Add '+rows.length+' Pokémon to your collection? Existing entries will remain unchanged.'+duplicateMessage;
 const signedInReview=${accountBulkDraft};
 if(signedInReview){
  const fields=JSON.stringify(rows.map(row=>row.p));
  if(!confirmed){bulkConfirmInApp(root,{root,source:bulkState.rows,fields,frames:rows.map(row=>row.frame),summary},summary);return;}
  const current=confirmed===bulkPendingConfirmation&&confirmed.root===root&&confirmed.source===bulkState.rows&&confirmed.fields===fields&&confirmed.summary===summary&&rows.every((row,i)=>row.frame===confirmed.frames[i]);
  bulkPendingConfirmation=null;
  if(!current){bulkImportFeedback('The selection changed. Review it and tap Import selected Pokémon again. Nothing was added.');return;}
  try{stageAssertActive()}catch{
   bulkImportFeedback('Nothing was added. Reconnect if asked, then tap Import selected Pokémon again. Your scan is still here.');return;
  }
 }else if(!confirm(summary))return;
 if(typeof collectionCanWrite==='function'&&!collectionCanWrite(!signedInReview)){
  if(signedInReview)bulkImportFeedback('Nothing was added. Return to your account and retry this review.');
  return;
 }
 if(signedInReview)bulkImportFeedback('Checking the selected appraisal images…');`);

// Validate the captured frames before adding records to the signed-in draft.
// Once validated, record and photo staging run together with no async gap.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  data.pokemon.push(...added);",
 `  const signedInBulk=${accountBulkDraft};
  if(signedInBulk){
   const originalRows=bulkState.rows;
   const originalCollection=data.pokemon;
   const unchanged=()=>{
    if(!root.isConnected||bulkState.cancel||bulkState.rows!==originalRows||data.pokemon!==originalCollection)return false;
    const selection=[...root.querySelectorAll('[data-bulk-include]:checked')];
    return selection.length===rows.length&&selection.every((input,i)=>{
     const now=bulkReadReviewRow(root,Number(input.dataset.bulkInclude));
     return !now.error&&now.frame===rows[i].frame&&JSON.stringify(now.p)===JSON.stringify(rows[i].p);
    });
   };
   try{
    for(const row of rows)await validatePokemonPhoto(row.frame);
    stageAssertActive();
    if(!unchanged())throw Error('The review changed. Check the selection before retrying.');
   }catch(error){
    bulkLog('import-photo-preflight-error',{error:String(error?.message||error)});
    bulkImportFeedback('Nothing was added. '+(stageValid&&!document.hidden?String(error?.message||'Could not read the captured images.'):'Return to PokéCommand and reconnect if asked.')+' Your scan is still available to retry in this tab.');
    return;
   }
  }
  data.pokemon.push(...added);`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'try{persisted=save()===true}','try{persisted=save(signedInBulk)===true}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  for(let i=0;i<added.length;i++){\n   try{await savePokemonPhoto(added[i].id,rows[i].frame)}\n   catch(e){photoFailures++;bulkLog('import-photo-error',{index:i,error:String(e?.message||e)})}\n  }",
 `  if(signedInBulk){
   for(let i=0;i<added.length;i++)stagePhotos.set(added[i].id,rows[i].frame);
   stageDirty('pokemon');
  }else for(let i=0;i<added.length;i++){
   try{await savePokemonPhoto(added[i].id,rows[i].frame)}
   catch(e){photoFailures++;bulkLog('import-photo-error',{index:i,error:String(e?.message||e)})}
  }`);

assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  alert(("+accountBulkDraft+"?'Added to your unsaved account changes: ':'Imported ')",
 `  if(signedInBulk){
   const sync=document.getElementById('myPokemonSync');
   const notice=document.createElement('p');notice.id='bulkImportDone';notice.className='notice';notice.setAttribute('role','status');
   notice.textContent='Added '+added.length+' Pokémon to this tab. Keep the app open until saved to account.';
   if(sync)sync.after(notice);else document.getElementById('view')?.prepend(notice);
   notice.scrollIntoView({block:'nearest'});
   return;
  }
  alert((${accountBulkDraft}?'Added to your unsaved account changes: ':'Imported ')`);

// Signed-in video appraisals can lose the small HP line in the full-frame OCR.
const videoHPRetry=await read('account-staging/video-hp-retry.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'function bulkPossibleCP(parsed,bars){',
 ()=>videoHPRetry+'\nfunction bulkPossibleCP(parsed,bars){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `const parsed=bulkParseText(raw);Object.assign(parsed,bulkParseHP(raw));parsed.flags=bulkAttributeSuggestions(raw);`,
 `const parsed=bulkParseText(raw);Object.assign(parsed,bulkParseHP(raw));
 if(video&&parsed.name&&!parsed.maxHP&&!bulkHasNumericHPReading(raw)){
  try{const hp=await bulkReadMissingVideoHP(canvas);if(hp){Object.assign(parsed,hp);bulkLog('video-hp-crop-recovered');}}
  catch(e){bulkLog('video-hp-crop-unavailable');}
 }
 parsed.flags=bulkAttributeSuggestions(raw);`);
// If two credible reads disagree, the existing selector always discards the
// targeted header result. In video only, avoid more crops once that is certain.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'async function bulkReadCPHeader(canvas){\n const w=canvas.width,h=canvas.height,samples=[];',
 'async function bulkReadCPHeader(canvas,stopAtConflict=false){\n const w=canvas.width,h=canvas.height,samples=[];let acceptedCP=\'\';');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 '    samples.push({cp:bulkParseCPLine(data.text),confidence:data.confidence||0,crop});',
 `    const reading={cp:bulkParseCPLine(data.text),confidence:data.confidence||0,crop};
    if(stopAtConflict&&reading.cp&&Number.isFinite(reading.confidence)&&reading.confidence>=45){
     if(acceptedCP&&acceptedCP!==reading.cp)return '';
     acceptedCP=reading.cp;
    }
    samples.push(reading);`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'try{targeted=await bulkReadCPHeader(canvas)}catch(e)',
 'try{targeted=await bulkReadCPHeader(canvas,video)}catch(e)');
// Signed-in single and bulk screenshots share the packaged reader and rail checks.
const screenshotRecovery=await read('account-staging/screenshot-recovery.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkSafeScreenshotAppraisal(canvas,index){',
 ()=>screenshotRecovery+'\nfunction bulkSafeScreenshotAppraisal(canvas,index){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'try{return AppraisalScanner.scan(canvas)}','try{return accountScreenshotAppraisal(canvas)}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'const readings=[...new Set([targeted,general].filter(Boolean))];\n let possible=null;try{possible=bulkPossibleCP(parsed,bars)}catch(e){bulkLog(\'validation-unavailable\',{error:e.message})}',
 `let possible=null;try{possible=bulkPossibleCP(parsed,bars)}catch(e){bulkLog('validation-unavailable',{error:e.message})}
 if(!video&&!targeted&&!general&&parsed.name&&parsed.maxHP&&bulkValidAppraisalBars(bars)){
  try{targeted=await accountReadBrightScreenshotCP(canvas,possible)}catch(e){bulkLog('screenshot-cp-crop-unavailable')}
 }
 const readings=[...new Set([targeted,general].filter(Boolean))];`);
// Use version-pinned, same-origin OCR assets for both entry points.
// Preserve the public/screenshot detector. Bundle the signed-in video layout reader.
const videoRailLayouts=await read('account-staging/video-rail-layouts.js');
assets['/appraisal-scanner.js']=replaceOnce(assets['/appraisal-scanner.js'],
 /\/\/ Video-specific rail scanner[^]*$/,()=>videoRailLayouts);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "const c=document.createElement('canvas');\n   c.width=Math.max(1,Math.min(1200,Math.round(cw*1.5)));",
 "const c=document.createElement('canvas');\n   try{c.width=Math.max(1,Math.min(1200,Math.round(cw*1.5)));");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "out.push({region:label,text:result?.data?.text||'',confidence:result?.data?.confidence});",
 "out.push({region:label,text:result?.data?.text||'',confidence:result?.data?.confidence});}finally{c.width=0;c.height=0;}");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "let url=null;\n try{\n  url=URL.createObjectURL(state.file);",
 "let url=null,canvas=null,probe=null;\n try{\n  url=URL.createObjectURL(state.file);");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "let canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});",
 "canvas=document.createElement('canvas');const ctx=canvas.getContext('2d',{willReadFrequently:true});");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "let probe=document.createElement('canvas');probe.width=32;",
 "probe=document.createElement('canvas');probe.width=32;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "bulkCleanupVideo(video,url,state);",
 "if(canvas){canvas.width=0;canvas.height=0;}if(probe){probe.width=0;probe.height=0;}bulkCleanupVideo(video,url,state);");
// Some file pickers surface a dismissal as a change with an empty FileList.
for(const choose of ['bulkChoose','bulkChooseImages']){
 const signature='function '+choose+'(input){';
 assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],signature,
  ()=>signature+'\n if('+accountBulkDraft+'&&!input?.files?.length)return;');
}
// Some document pickers report a supported recording as generic binary data.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 ' if(type)return /^(?:video',
 " if(type&&type!=='application/octet-stream')return /^(?:video");
// A rejected picker choice must not replace a populated review or the last valid source.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " const file=input?.files?.[0];\n // Switching importer modes",
 ` const file=input?.files?.[0];
 if(${accountBulkDraft}&&bulkState.rows.length&&!bulkIsVideoFile(file)){
  if(input)input.value='';
  bulkStatus('Choose an MP4, MOV, M4V or WebM screen recording. Your current review was kept.');
  return;
 }
 // Switching importer modes`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " const rejected=files.length-accepted.length;\n // Switching importer modes",
 ` const rejected=files.length-accepted.length;
 if(${accountBulkDraft}&&bulkState.rows.length&&!accepted.length){
  if(input)input.value='';
  bulkStatus('No supported screenshots selected. Your current review was kept.');
  return;
 }
 // Switching importer modes`);
// Valid picker selections also require explicit review replacement.
const bulkReplaceReview=await read('account-staging/bulk-replace-review.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkChoose(input){',
 ()=>bulkReplaceReview+'\nfunction bulkChoose(input,confirmedReplacement=null){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkChooseImages(input){','function bulkChooseImages(input,confirmedReplacement=null){');
for(const signature of ['function bulkChoose(input,confirmedReplacement=null){','function bulkChooseImages(input,confirmedReplacement=null){']){
 assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],signature,
  ()=>signature+'\n if('+accountBulkDraft+'&&!confirmedReplacement&&input?.files?.length&&!bulkState.busy)bulkDismissSourceReplacement(document.getElementById(\'bulkResults\'));');
}

assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 ` // Switching importer modes must invalidate the previously selected images.`,
 ` if(${accountBulkDraft}&&(bulkState.rows.length||confirmedReplacement)&&!bulkAllowSourceReplacement('video',input,file?[file]:[],confirmedReplacement))return;
 // Switching importer modes must invalidate the previously selected images.`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 ` // Switching importer modes must invalidate the previously selected video.`,
 ` if(${accountBulkDraft}&&(bulkState.rows.length||confirmedReplacement)&&!bulkAllowSourceReplacement('images',input,files,confirmedReplacement))return;
 // Switching importer modes must invalidate the previously selected video.`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkCancelGuide(root,reason){',
 'function bulkCancelGuide(root,reason){\n bulkDismissSourceReplacement(root);bulkDismissCloseReview(root);');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `async function bulkCommit(confirmed=null){\n let root=document.getElementById('bulkResults');if(!root||bulkState.busy)return;`,
 `async function bulkCommit(confirmed=null){\n let root=document.getElementById('bulkResults');if(!root||bulkState.busy)return;\n bulkDismissSourceReplacement(root);bulkDismissCloseReview(root);`);
// Closing a populated review explicitly avoids losing an edited screenshot or video batch.
const bulkCloseReview=await read('account-staging/bulk-close-review.js');
assets['/bulk-import.js']=assets['/bulk-import.js'].replaceAll('onclick="bulkStop()"','onclick="bulkStop(this)"');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'function bulkStop(){',
 ()=>bulkCloseReview+`
function bulkStop(trigger){
 const root=document.getElementById('bulkResults');
 bulkDismissSourceReplacement(root);
 if(${accountBulkDraft}&&bulkAskBeforeClosing(root,trigger))return;
 bulkCloseGuide();
}
function bulkCloseGuide(){`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "function nativeCancel(){\n  if(dialog.querySelector('#bulkResults')===root)",
 `function nativeCancel(event){
  if(dialog.querySelector('#bulkResults')===root)bulkDismissSourceReplacement(root);
  if(dialog.querySelector('#bulkResults')===root&&${accountBulkDraft}&&bulkAskBeforeClosing(root)){
   event.preventDefault();return;
  }
  if(dialog.querySelector('#bulkResults')===root)`);
// A retry with no results is immediate; replacing either scan review is explicit.
const bulkRescanConfirm=await read('account-staging/video-rescan-confirm.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `async function bulkAnalyse(){
 if(bulkState.busy||!bulkState.file)return;
 let state=bulkState;state.busy=true;state.cancel=false;state.rows=[];bulkLog('scan-start',{filename:state.file.name});`,
 ()=>bulkRescanConfirm+`
async function bulkAnalyse(restart=null){
 if(bulkState.busy||!bulkState.file)return;
 let state=bulkState;
 bulkDismissSourceReplacement(document.getElementById('bulkResults'));
 if(${accountBulkDraft}&&state.rows.length&&!bulkAllowRescan('video',restart))return;
 state.busy=true;state.cancel=false;state.rows=[];bulkLog('scan-start',{filename:state.file.name});`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 `async function bulkAnalyseImages(){
 if(bulkState.busy||!bulkState.imageFiles?.length)return;`,
 `async function bulkAnalyseImages(restart=null){
 if(bulkState.busy||!bulkState.imageFiles?.length)return;
 bulkDismissSourceReplacement(document.getElementById('bulkResults'));
 if(${accountBulkDraft}&&bulkState.rows.length&&!bulkAllowRescan('screenshots',restart))return;`);
// Keep already recognised rows when the trainer stops a video early.
const partialVideoReview=await read('account-staging/video-partial-review.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'async function bulkAnalyse(restart=null){',
 ()=>partialVideoReview+'\nasync function bulkAnalyse(restart=null){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " let button=document.getElementById('bulkAnalyse');if(button)button.disabled=true;",
 ` let button=document.getElementById('bulkAnalyse');if(button)button.disabled=true;
 const partial=${accountBulkDraft}?bulkPartialVideoReview(state,button):null;`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'if(state.rows.length>=100)break',
 'partial?.ready();if(state.rows.length>=100){stoppedAtCandidateLimit=i+1<count;break}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'bulkCleanupVideo(video,url,state);',
 'bulkCleanupVideo(video,url,state);partial?.finish();');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "rows.length+' candidates</h3>", "rows.length+(rows.length===1?' candidate':' candidates')+'</h3>");
// Keep the six-minute cutoff visible while scanning and in the review.
const videoScanWindow=await read('account-staging/video-scan-window.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'async function bulkAnalyse(restart=null){',
 ()=>videoScanWindow+'\nasync function bulkAnalyse(restart=null){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  if(video.duration>360)bulkStatus('Long recording: scanning the first six minutes. Split longer recordings.');",
 "  const scanWindow=bulkVideoScanWindow(video.duration);\n  let sampledFrames=0,skippedFrames=0,stoppedAtCandidateLimit=false;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "   if(t<0)continue;\n   let pixels;",
 "   if(t<0)continue;\n   sampledFrames++;\n   let pixels;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "bulkLog('scan-finished',{frames:count,candidates:state.rows.length});bulkStatus('Scan finished: '+state.rows.length+' possible Pokémon. Select and correct entries before importing.');",
 "bulkLog('scan-finished',{frames:sampledFrames,decodedFrames:sampledFrames-skippedFrames,skippedFrames,candidates:state.rows.length,stoppedAtCandidateLimit});bulkStatus(bulkVideoScanCompletion(state.rows.length,scanWindow,stoppedAtCandidateLimit,{sampledFrames,skippedFrames}));");
// Count missed decode attempts independently of motion skips and OCR calls.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "bulkLog('video-frame-error',{frame:i,seconds:t,error:String(e?.message||e)});",
 "skippedFrames++;bulkLog('video-frame-error',{frame:i,seconds:t,error:String(e?.message||e)});");
// Explain where a video scan is spending time, without changing OCR or cancellation.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "   bulkStatus('Checking video '+Math.round(t)+'s / '+Math.round(Math.min(video.duration,360))+'s · '+state.rows.length+' recognised · '+ocrAttempts+' OCR checks');",
 `   const frameProgress=Math.round(t)+'s / '+Math.round(scanWindow.seconds)+'s · '+state.rows.length+' recognised'+scanWindow.progressNote;
   bulkStatus('Checking video '+frameProgress+' · '+ocrAttempts+' OCR checks');`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 '   try{regions=await bulkOCRRegions(canvas);',
 `   bulkStatus('Reading Pokémon text at '+frameProgress);
   try{regions=await bulkOCRRegions(canvas);`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 '   try{parsed=await bulkResolveFields(canvas,raw,bars,{video:true})}',
 `   bulkStatus('Checking CP and HP at '+frameProgress);
   try{parsed=await bulkResolveFields(canvas,raw,bars,{video:true})}`);
// Only the signed-in video scanner can reuse a previously retained exact frame.
const exactVideoFrame=await read('account-staging/video-exact-frame.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'function bulkShouldReadFrame(t,lastOCR,barStable,segmentRow){',
 ()=>exactVideoFrame+'\nfunction bulkShouldReadFrame(t,lastOCR,barStable,segmentRow){');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'detailAttempts=0,segmentRow=null;',
 'detailAttempts=0,segmentRow=null,exactFrameCache=null,exactFrameReuses=0;');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "previousPixels=null;stableFrames=0;previousBars='';barStable=0;segmentRow=null;",
 "previousPixels=null;stableFrames=0;previousBars='';barStable=0;segmentRow=null;exactFrameCache=null;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "if(stableFrames<1){previousBars='';barStable=0;segmentRow=null;",
 "if(stableFrames<1){previousBars='';barStable=0;segmentRow=null;exactFrameCache=null;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'if(signature!==previousBars)segmentRow=null;',
 'if(signature!==previousBars){segmentRow=null;exactFrameCache=null;}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 'lastOCR=t;ocrAttempts++;',
 `const exactFrame=bulkReadExactVideoFrame(canvas,ctx);
   const lastRow=state.rows[state.rows.length-1];
   lastOCR=t;
   if(bulkReuseExactVideoFrame(exactFrameCache,exactFrame,lastRow,t)){exactFrameReuses++;continue}
   exactFrameCache=null;ocrAttempts++;`);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "bulkLog('frame-merged',{",
 "exactFrameCache=exactFrame?{frame:exactFrame,row:previous}:null;bulkLog('frame-merged',{");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "state.rows.push(row);bulkLog('candidate-kept'",
 "state.rows.push(row);exactFrameCache=exactFrame?{frame:exactFrame,row}:null;bulkLog('candidate-kept'");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "'scan-summary',{samples:count,ocrAttempts,skippedMotion,candidates:",
 "'scan-summary',{samples:sampledFrames,decodedFrames:sampledFrames-skippedFrames,skippedFrames,ocrAttempts,skippedMotion,exactFrameReuses,stoppedAtCandidateLimit,candidates:");
// Offline name references are already shipped in the app's Pokédex. Keep
// recognition available when the separate stats API cannot be reached.
const localOcrNames=[...new Set(JSON.parse(assets['/pokedex-data.json']).species.map(row=>row.name))];
if(localOcrNames.length<900||!localOcrNames.every(n=>typeof n==='string'&&n.length&&n.length<=100))
 throw Error('Incomplete local OCR species reference');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " for(const name of Object.keys(dexMap))add(name,name);",
 ()=> " for(const name of Object.keys(dexMap))add(name,name);\n for(const name of "+JSON.stringify(localOcrNames)+")add(name,name);");
const pinnedOCR='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const accountOcrStartup=await read('account-staging/ocr-startup.js');
const ocrOptions="{workerPath:'/account-ocr/worker.min.js',corePath:'/account-ocr',langPath:'/account-ocr',workerBlobURL:false,cacheMethod:'none'}";
replace(pinnedOCR,'/account-ocr/tesseract.min.js');
replace("Tesseract.recognize(draft.file,'eng')","Tesseract.recognize(draft.file,'eng',"+ocrOptions+")");
replace("Tesseract.recognize(c,'eng',{","Tesseract.recognize(c,'eng',{..."+ocrOptions+",");
replace(/async function recogniseAppraisal\(\)\{[^\n]*\}/,
 'async function recogniseAppraisal(){return accountRecogniseAppraisal()}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],pinnedOCR,'/account-ocr/tesseract.min.js');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],"Tesseract.createWorker('eng',1)","Tesseract.createWorker('eng',1,"+ocrOptions+")");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'let bulkWorkerPromise=null;',
  ()=> 'let bulkWorkerPromise=null;\n'+accountOcrStartup);
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],"bulkStatus('Loading OCR engine…');await bulkLoadOCR();",
  "bulkStatus('Loading OCR engine…');await bulkLoadOCR();\n  if(!state.cancel){bulkStatus('Preparing the text reader…');await bulkAccountOcrReady();}");
// Start the reader once before reviewing a screenshot batch. A startup
// failure is not evidence that any individual screenshot is unreadable.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " try{\n  await bulkLoadOCR();\n  if(state.cancel)return;\n  await bulkEnsureReferences();",
 " try{\n  bulkStatus('Loading OCR engine…');await bulkLoadOCR();\n  if(state.cancel)return;\n  bulkStatus('Preparing the text reader…');await bulkAccountOcrReady('screenshots');\n  if(state.cancel)return;\n  await bulkEnsureReferences();");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 " bulkBindGuideDialog(d,d.querySelector('#bulkResults'));",
 " addAccountReaderCheck(d);bulkBindGuideDialog(d,d.querySelector('#bulkResults'));");
for(const marker of ['async function bulkAnalyse(restart=null){','async function bulkAnalyseImages(restart=null){']){
 assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],marker,
  marker+"\n if(accountReaderCheckPending){bulkStatus('Wait for the text-reader check to finish.');return;}");
}
// Release temporary signed-in OCR canvases after their final awaited use.
// Keep original File/Blob bytes and all recognition thresholds unchanged.
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "function bulkReleaseDecodedBitmap(bitmap,index){",
 "// Drop temporary Canvas backing stores after all awaited recognition work\n// finishes. Saved original Files and reviewed frame Blobs are independent.\nfunction bulkReleaseScratchCanvas(canvas){\n if(!canvas)return;\n for(const axis of ['width','height'])try{canvas[axis]=0}catch(e){bulkLog('canvas-release-error',{axis,error:String(e?.message||e)})}\n}\nfunction bulkReleaseDecodedBitmap(bitmap,index){");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "   let bitmap=null;\n   try{",
 "   let bitmap=null,canvas=null;\n   try{");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "    const canvas=document.createElement('canvas');canvas.width=dimensions.width;canvas.height=dimensions.height;",
 "    canvas=document.createElement('canvas');canvas.width=dimensions.width;canvas.height=dimensions.height;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "    bulkReleaseDecodedBitmap(bitmap,i);\n   }",
 "    bulkReleaseDecodedBitmap(bitmap,i);bulkReleaseScratchCanvas(canvas);\n   }");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  try{\n  const c=document.createElement('canvas'),cw=Math.round(w*rw),ch=Math.round(h*rh);",
 "  let c=null;\n  try{\n  c=document.createElement('canvas');const cw=Math.round(w*rw),ch=Math.round(h*rh);");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "}catch(e){bulkLog('cp-header-crop-error',{crop,error:String(e?.message||e)})}",
 "}catch(e){bulkLog('cp-header-crop-error',{crop,error:String(e?.message||e)})}finally{bulkReleaseScratchCanvas(c)}");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  try{\n   const [x,y,rw,rh]=rect,c=document.createElement('canvas');",
 "  let c=null;\n  try{\n   const [x,y,rw,rh]=rect;c=document.createElement('canvas');");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "}catch(e){bulkLog('cp-fallback-crop-error',{crop:i,error:String(e?.message||e)})}",
 "}catch(e){bulkLog('cp-fallback-crop-error',{crop:i,error:String(e?.message||e)})}finally{bulkReleaseScratchCanvas(c)}");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  try{\n  const [x,y,rw,rh]=rect,c=document.createElement('canvas');",
 "  let c=null;\n  try{\n  const [x,y,rw,rh]=rect;c=document.createElement('canvas');");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "}catch(e){bulkLog('cp-tight-crop-error',{crop:i,error:String(e?.message||e)})}",
 "}catch(e){bulkLog('cp-tight-crop-error',{crop:i,error:String(e?.message||e)})}finally{bulkReleaseScratchCanvas(c)}");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "  try{\n   const c=document.createElement('canvas'),pad=12;",
 "  let c=null;\n  try{\n   c=document.createElement('canvas');const pad=12;");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "}catch(e){bulkLog('cp-video-dim-crop-error',{crop,error:String(e?.message||e)})}",
 "}catch(e){bulkLog('cp-video-dim-crop-error',{crop,error:String(e?.message||e)})}finally{bulkReleaseScratchCanvas(c)}");
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],
 "       const crop=document.createElement('canvas');crop.width=w*2;crop.height=Math.round(h*.25*2);\n       crop.getContext('2d').drawImage(canvas,0,Math.round(h*.40),w,Math.round(h*.25),0,0,crop.width,crop.height);\n       const extra=await bulkRecognize(crop);\n       if(state.cancel)return;\n       raw+='\\n'+String(extra.data.text||'');",
 "       const crop=document.createElement('canvas');\n       try{\n        crop.width=w*2;crop.height=Math.round(h*.25*2);\n        crop.getContext('2d').drawImage(canvas,0,Math.round(h*.40),w,Math.round(h*.25),0,0,crop.width,crop.height);\n        const extra=await bulkRecognize(crop);\n        if(state.cancel)return;\n        raw+='\\n'+String(extra.data.text||'');\n       }finally{bulkReleaseScratchCanvas(crop)}");
if(/cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com/.test(shell+assets['/bulk-import.js']))
 throw Error('Unpinned account OCR asset origin remains');
if(/pokecommand-diagnostics\.|BULK_DIAG_ENDPOINT|bulkTurnstileToken|challenges\.cloudflare\.com\/turnstile/i.test(assets['/bulk-import.js']))
 throw Error('Automatic scan reporting or its verification script is present in the private build.');
if(!shell.includes('// The authenticated shell can finish opening after the initial render.')){
 replace('\nrender();if(!Object.keys(dexMap).length)',`
 // Wait for genuine staging account readiness before presenting the same pop-up.
 if(document.getElementById('stage-gate')){
  new MutationObserver(()=>{
   if(document.documentElement.hasAttribute('data-stage-open'))showWeekendHighlight();
   else if(document.getElementById('weekendEventPopup')?.open)document.getElementById('weekendEventPopup').close();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['data-stage-open']});
 }
 render();if(!Object.keys(dexMap).length)`);
}
if(/serviceWorker|CLOUDFLARE_BACKUP|collection-backup\.tristram/.test(shell))throw Error('Live update or backup path present in staging shell.');
const compareScript=(await Promise.all(['collection-backup.js','account-staging/photo-format.js','account-staging/compare-core.js','account-staging/compare-ui.js'].map(read))).join('\n');
if(/<\/script/i.test(compareScript))throw Error('Comparison script must not close its containing element.');
const compareHash=createHash('sha256').update(compareScript).digest('base64');
const comparePage=(await read('account-staging/compare.html')).replace('__COMPARISON_SCRIPT__',()=>compareScript);
const appUpdateScript=await read('account-staging/account-app-update.js');
const buildInputs=await Promise.all(['account-staging/account-beta-entry.mjs','account-staging/account-panel.mjs',
 'account-staging/account-app-update.mjs','account-staging/confirmed-delete.mjs','account-staging/install-routes.mjs','account-staging/pinned-ocr.mjs',
 'account-staging/ocr-package-source.mjs'].map(read));
const embeddedOcr={};
const embeddedNames=['tesseract.min.js','worker.min.js'];
const portableNames=process.env.PC_ACCOUNT_EMBED_OCR_DIR?['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz']:[];
for(const name of [...embeddedNames,...portableNames]){
 const bytes=await readFile(portableNames.includes(name)?process.env.PC_ACCOUNT_EMBED_OCR_DIR+'/'+name:new URL('account-staging/vendor/ocr/'+name,root));
 const [length,digest]=OCR_PINS[name];
 if(bytes.length!==length||createHash('sha256').update(bytes).digest('hex')!==digest)
  throw Error('Bundled OCR asset does not match its reviewed pin: '+name);
 embeddedOcr[name]=bytes.toString('base64');
}
const appBuild=createHash('sha256').update(JSON.stringify([shell,assets,appUpdateScript,embeddedOcr,...buildInputs])).digest('hex').slice(0,32);
const installIcon=await readFile(new URL('icon-192.png',root));
await writeFile(new URL('./bundle.mjs',import.meta.url),'export const ACCOUNT_OCR_BUNDLE='+JSON.stringify(embeddedOcr)+';\nexport const ACCOUNT_APP_BUILD_ID='+JSON.stringify(appBuild)+';\nexport const ACCOUNT_APP_UPDATE_SCRIPT='+JSON.stringify(appUpdateScript)+';\nexport const ACCOUNT_INSTALL_ICON_B64='+JSON.stringify(installIcon.toString('base64'))+';\nexport const SHELL='+JSON.stringify(shell)+';\nexport const ASSETS='+JSON.stringify(assets)+';\nexport const REHEARSAL_SPEC='+JSON.stringify(fixedSpec())+';\nexport const IMPORT_LAB_SPEC='+JSON.stringify(importLabSpec())+';\nexport const COMPARE_PAGE='+JSON.stringify(comparePage)+';\nexport const COMPARE_HASH='+JSON.stringify(compareHash)+';\n');
