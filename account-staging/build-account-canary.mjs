// Local or isolated Workers Builds step only. Does not upload, change routes, or deploy.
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
for(const f of ['account-staging/worker.mjs','account-staging/friends/transport.mjs','account-staging/friends/core.mjs',
 'account-staging/photo-format.js','account-staging/importer/store.mjs','account-staging/rehearsal/route.mjs']){
 const old=run('git',['show',incumbent+':'+f]);
 if(!old.equals(readFileSync(new URL('../'+f,import.meta.url))))throw Error('Account storage contract differs: '+f);
}
rmSync(output,{recursive:true,force:true});mkdirSync(output,{recursive:true});
const selected=['account-staging','index.html','raid-schedule.js','collection-backup.js','raid-parties.js','raid-movesets.js',
 'pokemon-art-index.js','pokemon-artwork.js','appraisal-scanner.js','bulk-import.js','icon.svg','pokedex.js','pokedex.css','pokedex-data.json','weekend-clone.svg'];
const archive=run('git',['archive','--format=tar',incumbent,'--',...selected]);
run('tar',['-xf','-','-C',output],{input:archive});
run(process.execPath,['account-staging/build.mjs'],{cwd:output,stdio:'inherit'});
run(process.execPath,['account-staging/build.mjs'],{stdio:'inherit'});
writeFileSync(new URL('./incumbent-runtime/.gitignore',import.meta.url),'*\n');
console.log('Canary build verified both app variants with the incumbent collection contract.');
