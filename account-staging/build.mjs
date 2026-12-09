import {readFile, writeFile} from 'node:fs/promises';
const root = new URL('../',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const files = ['raid-schedule.js','collection-backup.js','raid-parties.js','raid-movesets.js','pokemon-art-index.js','pokemon-artwork.js','appraisal-scanner.js','bulk-import.js','icon.svg'];
const assets=Object.fromEntries(await Promise.all(files.map(async name=>['/'+name,await read(name)])));
for(const name of ['sample-import.js','sample-ui.js','client.js'])
  assets['/stage-'+name]=await read('account-staging/'+name);
function replaceOnce(source,pattern,sub){
  const next=source.replace(pattern,sub);
  if(next===source)throw Error('Staging build cannot locate source anchor: '+pattern);
  return next;
}
let shell=await read('index.html');
const replace=(pattern,sub)=>{shell=replaceOnce(shell,pattern,sub)};
replace(/<link rel="manifest"[^>]*>/,'');
replace(/<link rel="apple-touch-icon"[^>]*>/,'');
replace(/<script>\s*window\.safeAppUpdate[\s\S]*?<\/script>/,'');
replace(/<script src="\.\/cloud-backup-core[^>]*><\/script><script src="\.\/cloud-backup-ui[^>]*><\/script>/,'');
replace(/(<script src="\.\/pokemon-artwork[^>]*><\/script>)/,'$1<script id="stage-boot" type="application/json">__STAGING_BOOT__</script><script src="/stage-client.js"></script>');
replace(/<body>/,'<body><section id="stage-gate"><p id="stage-gate-text" role="status">Checking this staging sign-in…</p><button type="button" id="stage-retry">Try again</button> <a href="/">Reopen staging</a></section><aside id="stage-panel"><strong>Private staging · synthetic data only</strong><p>Use test Pokémon only. This copy is separate from the live app. Save a test snapshot before leaving.</p><button type="button" id="stage-save">Save test snapshot</button> <button type="button" id="stage-sample-preview">Preview sample backup</button> <button type="button" id="stage-batch-preview">Preview 42-photo sample</button> <a id="stage-signout" href="/cdn-cgi/access/logout">Sign out</a><p id="stage-status" role="status"></p></aside>');
replace('</body>','<dialog id="stage-sample-dialog"><h2>Generated sample backup</h2><p>Only the built-in test file is used. This does not open a live backup.</p><p id="stage-sample-detail" role="status"></p><ul id="stage-sample-issues"></ul><button type="button" id="stage-sample-apply" hidden>Add sample items</button> <button type="button" id="stage-sample-close">Close</button></dialog><script src="/stage-sample-import.js"></script><script src="/stage-sample-ui.js"></script></body>');
replace('</style>','\nhtml:not([data-stage-open]) body>*:not(#stage-gate):not(script){display:none!important} html[data-stage-open] #stage-gate{display:none} #stage-panel,#stage-gate{margin:0 auto;padding:12px;max-width:900px;color:#eefcff;background:#172f48} #stage-panel a,#stage-gate a{color:#a6ecff} #stage-status{min-height:20px;margin:4px 0}\n</style>');
replace(/<button[^>]*onclick="safeAppUpdate\(this\)"[^>]*>[\s\S]*?<\/button>/g,'');
replace(/if\('serviceWorker'in navigator\)navigator\.serviceWorker\.register.*?;\n/,'\n');
replace(/const KEY='pokecommand:data:v1';const defaults=\(\)=>\(.*?\);let/, "const KEY='pokecommand:data:v1';const defaults=()=>({version:1,trainer:'Trainer',hunts:[],pokemon:[],community:[]});let");
replace(/const PHOTO_DB=.*?async function showPokemonPhotos\(\)\{/, `const photoUrls=new Map();
async function savePokemonPhoto(id,file){
 stageAssertActive();
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Unsupported staging photo.');
 stagePhotos.set(id,file);stageDirty();
}
async function showPokemonPhotos(){`);
replace(/ let db;\s*try\{\s*db=await photoDatabase\(\);\s*const images=new Map\(\);[\s\S]*?const photo=images.get\(id\),art=node.dataset.pokeArt;/, ` try{
  for(const node of nodes){
   if(!node.isConnected)continue;
   const id=node.dataset.pokePhoto;
   const photo=await stageLoadPhoto(id).catch(()=>undefined),art=node.dataset.pokeArt;
   if(!node.isConnected||!stageValid||stageClosed)continue;`);
replace(/\}catch\(e\)\{console.warn\('Pokémon photos unavailable',e\)\}finally\{if\(db\)db.close\(\)\}/,"}catch(e){console.warn('Pokémon photos unavailable',e)}");
replace(/async function readBackupPhotos\(ids\)\{[\s\S]*?\n\}\nfunction encodeBackupPhoto/, 'async function readBackupPhotos(ids){return Promise.all(ids.map(stageLoadPhoto));}\nfunction encodeBackupPhoto');
replace(/const privateCloudEndpoint=.*?;/,"const privateCloudEndpoint='';");
replace(/const pokemonCloud=createPokémonCloudControls\([\s\S]*?\);\npokemonCloud\?\.start\(\);/,'const pokemonCloud=null;');
replace(/async function restore\(file\)\{[^\n]+?(?=async function requestPortrait)/,"async function restore(){alert('Real backup import is disabled in staging.');}");
replace(/function preparePokemonRecovery\([^\n]+\{[\s\S]*?(?=\nasync function)/,'function preparePokemonRecovery(){}\n');
replace('Version 0.13.56','Staging · 0.13.56');
replace(/<meta name="pokecommand-build" content="[^"]+"/,'<meta name="pokecommand-build" content="staging-0.13.56"');
replace(/Saved on this device only\. No Pokémon GO sign-in needed\./,'Use Save test snapshot to keep this staging profile.');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],/const BULK_DIAG_ENDPOINT[\s\S]*?(?=\nfunction bulkStatus)/,'async function bulkAutoReport(){}');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],/Anonymised recognition diagnostics are automatically submitted to private storage after scanning \(verification may be required\)\./,'Automatic reports are disabled in staging.');
assets['/bulk-import.js']=replaceOnce(assets['/bulk-import.js'],'Diagnostic reporting will start after analysis.','Automatic reports are disabled in staging.');
if(/serviceWorker|CLOUDFLARE_BACKUP|collection-backup\.tristram/.test(shell))throw Error('Live update or backup path present in staging shell.');
await writeFile(new URL('./bundle.mjs',import.meta.url),'export const SHELL='+JSON.stringify(shell)+';\nexport const ASSETS='+JSON.stringify(assets)+';\n');
