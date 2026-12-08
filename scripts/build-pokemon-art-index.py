import csv,json,re,sys,unicodedata
from pathlib import Path
d=Path(sys.argv[1])
def read(file):return list(csv.DictReader((d/(file+'.csv')).open()))
def key(s):
 return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).lower().replace('♀','f').replace('♂','m'))
asset_trees={a:{i['path'] for i in json.loads((d/(a+'.json')).read_text())['tree']} for a in ('official-artwork','home')}
def asset(i,shiny=False):
 p=('shiny/' if shiny else '')+str(i)+'.png'
 if p in asset_trees['official-artwork']:return i
 if p in asset_trees['home']:return -i
 return 0
names={int(i['pokemon_species_id']):i['name'] for i in read('pokemon_species_names') if i['local_language_id']=='9'}
species={int(i['id']):i['identifier'] for i in read('pokemon_species')}
dex={}
for p in read('pokemon'):
 n=int(p['species_id']);i=int(p['id']);name=names.get(n)
 if not name or not asset(i):continue
 entry=dex.setdefault(key(name),[0,0,{}])
 pair=[asset(i),asset(i,True)]
 if p['is_default']=='1':
  assert i==n, f'Default sprite ID must match the national dex number: {name}'
  entry[:2]=pair
 slug=species[n]
 suffix=p['identifier'][len(slug)+1:] if p['identifier'].startswith(slug+'-') else ''
 if suffix:entry[2][key(suffix)]=pair
# These currently used GO form labels differ from the upstream artwork slugs.
for species,aliases in {
 'necrozma':{'duskmane':'dusk','dawnwings':'dawn'},
 'zacian':{'crownedsword':'crowned','hero':'normal'},
 'zamazenta':{'crownedshield':'crowned','hero':'normal'},
 'giratina':{'altered':'altered','origin':'origin'},
}.items():
 root=dex[species]
 for alias,form in aliases.items():root[2][alias]=root[:2] if form=='normal' else root[2][form]
for n,entry in dex.items():
 forms=entry[2]
 for alias,canonical in [('alolan','alola'),('galarian','galar'),('hisuian','hisui'),('paldean','paldea'),('gigantamax','gmax')]:
  if canonical in forms:forms[alias]=forms[canonical]
 if not forms:entry.pop()
print('// Generated English species/variety asset index; pinned sources in README.md.\n(function(root){\n const entries={')
for i,(name,entry) in enumerate(sorted(dex.items())):print(' '+json.dumps(name)+':'+json.dumps(entry,separators=(',',':'))+',')
print(' };\n if(typeof module==="object"&&module.exports)module.exports=entries;else root.PokemonArtworkIndex=entries;\n})(globalThis);')
