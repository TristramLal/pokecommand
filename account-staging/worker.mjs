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
        if (request.method === 'GET' && asset && url.pathname !== '/' && !url.pathname.startsWith('/rehearsal/') && !url.pathname.startsWith('/import-lab/') && !['/state','/session','/photo'].includes(url.pathname)) {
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
        if (url.pathname === '/compare/') {
          if (request.method !== 'GET' || !renderComparison) return problem('Comparison is read only.', 405);
          const store = env.STAGING_COLLECTIONS.get(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:' + id));
          const response = await store.fetch('https://staging-storage/state');
          if (!response.ok) return problem('Could not load the saved destination snapshot.', 503);
          return renderComparison(identity.email, await response.json());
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
        if (url.pathname !== '/state' || !['GET', 'PUT'].includes(request.method)) return problem('Not found.', 404);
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
        return store.fetch('https://staging-storage/state', {method: 'PUT', body: JSON.stringify(value)});
      } catch {
        return problem('Staging is temporarily unavailable.', 503);
      }
    }
  };
}

export default createStagingWorker();

export class StagingCollection {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS staging_v1 (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, snapshot TEXT NOT NULL)');
    this.sql.exec('INSERT OR IGNORE INTO staging_v1 VALUES (1, 0, ?)', JSON.stringify(initial));
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'GET' && ['/state','/summary','/photo'].includes(url.pathname)) {
      const row = this.sql.exec('SELECT revision, snapshot FROM staging_v1 WHERE id=1').one();
      if (url.pathname === '/photo' && String(row.revision) !== url.searchParams.get('revision'))
        return problem('A newer staging copy was saved. Reload before viewing photos.', 409);
      const snapshot = JSON.parse(row.snapshot);
      if (url.pathname === '/photo') {
        const photo = snapshot.photos.find(p => p.id === url.searchParams.get('id'));
        if (!photo) return problem('No saved photo for this test Pokémon.', 404);
        const mime=StagePhotoFormat.encoded(photo.type,photo.data);
        if(!mime)return problem('Saved test photo format cannot be displayed.', 415);
        return new Response(Uint8Array.from(atob(photo.data), c => c.charCodeAt(0)), {
          headers:{...HEADERS,'content-type':mime}
        });
      }
      if (url.pathname === '/summary') snapshot.photos = snapshot.photos.map(({id,type}) => ({id,type}));
      return json({revision: row.revision, snapshot});
    }
    if (request.method === 'PUT' && url.pathname === '/state') {
      const {revision, snapshot} = await request.json();
      const update = this.sql.exec('UPDATE staging_v1 SET revision=revision+1, snapshot=? WHERE id=1 AND revision=? RETURNING revision', JSON.stringify(snapshot), revision).toArray();
      return update.length ? json({revision: update[0].revision}) : problem('A newer staging copy was saved. Reload before retrying.', 409);
    }
    return problem('Not found.', 404);
  }
}
