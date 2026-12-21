import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {SHELL} from './bundle.mjs';

const huntStart=SHELL.indexOf('function activeHuntNameMatches(');
const huntEnd=SHELL.indexOf('function revealActiveHuntGoal(',huntStart);
const raidStart=SHELL.indexOf('function raidScheduleBossMatches(');
const raidEnd=SHELL.indexOf('function raidScheduleMatchSummary(',raidStart);
assert.ok(huntStart>=0&&huntEnd>huntStart&&raidStart>=0&&raidEnd>raidStart);
const match=vm.runInNewContext(SHELL.slice(huntStart,huntEnd)+
 '\n'+SHELL.slice(raidStart,raidEnd)+'\n;raidScheduleBossMatches');

test('qualified raid searches keep the two Nidoran separate',()=>{
 for(const [query,expected] of [['nidoran',[true,true]],['Nidoran ♀',[true,false]],
  ['nidoran♀',[true,false]],['NIDORAN F',[true,false]],['nidoran female',[true,false]],
  ['nidoran♂',[false,true]],['nidoran (male)',[false,true]],['nidoran m',[false,true]]]){
  assert.deepEqual(['Nidoran♀','Nidoran♂'].map(name=>match(name,query)),expected,query);
 }
 assert.equal(match('Nidoran Female','nidoran♀'),true);
});

test('the raid search still accepts accents, punctuation and reordered form words',()=>{
 assert.equal(match('Flabébé','flabebe'),true);
 assert.equal(match('Farfetch’d','farfetchd'),true);
 assert.equal(match('Galarian Mr. Mime','mr mime'),true);
 assert.equal(match('Crowned Sword Zacian','zacian crowned sword'),true);
 assert.equal(match('Crowned Shield Zamazenta','zamazenta sword'),false);
 assert.equal(match('Lugia',''),true);
});
