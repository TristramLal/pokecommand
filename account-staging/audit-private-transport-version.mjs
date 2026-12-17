// One-time read-only build audit. Never emit binding names, values or raw output.
import {spawnSync} from 'node:child_process';
const [incumbent,candidate,owner,deadline] = process.argv.slice(2);
function load(id) {
 const r=spawnSync('npx',['--yes','wrangler@4.171.1','versions','view',id,'--config','account-staging/wrangler.account-beta.toml','--json'],{encoding:'utf8'});
 if(r.status!==0)throw new Error('could not read version');
 return JSON.parse(r.stdout).resources;
}
function norm(x) {
 return Array.isArray(x)?x.map(norm):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,norm(x[k])])):x;
}
function ordered(bindings){return JSON.stringify(norm([...bindings].sort((a,b)=>a.name.localeCompare(b.name))));}
try {
 const a=load(incumbent), b=load(candidate);
 const extra={REGULAR_PROFILE_CHECK_OWNER:owner, REGULAR_PROFILE_CHECK_UNTIL:deadline};
 const added=b.bindings.filter(i=>Object.hasOwn(extra,i.name));
 const rest=b.bindings.filter(i=>!Object.hasOwn(extra,i.name));
 const originalAllow=a.bindings.find(i=>i.name==='ACCOUNT_BETA_ALLOWED_EMAILS');
 const recognized=typeof originalAllow?.text==='string' ? originalAllow.text.split(',').some(e=>e.trim().toLowerCase()===owner) : originalAllow?.type==='secret_text';
 if(!a.bindings.length||!recognized||added.length!==2||!added.every(i=>i.type==='plain_text'&&i.text===extra[i.name])||ordered(a.bindings)!==ordered(rest)||JSON.stringify(norm(a.script_runtime))!==JSON.stringify(norm(b.script_runtime))) throw new Error('config difference');
 console.log('AUDIT PASSED: existing bindings and runtime match; only approved expiring test settings differ.');
} catch {console.error('AUDIT FAILED: binding parity not proven; do not promote.'); process.exitCode=1;}