import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('./video-scan-window.js',import.meta.url),'utf8'),context);
const windowFor=duration=>({...context.bulkVideoScanWindow(duration)});

test('normal recordings, including exactly six minutes, have no cutoff warning',()=>{
 for(const d of [0.1,120,359.999,360]){
  assert.deepEqual(windowFor(d),{seconds:d,progressNote:'',finishedNote:''});
 }
});

test('long recordings retain the cutoff during progress and after completion',()=>{
 for(const d of [360.001,420,3600]){
  const message=windowFor(d);
  assert.equal(message.seconds,360);
  assert.match(message.progressNote,/First 6 minutes only/);
  assert.match(message.finishedNote,/Only the first 6 minutes were scanned/);
  assert.match(message.finishedNote,/Split the recording/);
 }
});

test('early candidate cutoff takes precedence over the six-minute note',()=>{
 const long=windowFor(480);
 assert.equal(context.bulkVideoScanCompletion(100,long,true),
  'Scan stopped after 100 possible Pokémon. Split the recording to scan the rest. Select and correct entries before importing.');
 assert.match(context.bulkVideoScanCompletion(100,long,false),/Only the first 6 minutes were scanned/);
 assert.match(context.bulkVideoScanCompletion(100,windowFor(3),false),/^Scan finished: 100 possible Pokémon/);
});
