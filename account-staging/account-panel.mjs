// Presentation only. The same existing controls retain their IDs, handlers and destinations.
const style=`
#stage-sync-status:not([hidden]){margin:2px auto 4px;padding:3px 12px;max-width:56rem;text-align:right;font-size:.75rem;color:#c4d7eb;overflow-wrap:anywhere}
#stage-panel.pc-account-panel{margin:8px auto 12px;width:min(calc(100% - 20px),56rem);padding:14px 16px;background:#152943;border:1px solid #45607c;border-radius:16px;box-sizing:border-box}
#stage-panel.pc-account-panel h2{font-size:1.1rem;margin:0 0 4px;color:#f4f8ff}
#stage-panel.pc-account-panel p{margin:6px 0 0}
#stage-panel.pc-account-panel .pc-account-help{color:#c4d7eb;font-size:.9rem;line-height:1.35}
#stage-panel.pc-account-panel .pc-account-primary{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:12px}
#stage-panel.pc-account-panel button{width:100%;min-height:44px;margin:0;white-space:normal;overflow-wrap:anywhere}
#stage-panel.pc-account-panel .pc-account-primary:has(>button:only-child){grid-template-columns:1fr}
#stage-panel.pc-account-panel #stage-status:empty{display:none}
#stage-panel.pc-account-panel .pc-account-check{margin-top:8px;text-align:left}
#stage-panel.pc-account-panel details{margin-top:8px;border-top:1px solid #45607c}
#stage-panel.pc-account-panel summary{min-height:44px;line-height:1.35;padding:12px 0;box-sizing:border-box;cursor:pointer}
#stage-panel.pc-account-panel .pc-account-more{display:grid;gap:8px;margin:0 0 6px}
#stage-panel.pc-account-panel .pc-account-more a:not([hidden]){display:inline-flex;align-items:center;min-height:44px}
#stage-panel.pc-account-panel #stage-status:not(:empty),#stage-panel.pc-account-panel #stage-draft-review:not([hidden]){background:#0d2035;padding:8px;border-radius:8px;overflow-wrap:anywhere}
`;
export function tidyOwnerAccountPanel(html){
 const shell=/<aside id="stage-panel" hidden>[^]*?<\/aside>/;
 const match=shell.exec(html);
 if(!match)return html;
 const prior=match[0];
 function button(id){
  return prior.match(new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>[^]*?<\\/button>'))?.[0]??'';
 }
 function link(id){
  return prior.match(new RegExp('<a\\b[^>]*\\bid="'+id+'"[^>]*>[^]*?<\\/a>'))?.[0]??'';
 }
 const save=button('stage-save'), friends=button('friendsInlineOpen');
 const check=button('stage-check-saved').replace('>Check for saved changes<','>Check for updates from other devices<');
 const backup=button('stage-export'),download=link('stage-export-link'),signOut=link('stage-signout');
 const review=prior.match(/<p id="stage-draft-review"[^>]*>[^]*?<\/p>/)?.[0]??'';
 const status=prior.match(/<p id="stage-status"[^>]*>[^]*?<\/p>/)?.[0]??'';
 const maintenance=['stage-sample-preview','stage-batch-preview','stage-mixed-preview','stage-destination-preview'].map(button);
 if(![save,check,backup,download,signOut,review,status,...maintenance].every(Boolean))return html;
 const local=prior.match(/<a href="https:\/\/tristramlal\.github\.io\/pokecommand\/"[^>]*>[^]*?<\/a>/)?.[0]??'';
 const panel='<aside id="stage-panel" class="pc-account-panel" aria-labelledby="pc-account-title" hidden>'+
  '<h2 id="pc-account-title">Account</h2><p class="pc-account-help">Changes save automatically. Use Save to account if you need to save immediately.</p>'+
  '<div class="pc-account-primary">'+save+friends+'</div>'+
  '<div class="pc-account-check">'+check.replace('type="button"','type="button" class="secondary"')+'</div>'+
  status+review+
  '<details><summary>More account options</summary><div class="pc-account-more">'+
  backup.replace('type="button"','type="button" class="secondary"')+download+signOut+local+
  '</div></details><div hidden aria-hidden="true">'+maintenance.join('')+'</div></aside>';
 return html.replace(shell,()=>panel).replace('</style>',style+'</style>')
  .replace('<button type="button" class="secondary" onclick="stageOpenCollectionSync()">Account sync</button>','');
}
