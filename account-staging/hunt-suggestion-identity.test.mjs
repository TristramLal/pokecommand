import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const src=readFileSync(new URL('./hunt-suggestion-identity.js',import.meta.url),'utf8');
const run=vm.runInNewContext(src+'\nhuntSuggestionNameKey;');
test('hunt suggestion keys keep Nidoran genders and forms distinct',()=>{
 assert.equal(run('Nidoran♀'),run('Nidoran female'));
 assert.equal(run('Nidoran♂'),run('Nidoran-M'));
 assert.notEqual(run('Nidoran♀'),run('Nidoran♂'));
 assert.notEqual(run('Nidoran♀'),run('Nidoran'));
 assert.notEqual(run('Zacian (Hero of Many Battles)'),run('Zacian (Crowned Sword)'));
 assert.notEqual(run('Tatsugiri (Curly)'),run('Tatsugiri (Stretchy)'));
 assert.notEqual(run('Shadow Mewtwo'),run('Armored Mewtwo'));
 assert.equal(run('Farfetch’d'),run('Farfetchd'));
 assert.equal(run('Mr. Mime'),run('Mr Mime'));
 assert.notEqual(run('Mr. Mime'),run('Galarian Mr. Mime'));
 assert.equal(run('Flabébé'),run('Flabebe'));
});
