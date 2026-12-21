import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {ASSETS} from './bundle.mjs';

const ctx=vm.createContext({});
vm.runInContext(ASSETS['/raid-schedule.js']+'\n'+readFileSync(new URL('./hunt-catch-weather.js',import.meta.url),'utf8'),ctx);
const catchCP=vm.runInContext('RaidSchedule.catchCP',ctx);
const label=ctx.huntSuggestionCatchCP;

test('hundo suggestions use weather for the exact Standard, Shadow and Mega catch',()=>{
 for(const [boss,kind,weather] of [
  ['Armored Mewtwo','Standard','Windy'],
  ['Shadow Dialga','Shadow','Snow or Windy'],
  ['Mega Gengar','Mega','Fog or Cloudy'],
  ['Rolycoly','Standard','Partly Cloudy'],
 ]){
  const cp=catchCP(boss,kind);
  assert.equal(label({goal:'hundo',cp}),`Hundo CP: ${cp.normal} normal · ${cp.boosted} weather boosted (${weather})`);
 }
});

test('no invented odds, CP or weather for missing references and other hunt goals',()=>{
 assert.equal(label({goal:'shiny',cp:{normal:123,boosted:155,weather:['Rainy']}}),'');
 assert.equal(label({goal:'hundo',cp:catchCP('Unknown form','Mega')}),'');
 assert.equal(label({goal:'hundo',cp:{normal:123}}),'Hundo CP: 123 normal');
 assert.equal(label({goal:'hundo',cp:{normal:123,boosted:155,weather:[]}}),'Hundo CP: 123 normal · 155 weather boosted');
});
