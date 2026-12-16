// Three loopback origins. All identities, sessions and friend rows are fictional.
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {localGateway,returnPath} from './local-gateway.mjs';
const origin='http://127.0.0.1:8695',idp='http://127.0.0.1:8696',api='http://127.0.0.1:8697';
const root=resolve(process.argv[2]??'.');
const pending=new Map(),codes=new Map();
const opaque=/^[A-Za-z0-9_-]{43}$/;
const proof=(value)=>createHash('sha256').update(value).digest('base64url');
const gateway=localGateway({exchange:async({code,verifier,redirectUri,resource})=>{
 const ticket=codes.get(code);
 if(!ticket||ticket.expires<Date.now()||proof(verifier)!==ticket.challenge||redirectUri!==returnPath||resource!==api+'/')return null;
 codes.delete(code);
 return {resource,scope:'friends:read',invited:true,subject:ticket.subject};
},readSampleFriends:async who=>[{displayName:who==='fixture-a'?'Pidgey Friend':'Bulbasaur Friend',email:'not-shared@example.invalid'}]});
function send(res,status,body,type='text/plain; charset=utf-8'){
 res.writeHead(status,{'content-type':type,'cache-control':'no-store','referrer-policy':'no-referrer'}).end(body);
}
async function receive(req,limit=2048){
 let bytes=0,all=[];for await(const b of req){bytes+=b.length;if(bytes>limit)throw Error('Fixture request exceeds limit');all.push(b);}return Buffer.concat(all);
}
const html=await readFile(resolve(root,'index.html'),'utf8');
const markup='<section aria-label="Test account"><button id="round-begin" type="button">Sign in to test Friends</button><button id="round-out" type="button" hidden>Sign out of test Friends</button><button id="round-friends" type="button" hidden>List test Friends</button><p id="round-status" role="status">Not connected</p><ul id="round-list"></ul></section>';
const fixture=html.replace('<main id="view"></main>',markup+'<main id="view"></main>').replace('</body>','<script type="module" src="/browser-ui.mjs"></script></body>');
const files=new Set(['manifest.webmanifest','sw.js','icon.svg','icon-192.png','icon-512.png','raid-schedule.js','collection-backup.js','raid-parties.js','raid-movesets.js','pokemon-art-index.js','pokemon-artwork.js','appraisal-scanner.js','bulk-import.js','pokedex.js','pokedex.css','pokedex-data.json','weekend-clone.svg','cloud-backup-core.js','cloud-backup-ui.js']);
const types={'.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json','.css':'text/css'};
createServer(async(req,res)=>{
 const u=new URL(req.url,origin);
 try{
  if(u.pathname==='/fixture/start'&&req.method==='POST'&&req.headers.origin===origin){
   const {challenge}=JSON.parse(await receive(req));if(!opaque.test(challenge))return send(res,400,'Invalid test challenge');
   const info=gateway.newAttempt();pending.set(info.state,{challenge,expires:Date.now()+120000});return send(res,200,JSON.stringify(info),'application/json');
  }
  if(req.method!=='GET')return send(res,405,'No collection writes.');
  if(['/','/pokecommand/','/pokecommand/account-return'].includes(u.pathname))return send(res,200,fixture,'text/html; charset=utf-8');
  const file=u.pathname.replace(/^\/(pokecommand\/)?/,'');
  if(['browser-ui.mjs','browser-connection.mjs'].includes(file))return send(res,200,await readFile(new URL(file,import.meta.url)),'text/javascript');
  if(!files.has(file))return send(res,404,'Not found');
  return send(res,200,await readFile(resolve(root,file)),types[extname(file)]);
 }catch{return send(res,400,'Invalid fixture request');}
}).listen(8695,'127.0.0.1');
createServer((req,res)=>{
 const u=new URL(req.url,idp),state=u.searchParams.get('state');
 if(req.method!=='GET'||!opaque.test(state??'')||!pending.has(state))return send(res,400,'Test state not found');
 if(u.pathname==='/authorize')return send(res,200,'<!doctype html><h1>Fictional sign-in</h1><a href="/continue?state='+state+'&subject=a">Fictional Trainer A</a><p><a href="/continue?state='+state+'&subject=b">Fictional Trainer B</a></p>','text/html');
 const subject=u.searchParams.get('subject');
 if(u.pathname!=='/continue'||!['a','b'].includes(subject))return send(res,400,'Not a test trainer');
 const ticket=pending.get(state);pending.delete(state);
 if(ticket.expires<Date.now())return send(res,400,'Test state expired');
 const code=randomBytes(32).toString('base64url');codes.set(code,{...ticket,subject:'fixture-'+subject});
 const url=new URL(returnPath);url.search=new URLSearchParams({state,code,iss:idp});
 return res.writeHead(303,{location:url.href,'cache-control':'no-store','referrer-policy':'no-referrer'}).end();
}).listen(8696,'127.0.0.1');
createServer(async(req,res)=>{
 try {
  const r=await gateway.fetch(new Request(api+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:await receive(req)}:{})}));
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{return send(res,400,'Invalid test request');}
}).listen(8697,'127.0.0.1');
