import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {ASSETS} from './bundle.mjs';

const ctx=vm.createContext({esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')});
for(const asset of ['/raid-movesets.js','/pokemon-art-index.js','/pokemon-artwork.js'])vm.runInContext(ASSETS[asset],ctx);
vm.runInContext(readFileSync(new URL('./news-pokemon-preview.js',import.meta.url),'utf8'),ctx);
const preview=ctx.newsPokemonPreview;

test('the list shows up to three names, uses the exact pinned form sprite and loads it lazily',()=>{
 const html=preview({pokemon:['Stretchy Form Tatsugiri','Shiny Eevee','Missing <sprite>','Ho-Oh','stretchy form tatsugiri']});
 assert.match(html,/aria-label="Pokémon listed for this event"/);
 assert.ok(html.includes(ctx.PokemonArtwork.artwork({name:'Tatsugiri (Stretchy)'})));
 assert.ok(!html.includes(ctx.PokemonArtwork.artwork({name:'Tatsugiri'})));
 assert.match(html,/loading="lazy"[^>]+referrerpolicy="no-referrer"/);
 assert.match(html,/Missing &lt;sprite&gt;/);
 assert.doesNotMatch(html,/Ho-Oh|Missing <sprite>/);
 assert.match(html,/aria-label="1 more Pokémon"/);
 assert.equal((html.match(/<img /g)||[]).length,2);
});

test('claim notices and events without explicit species never infer a Pokémon',()=>{
 assert.equal(preview({claimOnly:true,pokemon:['Eevee']}),'');
 assert.equal(preview({title:'Eevee Community Day'}),'');
 assert.equal(preview({pokemon:[null,2,' ']}),'');
});
