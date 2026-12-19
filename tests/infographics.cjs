const assert=require('node:assert/strict');
const {test}=require('node:test');
const {eventCard,raidCard,safeSource,slug,statsFor,paletteFor}=require('../beta/infographics.js');
const schedule=require('../raid-schedule.js');
const part=(card,key)=>card.parts.find(p=>p[0]===key)?.[1];

test('raid PNG facts separate availability, benchmark, hundo odds and catch CP',()=>{
 const lugia=raidCard({title:'Lugia',kindName:'Standard',tier:5,shiny:true,url:'https://leekduck.com/events/lugia-in-5-star-raids/'});
 assert.match(part(lugia,'Shiny availability'),/Possible/);
 assert.match(part(lugia,'Estimated shiny odds'),/1 in 20.*not a current measurement/);
 assert.match(part(lugia,'Hundo odds'),/1 in 216/);
 assert.match(part(lugia,'100% IV catch CP'),/2,115 normal.*2,645 weather-boosted/);
 const hooh=raidCard({title:'Ho-Oh',kindName:'Standard',tier:5,shiny:true});
 assert.deepEqual(statsFor(hooh).map(tile=>tile[2]),['~1 in 20','1 in 216','2,207','2,759']);
 assert.notDeepEqual(paletteFor(hooh),paletteFor(lugia));
 assert.deepEqual(hooh.artwork,[{name:'Ho-Oh'},{name:'Ho-Oh',shiny:true}]);
 const shadowLugia=raidCard({title:'Lugia',kindName:'Shadow',tier:5,shiny:true});
 assert.match(part(shadowLugia,'100% IV catch CP'),/Not verified/);
 const shadow=raidCard({title:'Shadow Dialga',kindName:'Shadow',tier:5,shiny:true,cp:schedule.catchCP('Shadow Dialga','Shadow')});
 assert.match(part(shadow,'Estimated shiny odds'),/No verified/);
 assert.match(part(shadow,'Hundo odds'),/1 in 1,000.*6\/6\/6/);
 assert.match(part(shadow,'100% IV catch CP'),/weather-boosted/);
 const max=raidCard({title:'Dynamax Deino',kindName:'Max',tier:5,shiny:true});
 assert.match(part(max,'Hundo odds'),/No verified/);
 assert.match(part(max,'Estimated shiny odds'),/No verified/);
 const mega=raidCard({title:'Mega Gengar',kindName:'Mega',shiny:true,cp:schedule.catchCP('Mega Gengar','Mega')});
 assert.match(part(mega,'100% IV catch CP'),/Catches as Gengar/);
});
test('an event, unknown species, or shiny prohibition cannot inherit regular raid rates',()=>{
 for(const patch of [{url:'https://pokemongo.com/news/raid-day'},{title:'Unknown Legendary'},
  {shiny:false},{shinyUnavailable:true},{eventTitle:'Raid Day'}]){
  const card=raidCard({title:'Cresselia',kindName:'Standard',tier:'5',shiny:true,...patch});
  assert.doesNotMatch(part(card,'Estimated shiny odds'),/1 in 20/);
 }
 const armored=raidCard({title:'Armored Mewtwo',kindName:'Standard',tier:'5',shiny:true,shinyUnavailable:true});
 assert.match(part(armored,'Shiny availability'),/Not available/);
 assert.match(part(armored,'Estimated shiny odds'),/Not applicable/);
 assert.equal(armored.artwork.length,1);
 assert.equal(statsFor(armored)[0][2],'Unavailable');
});
test('event claims and dates are distinct, and graphic sources are bounded and public',()=>{
 const event=eventCard({title:'Winter Holiday',claimOnly:true,when:'Ends on 30 December',note:'Claim earned rewards',
  url:'https://pokemongo.com/news/winter-holiday-2026'});
 assert.equal(part(event,'Claim window'),'Ends on 30 December');
 assert.equal(part(event,'When'),undefined);
 assert.equal(part(eventCard({title:'Max Battle Day',dateOnly:true,when:'23 January'}),'Announced date'),'23 January');
 assert.equal(safeSource('https://www.pokemongo.com/news/example?session=private'),'pokemongo.com/news/example');
 assert.equal(safeSource('https://pokemon.example/'),'');
 assert.equal(safeSource('https://user:password@pokemongo.com/news/example'),'');
 assert.equal(slug('Pokémon GO: Alola'),'pokemon-go-alola');
});
test('artwork for named events does not depend on separate feed details',()=>{
 const {headlinePokemon}=require('../beta/infographics.js');
 const {artwork}=require('../pokemon-artwork.js');
 const named=title=>headlinePokemon({title},artwork);
 assert.deepEqual(named('Lugia Raid Hour'),['Lugia']);
 assert.deepEqual(named('Delibird Spotlight Hour'),['Delibird']);
 assert.deepEqual(named('Dynamax Alolan Sandshrew during Max Monday'),['Dynamax Alolan Sandshrew']);
 assert.deepEqual(named('Community Day Classic: Treecko'),['Treecko']);
 assert.deepEqual(named('Tornadus, Thundurus, and Landorus (Therian Formes) Raid Hour'),['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)']);
 assert.deepEqual(named('Mega Skarmory in Mega Raids'),['Mega Skarmory']);
 assert.deepEqual(named('Lugia and unannounced Pokémon Raid Hour'),[]);
 assert.deepEqual(named('Battle League Lugia Cup'),[]);
 assert.deepEqual(headlinePokemon({title:'Lugia Raid Hour',claimOnly:true},artwork),[]);
});
