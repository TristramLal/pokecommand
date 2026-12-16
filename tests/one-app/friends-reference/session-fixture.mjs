// Local SQLite reference only: no production bindings, network, OAuth credentials,
// or access to collections. The provider grant must come from a trusted server adapter.
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes} from 'node:crypto';
const fixedCallback='http://127.0.0.1:8695/pokecommand/account-return';
const fixedAudience='http://127.0.0.1:8697/';
const ttl=120000, sessionTtl=600000;
const opaque=()=>randomBytes(32).toString('base64url');
const hash=value=>createHash('sha256').update(value).digest('base64url');
const handle=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
export function isolatedSessionFixture({now=Date.now,db=new DatabaseSync(':memory:')}={}){
 db.exec('CREATE TABLE IF NOT EXISTS clients(slot TEXT PRIMARY KEY, generation INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS attempts(slot TEXT PRIMARY KEY, generation INTEGER, state_hash TEXT UNIQUE, expiry INTEGER); CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, slot TEXT NOT NULL UNIQUE, generation INTEGER, subject TEXT, expiry INTEGER);');
 const st=sql=>db.prepare(sql);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn(); db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const current=slot=>st('SELECT generation FROM clients WHERE slot=?').get(slot)?.generation;
 function clear(slot) {
  st('UPDATE clients SET generation=generation+1 WHERE slot=?').run(slot);
  st('DELETE FROM attempts WHERE slot=?').run(slot);st('DELETE FROM sessions WHERE slot=?').run(slot);
 }
 return {
  newClient(){const cap=opaque();st('INSERT INTO clients VALUES (?,0)').run(hash(cap));return cap;},
  start(client){
   if(!handle(client))return null;
   return atomic(()=>{const slot=hash(client);if(current(slot)===undefined)return null;clear(slot);
    const state=opaque();st('INSERT INTO attempts VALUES (?,?,?,?)').run(slot,current(slot),hash(state),now()+ttl);return {state,redirectUri:fixedCallback};
   });
  },
  async redeem({client,state,callback},verifiedExchange){
   if(!handle(client)||!handle(state)||callback!==fixedCallback)return null;
   const slot=hash(client);
   const ticket=atomic(()=>{
    const a=st('SELECT * FROM attempts WHERE slot=? AND state_hash=? AND expiry>?').get(slot,hash(state),now());
    if(!a||current(slot)!==a.generation)return null;
    st('DELETE FROM attempts WHERE slot=?').run(slot);
    return a;
   });
   if(!ticket)return null;
   let grant;try{grant=await verifiedExchange();}catch{return null;}
   if(grant?.resource!==fixedAudience||grant.scope!=='friends:read'||grant.invited!==true||typeof grant.subject!=='string'||!grant.subject)return null;
   return atomic(()=>{
    if(current(slot)!==ticket.generation||now()>=ticket.expiry)return null;
    const token=opaque();st('INSERT INTO sessions VALUES (?,?,?,?,?)').run(hash(token),slot,ticket.generation,grant.subject,now()+sessionTtl);
    return {token,scope:'friends:read'}; // not the provider's token; callers must not persist in browser storage
   });
  },
  signOut(client){if(handle(client))atomic(()=>clear(hash(client)));},
  read({token,client,resource,path,method}){
   if(!handle(token)||!handle(client)||resource!==fixedAudience||path!=='/v1/friends'||method!=='GET')return null;
   const slot=hash(client), s=st('SELECT * FROM sessions WHERE token_hash=? AND slot=? AND expiry>?').get(hash(token),slot,now());
   return s&&current(slot)===s.generation?{subject:s.subject,scope:'friends:read'}:null;
  },
 };
}
