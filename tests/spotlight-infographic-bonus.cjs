const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const extract=(first,next)=>source.slice(source.indexOf('function '+first+'('),source.indexOf('function '+next+'('));
const context=vm.createContext({infographicDate:()=> 'fixture time',infographicButton:payload=>payload});
vm.runInContext(extract('huntFeedFields','weekendBounds')+extract('eventInfographic','newYearGoSearch'),context);
const test=(name,description,expected,options={})=>{
 const item={category:'Pokémon Spotlight Hour',description,details:{spawns:[{name,shiny_available:true}]},...options};
 const fields=context.huntFeedFields(item);
 const plain=value=>JSON.parse(JSON.stringify(value));
 assert.deepEqual(plain(fields.infographicBonuses),expected);
 assert.equal(fields.shinyBoostHint,false);
 const poster=context.eventInfographic({title:name+' Spotlight Hour',category:item.category,timeZone:'Australia/Brisbane',start:1,end:2,pokemon:[name],...fields},'https://leekduck.com/events/fixture');
 assert.deepEqual(plain(poster.bonuses),expected);
 assert.deepEqual(plain(poster.pokemon),[name]);
};
for(const [name,bonus] of [['Delibird','Catch XP'],['Plusle and Minun','Catch Candy'],['Machop','Transfer Candy'],['Shroomish','Catch Stardust'],['Goldeen, Remoraid, and Finneon','Evolution XP'],['Stunky','Catch XP']]){
 test(name,'The featured Pokémon is '+name+' and the special bonus is 2× '+bonus+'.',['2× '+bonus]);
}
test('Pikachu','The special bonus is 2x Catch XP.',['2× Catch XP'],{category:'Pokemon Spotlight Hour'});
test('Pikachu','The special bonus is 2× Catch XP.',['3× Catch XP'],{details:{bonuses:[{text:'3× Catch XP'}]}});
test('Pikachu','The special bonus is 2× Catch XP.',[],{category:'Event'});
test('Pikachu','The special bonus is 2× Catch XP and something else.',[]);
test('Pikachu','The special bonus is 2× Catch XP. The special bonus is 3× Catch Candy.',[]);
test('Pikachu','The special bonus is 2× Shiny encounters.',[]);
test('Pikachu','The special bonus is 2× Catch XP<script>alert(1)</script>.',[]);
test('Pikachu','The special bonus is 50× Catch XP.',[]);
test('Pikachu','Boosted shiny odds are not confirmed.',[]);
console.log('Spotlight Hour infographic fallback accepts only an explicit supported bonus and preserves the other fields.');
