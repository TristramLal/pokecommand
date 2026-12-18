// Deployment-time only. Produce the exact immutable assets for this Worker version.
import {mkdirSync,rmSync,writeFileSync,readFileSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {OCR_PINS,matchesPinnedOcr} from './pinned-ocr.mjs';
import {staticOcrFiles,staticOcrPrefix} from './static-ocr-source.mjs';
import {pinnedPackageReader,packageUrls} from './ocr-package-source.mjs';

const root=new URL('./ocr-static/',import.meta.url),tmp=new URL('./ocr-static.pending/',import.meta.url);
const leaf=new URL('.'+staticOcrPrefix,tmp);
const fixture=process.env.PC_OCR_ASSET_BUILD_FIXTURE;
const reader=pinnedPackageReader(async url=>new Response(execFileSync('curl',[
 '--fail','--silent','--show-error','--max-time','18',url
],{maxBuffer:4_100_000})));
rmSync(tmp,{recursive:true,force:true});
mkdirSync(leaf,{recursive:true});
for(const name of staticOcrFiles){
 if(!packageUrls(name).length)throw Error('Unknown OCR release asset.');
 const bytes=fixture?readFileSync(new URL(name,'file://'+fixture.replace(/\/$/,'')+'/')):
  await reader(name,OCR_PINS[name][0]);
 if(!await matchesPinnedOcr(name,bytes))throw Error('Could not verify the OCR release asset '+name);
 writeFileSync(new URL(name,leaf),Buffer.from(bytes));
}
rmSync(root,{recursive:true,force:true});
renameSync(fileURLToPath(tmp),fileURLToPath(root));
console.log('Verified 3 exact static OCR release artifacts.');
