// Build-time preparation only. No access, runtime routes, or account data.
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {pinnedPackageReader} from './ocr-package-source.mjs';
import {OCR_PINS} from './pinned-ocr.mjs';

const workspace=fileURLToPath(new URL('../',import.meta.url));
const destination=resolve(workspace,'account-staging','.embedded-ocr-build');
const read=pinnedPackageReader();
await mkdir(destination,{recursive:true,mode:0o700});
for(const name of ['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz']){
 const bytes=await read(name,OCR_PINS[name][0]);
 if(!bytes)throw Error('Verified build-time OCR asset unavailable: '+name);
 await writeFile(join(destination,name),bytes,{mode:0o600});
}
const output=spawnSync(process.execPath,['account-staging/build-account-canary.mjs'],{
 cwd:workspace,stdio:'inherit',env:{...process.env,PC_ACCOUNT_EMBED_OCR_DIR:destination}
});
if(output.status!==0)throw Error('Private scanner build failed');
