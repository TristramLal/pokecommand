// Local or isolated Workers Builds step only. Does not upload, change routes, or deploy.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const current=fileURLToPath(new URL('../',import.meta.url));
const output=fileURLToPath(new URL('./incumbent-runtime/',import.meta.url));
const incumbent='c0e203593420b0689f97c0300aae0c945503df92',tree='5eca6e232c2bdc2be7b50a2a6d00c0e596e81a79';
const run=(bin,args,opts={})=>execFileSync(bin,args,{cwd:current,maxBuffer:32*1024*1024,...opts});
try{run('git',['cat-file','-e',incumbent+'^{commit}']);}
catch{run('git',['fetch','--no-tags','--depth=1','origin',incumbent],{stdio:'inherit'});}
if(run('git',['rev-parse',incumbent+'^{tree}'],{encoding:'utf8'}).trim()!==tree)throw Error('Incumbent code did not match release baseline');
const contract=['account-staging/worker.mjs','account-staging/friends/transport.mjs','account-staging/friends/core.mjs',
 'account-staging/photo-format.js','account-staging/importer/store.mjs','account-staging/rehearsal/route.mjs'];
for(const f of contract){
 const old=run('git',['show',incumbent+':'+f]);
 if(!old.equals(readFileSync(new URL('../'+f,import.meta.url))))throw Error('Account storage contract differs: '+f);
}
rmSync(output,{recursive:true,force:true});mkdirSync(output,{recursive:true});
const selected=['account-staging','index.html','raid-schedule.js','collection-backup.js','raid-parties.js','raid-movesets.js',
 'pokemon-art-index.js','pokemon-artwork.js','appraisal-scanner.js','bulk-import.js','icon.svg','pokedex.js','pokedex.css','pokedex-data.json','weekend-clone.svg'];
const archive=run('git',['archive','--format=tar',incumbent,'--',...selected]);
run('tar',['-xf','-','-C',output],{input:archive});
// Update presentation only in the preserved invitee runtime; no selector, auth or storage changes.
const inviteePatch=fileURLToPath(new URL('./releases/invitee-posters.patch',import.meta.url));
const overlay=new Map([
 ['index.html','6d10720eee467b6e22ad5b88a31953ea3fc6043747af6c4c95488ac4d67b1c97'],
 ['infographics.js','558e45e89955f5e804b57db5e52dd08469b758a91f9cd4f0e78adcaa15caf172'],
 ['account-staging/client.js','a5557068c66eab3fa1cf85cb667b75b5af6e7b3b177482ef003209a6c47e7ced'],
 ['account-staging/build.mjs','d66d50c6c6a47550dfd97528defaa33e21295ca01d5eebe3212760b693a81307']
]);
const paths=run('git',['apply','--numstat','--',inviteePatch],{encoding:'utf8'}).trim().split('\n').map(row=>row.split('\t').at(-1));
if(paths.length!==overlay.size||new Set(paths).size!==overlay.size||paths.some(path=>!overlay.has(path)))throw Error('Unexpected invitee release paths');
const patchEnv={...process.env,GIT_CEILING_DIRECTORIES:current.replace(/\/$/,'')};
run('git',['apply','--check','--',inviteePatch],{cwd:output,env:patchEnv});
run('git',['apply','--',inviteePatch],{cwd:output,env:patchEnv});
for(const [path,hash] of overlay){
 const actual=createHash('sha256').update(readFileSync(new URL('./incumbent-runtime/'+path,import.meta.url))).digest('hex');
 if(actual!==hash)throw Error('Untested invitee release asset: '+path);
}
for(const path of [...contract,'account-staging/account-beta-entry.mjs','account-staging/entry.mjs']){
 const original=run('git',['show',incumbent+':'+path]);
 if(!original.equals(readFileSync(new URL('./incumbent-runtime/'+path,import.meta.url))))throw Error('Invitee route or storage changed: '+path);
}
console.log('Verified invitee presentation release bytes:',overlay.get('infographics.js'));
run(process.execPath,['account-staging/build.mjs'],{cwd:output,stdio:'inherit'});
run(process.execPath,['account-staging/build.mjs'],{stdio:'inherit'});
writeFileSync(new URL('./incumbent-runtime/.gitignore',import.meta.url),'*\n');
console.log('Canary build verified both app variants with the incumbent collection contract.');
