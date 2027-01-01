/* Reference images only. Never stores or overwrites user photos. */
(function(root){
 'use strict';
 const common=typeof module==='object'&&module.exports;
 const entries=common?require('./pokemon-art-index.js'):root.PokemonArtworkIndex;
 const formSubject=common?require('./raid-movesets.js').formSubject:root.RaidMovesets.formSubject;
 const pin='d7b009d97244ac1454f6ef44ed808ad5b9f8edab';
 const key=value=>String(value??'').normalize('NFKD').toLowerCase().replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'');
 const own=(table,k)=>table&&Object.hasOwn(table,k)?table[k]:undefined;
 const variants=/^(His(uian|ui)|Alola(n)?|Galar(ian)?|Paldea(n)?|Mega(?: [XY])?|Gigantamax|Therian|Incarnate)\s+(.+)$/i;
 function identify(value){
  const raw=String(value??'').trim();
  const tokens=raw.replace(/^(?:(?:shiny|shadow|dynamax)\s+)+/i,'');
  // The Asia-Pacific event list names this exact form before the species.
  const cleaned=/^stretchy(?: form)?\s+tatsugiri$/i.test(tokens)?'Tatsugiri (Stretchy)':tokens;
  const subject=formSubject(cleaned);
  if(subject.conflict)return null;
  let species=subject.species,implied=key(subject.implied);
  if(!own(entries,key(species))){
   const mega=species.match(/^mega\s+(.+?)\s+([xy])$/i);
   if(mega){species=mega[1];const other='mega'+mega[2].toLowerCase();if(implied&&implied!==other)return null;implied=other}
   const prefix=species.match(variants);
   if(prefix){species=prefix.at(-1);const other=key(prefix[1]);if(implied&&implied!==other)return null;implied=other}
  }
  const entry=own(entries,key(species));
  return entry?{entry,subject,implied}:null;
 }
 // The index builder checks the default sprite number equals the national
 // Pokédex number; a negative value only selects the HOME art directory.
 const dexNumber=name=>Math.abs(identify(name)?.entry[0]??0)||null;
 function artwork(p){
  const raw=String(p?.name??'').trim();
  // Same explicit status tags as collection filtering. Imported free-text
  // notes such as ‘Not Shiny’ or ‘No Gigantamax’ are not form evidence.
  const tags=new Set(String(p?.flags??'').split(/[,;|]/).map(flag=>flag.trim().toLowerCase()));
  const match=identify(raw);if(!match)return null;
  const {entry,subject,implied}=match;
  const form=entry[2];
  const lookup=id=>['','normal','standard','dynamax','shadow','purified'].includes(id)?entry:own(form,id);
  const explicit=key(subject.normalizeForm(p?.form));
  // Max status may be recorded separately from the ordinary species form.
  // A Standard record flagged Gigantamax must not show ordinary artwork.
  const gmaxNeutral=new Set(['','normal','standard','base','default']);
  const gmaxGeneric=new Set(['gigantamax','gmax']);
  const gmaxForm=id=>{
   if(/^(?:amped(?:gigantamax|gmax)|(?:gigantamax|gmax)amped)$/.test(id))return 'ampedgmax';
   if(/^(?:lowkey(?:gigantamax|gmax)|(?:gigantamax|gmax)lowkey)$/.test(id))return 'lowkeygmax';
   return null;
  };
  const wantsGmax=tags.has('gigantamax')||gmaxGeneric.has(implied)||gmaxGeneric.has(explicit)||gmaxForm(implied)||gmaxForm(explicit);
  let gmaxArt=null;
  if(wantsGmax){
   if((tags.has('shadow')||tags.has('purified'))||/^(?:(?:shiny)\s+)*(?:shadow|dynamax)\b/i.test(raw))return null;
   const pairFor=id=>{
    if(gmaxNeutral.has(id)||gmaxGeneric.has(id))return '';
    if(own(form,'ampedgmax')&&own(form,'lowkeygmax')){
     if(id==='amped'||id==='lowkey')return id+'gmax';
     return gmaxForm(id);
    }
    return null;
   };
   const a=pairFor(explicit),b=pairFor(implied);
   if(a===null||b===null||a&&b&&a!==b)return null;
   // In particular, Toxtricity has two distinct Gigantamax forms. Do not
   // silently choose Amped when a collection only recorded Gigantamax.
   gmaxArt=a||b?lookup(a||b):lookup('gigantamax');
   if(!gmaxArt)return null;
  }
  const impliedArt=implied?lookup(implied):null;
  const explicitArt=explicit==='fused'&&impliedArt?impliedArt:explicit?lookup(explicit):null;
  if(!wantsGmax&&(explicit&&!explicitArt||implied&&!impliedArt||explicit&&implied&&explicitArt[0]!==impliedArt[0]))return null;
  const pair=gmaxArt||explicitArt||impliedArt||entry;
  const shiny=tags.has('shiny')||/^shiny\b/i.test(raw);
  const art=pair?.[shiny?1:0];
  if(!Number.isInteger(art)||!art)return null;
  const set=art>0?'official-artwork':'home';
  return 'https://raw.githubusercontent.com/PokeAPI/sprites/'+pin+'/sprites/pokemon/other/'+set+'/'+(shiny?'shiny/':'')+Math.abs(art)+'.png';
 }
 if(common)module.exports={artwork,dexNumber};else root.PokemonArtwork={artwork,dexNumber};
})(globalThis);
