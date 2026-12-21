import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const summary=vm.runInNewContext(readFileSync(new URL('./screenshot-failure-summary.js',import.meta.url),'utf8')+
 '\n;bulkScreenshotFailureSummary');

test('partial screenshot results preserve positions and say nothing was imported',()=>{
 assert.equal(summary([2],2),'No result for screenshot 2. Review 2 results. No Pokémon were imported.');
 assert.equal(summary([1,3],1),'No result for screenshots 1, 3. Review 1 result. No Pokémon were imported.');
});

test('no results offers a next step and bounds the displayed list',()=>{
 assert.equal(summary([1],0),'No result for screenshot 1. Try clearer screenshots. No Pokémon were imported.');
 assert.equal(summary([1,2,3,4,5,6,7,8,9,10],0),
  'No result for screenshots 1, 2, 3, 4, 5, 6, 7, 8 (+2 more). Try clearer screenshots. No Pokémon were imported.');
});
