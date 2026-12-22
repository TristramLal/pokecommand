import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {ASSETS} from './bundle.mjs';

const original=readFileSync(new URL('../pokedex.js',import.meta.url),'utf8');
const actual=ASSETS['/pokedex.js'];
const catalogue=JSON.parse(ASSETS['/pokedex-data.json']);
const f1=' function dataOf(species,form){';
const f2=/root\.GoPokedex=\{mount(?:,load)?\};/;
function fixture(source){
 assert.ok(source.includes(f1)&&f2.test(source));
 const context=vm.createContext({lookups:0,URL,
  document:{currentScript:{src:'https://fixture.invalid/pokedex.js'}}});
 vm.runInContext(source.replace(f1,f1+'lookups++;').replace(f2,'root.GoPokedex={search};'),context);
 return (...args)=>{
  context.lookups=0;
  const rows=Array.from(context.GoPokedex.search(catalogue,...args),x=>[x.p.n,x.form.id,x.variants]);
  return {rows,lookups:context.lookups};
 };
}
const incumbent=fixture(original),candidate=fixture(actual);

test('signed-in Dex search keeps identical numbered, species, form and variant results',()=>{
 const queries=['','001','025','99999','shiny','shadow','purified','shadow rider','galarian',
  'zacian','crowned sword zacian','alolan rattata','flabébé','nidoran♀','nidoran male','mega',
  'psychic regional','necrozma dusk mane','shiny charmander','0050 shadow'];
 const masks=[
  ['','',false,false,false],['','',true,false,false],['','',false,true,false],
  ['','',false,false,true],['Water','',false,false,false],['Steel','Crowned',false,false,false],
  ['Psychic','Fusion',true,false,true],['','Shadow',false,false,false],
  ['','Purified',false,false,false],['','Regional',false,true,false],
  ['','Max battle',false,false,true],['','Other forms',true,false,false]
 ];
 for(const q of queries)for(const options of masks){
  const before=incumbent(q,...options),after=candidate(q,...options);
  assert.deepEqual(after.rows,before.rows,[q,...options].join('|'));
  assert.ok(after.lookups<=before.lookups);
 }
});

test('common untyped browse and number searches skip descriptor work',()=>{
 for(const args of [[''],['025'],['','', 'Regional'],['shiny'],['','', '',false,false,true]]){
  const before=incumbent(...args),after=candidate(...args);
  assert.ok(before.rows.length>0&&before.lookups>0);
  assert.equal(after.lookups,0);
  assert.deepEqual(after.rows,before.rows);
 }
 assert.ok(candidate('zacian').lookups<incumbent('zacian').lookups);
});
