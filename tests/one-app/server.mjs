/* Two loopback fixture origins; does not connect to real Access or read user collections. */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const app=new URL('http://127.0.0.1:8692'),login=new URL('http://127.0.0.1:8693');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const files=new Set(['index.html','fixture.mjs','state.mjs','return-gate.mjs','raid-schedule.js','collection-backup.js','raid-parties.js','raid-movesets.js','pokemon-art-index.js','pokemon-artwork.js','appraisal-scanner.js','bulk-import.js','icon.svg','pokedex.js','pokedex.css','pokedex-data.json','weekend-clone.svg','cloud-backup-core.js','cloud-backup-ui.js','sw.js','manifest.webmanifest','icon-192.png','icon-512.png']);
function send(res,status,body,type='text/plain'){
 res.writeHead(status,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}).end(body);
}
const lead=await readFile('index.html','utf8');
const shell=lead.replace('<main id="view"></main>','<section aria-label="Fixture account" id="fixture-account"><button type="button" id="fixture-connect">Sign in (test)</button><button type="button" id="fixture-disconnect" hidden>Sign out (test)</button><button type="button" id="fixture-friends" hidden>Friends (test)</button><p id="fixture-status" role="status"></p><section id="fixture-friends-content" hidden><h2>Friends test</h2><p>No real accounts connected.</p></section></section><main id="view"></main>').replace('</body>','<script type="module" src="/fixture.mjs"></script></body>');
createServer(async (req,res)=>{
 const url=new URL(req.url,app);
 if(req.method!=='GET')return send(res,405,'No writes or uploads in this fixture.');
 const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
 if(!files.has(name))return send(res,404,'Not found');
 try{
  if(name==='index.html')return send(res,200,shell,'text/html; charset=utf-8');
  const raw=await readFile(resolve(name.endsWith('.mjs')?'tests/one-app/'+name:name));
  send(res,200,raw,mime[extname(name)]??'application/octet-stream');
 }catch{return send(res,404,'Not found');}
}).listen(Number(app.port),'127.0.0.1');
createServer((req,res)=>{
 const u=new URL(req.url,login),nonce=u.searchParams.get('fixture_state')??'';
 if(req.method!=='GET'||!/^[a-f0-9]{32}$/.test(nonce))return send(res,400,'Fixture sign-in needs a same-tab state.');
 if(u.pathname==='/finish'||u.pathname==='/cancel'){
  const back=new URL(app);back.hash=new URLSearchParams({fixture_state:nonce,fixture_result:u.pathname==='/finish'?'invited':'cancelled'}).toString();
  return res.writeHead(303,{location:back.href,'cache-control':'no-store','referrer-policy':'no-referrer'}).end();
 }
 if(u.pathname!=='/sign-in')return send(res,404,'Not found');
 return send(res,200,'<!doctype html><meta name="viewport" content="width=device-width"><h1>Fixture sign-in (no real login)</h1><a href="/finish?fixture_state='+nonce+'">Continue as invited test trainer</a><p><a href="/cancel?fixture_state='+nonce+'">Cancel</a></p>','text/html; charset=utf-8');
}).listen(Number(login.port),'127.0.0.1');
