import {ImportStore} from './importer/store.mjs';
import {readLimit,isEmpty} from './rehearsal/route.mjs';
import StagePhotoFormat from './photo-format.js';
// Private synthetic-only full-app staging, separate from the account pilot and live backup.
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const MAX_BYTES = 1024 * 1024;
const HEADERS = {
  'cache-control': 'private, no-store',
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
};
const json = (body, status = 200) => Response.json(body, {status, headers: HEADERS});
const problem = (message, status) => json({error: message}, status);
const hex = bytes => Array.from(new Uint8Array(bytes), v => v.toString(16).padStart(2, '0')).join('');
const initial = {collection: null, profile: null, teams: [], photos: []};
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validSnapshot(snapshot) {
  if (!isObject(snapshot) || Object.keys(snapshot).sort().join(',') !== 'collection,photos,profile,teams') return false;
  const {collection, profile, teams, photos} = snapshot;
  if (collection !== null && (!isObject(collection) || collection.version !== 1 ||
    !['pokemon','hunts','community'].every(k => Array.isArray(collection[k])) ||
    collection.pokemon.length > 300)) return false;
  if (profile !== null && (!isObject(profile) || profile.version !== 1 ||
    typeof profile.name !== 'string' || profile.name.length > 48 ||
    !(profile.level === null || (Number.isInteger(profile.level) && profile.level >= 1 && profile.level <= 80)))) return false;
  if (!Array.isArray(teams) || teams.length > 100 || !teams.every(party => isObject(party) &&
      isObject(party.boss) && typeof party.boss.name === 'string' && party.boss.name.length <= 180 &&
      ['Standard','Shadow','Mega'].includes(party.boss.kind) && Array.isArray(party.members) &&
      (party.lineupName === undefined || (typeof party.lineupName === 'string' && party.lineupName.length <= 48)))) return false;
  const ids = new Set((collection?.pokemon ?? []).map(record => record?.id)), seen = new Set();
  return Array.isArray(photos) && photos.length <= 300 && photos.every(p => {
    if (!isObject(p) || typeof p.id !== 'string' || !p.id || p.id.length > 200 || !ids.has(p.id) || seen.has(p.id) ||
        typeof p.data !== 'string' || !p.data || p.data.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(p.data) || !StagePhotoFormat.encoded(p.type,p.data)) return false;
    seen.add(p.id);
    return true;
  });
}

async function boundedJSON(request) {
  const size = Number(request.headers.get('content-length'));
  if (size > MAX_BYTES) return {error: 413};
  if (!request.body || request.headers.get('content-type')?.split(';')[0] !== 'application/json') return {error: 415};
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', {fatal: true});
  let bytes = 0, text = '';
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) { await reader.cancel(); return {error: 413}; }
      text += decoder.decode(value, {stream: true});
    }
    return {value: JSON.parse(text + decoder.decode())};
  } catch { return {error: 400}; }
  finally { reader.releaseLock(); }
}

// Supply an identity-neutral app renderer only after the staging integration is tested.
export function createStagingWorker({renderApp = null, asset = null, renderComparison = null} = {}) {
  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      if (!env.STAGING_ORIGIN || !env.STAGING_ACCESS_AUD || url.origin !== env.STAGING_ORIGIN)
        return problem('Staging is not available on this address.', 503);
      if (ctx?.access?.aud !== env.STAGING_ACCESS_AUD) return problem('Sign-in required.', 403);
      try {
        if (request.method === 'GET' && asset && url.pathname !== '/' && !url.pathname.startsWith('/rehearsal/') && !url.pathname.startsWith('/import-lab/') && !url.pathname.startsWith('/private-import/') && !['/state','/session','/photo'].includes(url.pathname)) {
          const response = asset(url.pathname);
          if (response) return response;
        }
        const identity = await ctx.access.getIdentity();
        if (typeof identity?.user_uuid !== 'string' || !UUID.test(identity.user_uuid) ||
            !identity.email || identity.service_token_id || identity.service_token_status)
          return problem('A signed-in trainer is required.', 403);
        const id = identity.user_uuid.toLowerCase();
        const account = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('full-stage:v1:' + id)));
        const lab=url.pathname.startsWith('/import-lab/');
        if(lab||url.pathname.startsWith('/rehearsal/')){
          const prefix=lab?'/import-lab/':'/rehearsal/';
          if(!env.STAGING_REHEARSAL)return problem('The sample rehearsal is unavailable.',503);
          if(request.method==='GET'&&[prefix,prefix+'rehearsal.js'].includes(url.pathname))
            return asset?.(url.pathname)??problem('Sample rehearsal page not found.',404);
          const tag=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode((lab?'full-stage:import-lab:v1:':'full-stage:rehearsal:v1:')+id)));
          if(request.method==='GET'&&url.pathname===prefix+'session')return json({tag});
          if(request.headers.get('x-stage-account')!==tag)return problem('The trainer changed. Reopen the rehearsal.',409);
          if(request.method!=='GET'&&request.headers.get('origin')!==env.STAGING_ORIGIN)
            return problem('This change must come from staging.',403);
          const headers=new Headers();
          for(const key of ['content-type','content-length']){
            const value=request.headers.get(key);
            if(value!==null)headers.set(key,value);
          }
          // Forward only body metadata. The public cookie, token and user-supplied headers stay at the Access boundary.
          const source=env.STAGING_REHEARSAL.get(env.STAGING_REHEARSAL.idFromName((lab?'full-stage:synthetic-import-lab:v1:':'full-stage:synthetic-rehearsal:v1:')+id));
          const destination=new URL('https://rehearsal-storage'+url.pathname+url.search);
          return source.fetch(destination.href,{method:request.method,headers,
            ...(request.body?{body:request.body,duplex:'half'}:{})});
        }
        if(url.pathname.startsWith('/private-import/')){
          const previewOnly=env.STAGING_IMPORT_ENABLED==='preview';
          if((!previewOnly&&env.STAGING_IMPORT_ENABLED!=='true')||!env.STAGING_IMPORT_EMAIL)return problem('The importer is not enabled.',404);
          if(identity.email.toLowerCase()!==env.STAGING_IMPORT_EMAIL.trim().toLowerCase())
            return problem('The importer is not enabled for this account.',403);
          if(request.method==='GET'&&['/private-import/','/private-import/app.js','/private-import/backup.js'].includes(url.pathname))
            return asset?.(url.pathname)??problem('Importer unavailable.',404);
          if(request.headers.get('x-stage-account')!==account)return problem('Account changed. Reopen staging.',409);
          if(request.method==='GET'&&url.pathname==='/private-import/revision'){
            const store=env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:'+id));
            const snapshot=await store.fetch('https://staging-storage/import-revision');
            if(!snapshot.ok)return problem('Could not read the staging revision.',503);
            return json({...await snapshot.json(),previewOnly});
          }
          if(request.method!=='POST'||request.headers.get('origin')!==env.STAGING_ORIGIN)return problem('Only this staging page can make that request.',403);
          if(previewOnly&&url.pathname!=='/private-import/preview')return problem('Only preview is enabled. No backup can be saved.',403);
          if(!/^\/private-import\/(preview|begin|batch\/[a-f0-9-]{36}\/(part|publish|cancel))$/.test(url.pathname))return problem('Not found.',404);
          const store=env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:'+id));
          const headers=new Headers();
          for(const k of ['content-type','content-length'])if(request.headers.has(k))headers.set(k,request.headers.get(k));
          return store.fetch('https://staging-storage'+url.pathname+url.search,{method:'POST',headers,
            ...(request.body?{body:request.body,duplex:'half'}:{})});
        }
        if(url.pathname.startsWith('/photo-save/')){
          if(request.headers.get('x-stage-account')!==account)return problem('The signed-in account changed. Reload staging.',409);
          if(request.method!=='POST'||request.headers.get('origin')!==env.STAGING_ORIGIN)return problem('Only this staging page can make that request.',403);
          if(!/^\/photo-save\/(begin|batch\/[a-f0-9-]{36}\/(part|publish))$/.test(url.pathname))return problem('Not found.',404);
          const store=env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:'+id));
          const headers=new Headers();
          for(const k of ['content-type','content-length'])if(request.headers.has(k))headers.set(k,request.headers.get(k));
          return store.fetch('https://staging-storage'+url.pathname+url.search,{method:'POST',headers,
            ...(request.body?{body:request.body,duplex:'half'}:{})});
        }
        if (url.pathname === '/compare/') {
          if (request.method !== 'GET' || !renderComparison) return problem('Comparison is read only.', 405);
          const store = env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:' + id));
          const response = await store.fetch('https://staging-storage/compare-source');
          if (!response.ok) return problem('Could not load the saved destination snapshot.', 503);
          return renderComparison(identity.email, await response.json());
        }
        if(request.method==='GET'&&url.pathname==='/saved-revision'){
          if(request.headers.get('x-stage-account')!==account)return problem('The signed-in account changed. Reload staging.',409);
          const store=env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:'+id));
          return store.fetch('https://staging-storage/import-revision');
        }
        if (request.method === 'GET' && url.pathname === '/session') return json({account});
        if (request.method === 'GET' && url.pathname === '/' && renderApp) {
          const store = env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:' + id));
          const response = await store.fetch('https://staging-storage/summary');
          if (!response.ok) return problem('Could not load this staging account.', 503);
          return renderApp(account, await response.json());
        }
        if (request.method === 'GET' && url.pathname === '/photo') {
          if (request.headers.get('x-stage-account') !== account) return problem('The signed-in account changed. Reload staging.', 409);
          const photoId = url.searchParams.get('id'), revision = url.searchParams.get('revision');
          if (!photoId || photoId.length > 200 || !revision || !/^(0|[1-9]\d{0,15})$/.test(revision))
            return problem('Invalid staging photo request.', 400);
          const store = env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:' + id));
          const target = new URL('https://staging-storage/photo');
          target.search = new URLSearchParams({id:photoId, revision}).toString();
          return store.fetch(target.href);
        }
        const metadata=url.pathname==='/metadata'&&request.method==='PUT';
        if (!metadata && (url.pathname !== '/state' || !['GET', 'PUT'].includes(request.method))) return problem('Not found.', 404);
        // The browser's boot identity is a stale-tab guard, never a storage selector.
        if (request.headers.get('x-stage-account') !== account) return problem('The signed-in account changed. Reload staging.', 409);
        const store = env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:' + id));
        if (request.method === 'GET') return store.fetch('https://staging-storage/state');
        if (request.headers.get('origin') !== env.STAGING_ORIGIN) return problem('This change must come from staging.', 403);
        const {value, error} = await boundedJSON(request);
        if (error) return problem('Invalid or oversized staging request.', error);
        if (!isObject(value) || Object.keys(value).sort().join(',') !== 'revision,snapshot' ||
            !Number.isSafeInteger(value.revision) || value.revision < 0 ||
            value.revision >= Number.MAX_SAFE_INTEGER || !validSnapshot(value.snapshot))
          return problem('Invalid staging snapshot.', 400);
        return store.fetch('https://staging-storage'+(metadata?'/metadata':'/state'), {method: 'PUT', body: JSON.stringify(value)});
      } catch {
        return problem('Staging is temporarily unavailable.', 503);
      }
    }
  };
}

export default createStagingWorker();

export class StagingCollection {
  constructor(state,{originalsOnly=false}={}) {
    this.sql = state.storage.sql;
    this.originalsOnly=originalsOnly;
    this.importer=new ImportStore(state.storage,{originalsOnly});
    this.sql.exec('CREATE TABLE IF NOT EXISTS staging_v1 (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, snapshot TEXT NOT NULL)');
    this.sql.exec('INSERT OR IGNORE INTO staging_v1 VALUES (1, 0, ?)', JSON.stringify(initial));
  }
  async alarm(){await this.importer.cleanup();}
  async fetch(request) {
    const url = new URL(request.url);
    if(url.origin!=='https://staging-storage')return problem('Not found.',404);
    if(request.method==='GET'&&url.pathname==='/import-revision')return json({revision:this.importer.current().revision});
    const photoSave=url.pathname.startsWith('/photo-save/');
    if(request.method==='POST'&&(photoSave||url.pathname.startsWith('/private-import/'))){
      try{
        if(url.pathname==='/photo-save/begin'){
          const parsed=await boundedJSON(request), v=parsed.value;
          if(parsed.error)return problem('Invalid photo-save metadata.',parsed.error);
          if(!isObject(v)||Object.keys(v).sort().join(',')!=='photos,revision,snapshot'||!Number.isSafeInteger(v.revision)||
             v.revision<0||v.revision>=Number.MAX_SAFE_INTEGER||!validSnapshot(v.snapshot)||v.snapshot.photos.length)
            return problem('Invalid photo-save snapshot.',400);
          const result=this.importer.beginPhotoEdit(v);
          await this.importer.scheduleCleanup();
          return json(result);
        }
        if(['/private-import/preview','/private-import/begin'].includes(url.pathname)){
          const parsed=await boundedJSON(request);
          if(parsed.error)return problem('Invalid import metadata.',parsed.error);
          if(url.pathname.endsWith('/begin')){
            const result=this.importer.begin(parsed.value);
            await this.importer.scheduleCleanup();
            return json(result);
          }
          const {counts,fingerprint,added}=this.importer.plan(parsed.value);
          const names={
            pokemon:added.pokemon.map(p=>String(p.nickname||p.name).slice(0,100)+(p.cp?' · CP '+String(p.cp).slice(0,8):'')),
            hunts:added.hunts.map(h=>String(h.name||h.id).slice(0,100)),
            teams:added.teams.map(t=>t.boss.name+(t.lineupName?' · '+t.lineupName:'')),
            photos:added.photos.map(p=>String(parsed.value.source.records.pokemon.find(x=>x.id===p.id)?.name??p.id).slice(0,100)),
            ...(added.profile?{profile:added.profile.map(p=>p.name||'Trainer profile'),community:added.community.map(m=>m.name||m.id)}:{})
          };
          return json({counts,review:fingerprint,names});
        }
        const route=/^\/(?:private-import|photo-save)\/batch\/([a-f0-9-]{36})\/(part|publish|cancel)$/.exec(url.pathname);
        if(!route||!UUID.test(route[1]))return problem('Not found.',404);
        this.importer.init();
        if(photoSave||route[2]!=='cancel')this.importer.assertPhotoBatch(route[1],photoSave);
        if(route[2]==='publish'||route[2]==='cancel'){
          if(!await isEmpty(request))return problem('This step accepts the reviewed batch only.',400);
          if(route[2]==='cancel')return json(this.importer.cancel(route[1], false));
          const result=this.importer.publish(route[1]);
          await this.importer.scheduleCleanup();
          return json(result);
        }
        if(request.headers.get('content-type')!=='application/octet-stream'||!/^(0|[1-9]\d{0,2})$/.test(url.searchParams.get('n')??''))
          return problem('Invalid photo part.',400);
        const bytes=await readLimit(request);
        if(!bytes)return problem('Incomplete or oversized photo part.',400);
        return json(this.importer.part(route[1],url.searchParams.get('id'),Number(url.searchParams.get('n')),bytes));
      }catch(e){
        const status=e.status??400;
        return problem(e.status?e.message:/^(A |An |Backup |The backup|The saved |Missing|Unsupported|Invalid|This |One )/.test(e.message)?e.message:'The import step was not accepted.',status);
      }
    }
    if (request.method === 'GET' && ['/state','/summary','/photo','/compare-source'].includes(url.pathname)) {
      const row = this.sql.exec('SELECT revision, snapshot FROM staging_v1 WHERE id=1').one();
      if (url.pathname === '/photo' && String(row.revision) !== url.searchParams.get('revision'))
        return problem('A newer staging copy was saved. Reload before viewing photos.', 409);
      const snapshot = JSON.parse(row.snapshot);
      const stored=this.importer.photoRows();
      if (url.pathname === '/photo') {
        const id=url.searchParams.get('id');
        if(stored.some(p=>p.id===id)){
          const {p,body}=this.importer.bytes(id);
          return new Response(body,{headers:{...HEADERS,'content-type':p.mime,'content-length':String(p.size)}});
        }
        const photo = snapshot.photos.find(p => p.id === url.searchParams.get('id'));
        if (!photo) return problem('No saved photo for this test Pokémon.', 404);
        const mime=StagePhotoFormat.encoded(photo.type,photo.data);
        if(!mime)return problem('Saved test photo format cannot be displayed.', 415);
        return new Response(Uint8Array.from(atob(photo.data), c => c.charCodeAt(0)), {
          headers:{...HEADERS,'content-type':mime}
        });
      }
      if (url.pathname === '/summary') snapshot.photos = [...snapshot.photos,...stored].map(({id,type}) => ({id,type}));
      if (url.pathname === '/compare-source') snapshot.photos.push(...stored.map(({id,type,sha})=>({id,type,sha})));
      if (url.pathname === '/state' && stored.length) return problem('Photos are stored separately. Reload before editing.',409);
      return json({revision: row.revision, snapshot,...(url.pathname==='/summary'&&(stored.length||this.originalsOnly)?{chunked:true}:{})});
    }
    if (request.method === 'PUT' && url.pathname === '/metadata'){
      const {revision,snapshot}=await request.json();
      try{return json(this.importer.edit(revision,snapshot));}catch(e){return problem(e.status?e.message:'Could not save. Nothing was changed.',e.status??400);}
    }
    if (request.method === 'PUT' && url.pathname === '/state') {
      if(this.originalsOnly)return problem('Use the original-photo account save path.',409);
      const {revision, snapshot} = await request.json();
      if(this.importer.photoRows().length)return problem('Reload to edit without changing the saved photos.',409);
      const update = this.sql.exec('UPDATE staging_v1 SET revision=revision+1, snapshot=? WHERE id=1 AND revision=? RETURNING revision', JSON.stringify(snapshot), revision).toArray();
      return update.length ? json({revision: update[0].revision}) : problem('A newer staging copy was saved. Reload before retrying.', 409);
    }
    return problem('Not found.', 404);
  }
}
