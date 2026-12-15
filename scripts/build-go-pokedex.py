#!/usr/bin/env python3
"""Build the offline GO reference from reviewed source downloads. No account data."""
import collections, datetime, json, pathlib, re, sys, unicodedata
D = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(sys.argv[2])
DAY = datetime.date.fromisoformat(sys.argv[3]).isoformat()
def read(stem):
    return json.loads((D / (stem + ".json")).read_text())
def token(value):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', value.replace('♀','f').replace('♂','m')).lower())
def label(value):
    name = value.replace('_', ' ').strip().title()
    return re.sub(r"\b(Xxs|Xxl|Xl|Xs|Apex|Go)\b", lambda x: x[0].upper() if x[0]!='Apex' else x[0], name)
def put_unique(rows, key, description):
    index={}
    for r in rows:
        k=key(r)
        assert k not in index, (description,k)
        index[k]=r
    return index
def key(r):
    return (r['pokemon_id'],token(r['form']))
released=read('released_pokemon')
shadow=read('shadow_pokemon')
shiny=read('shiny_pokemon')
stats=put_unique(read('pokemon_stats'),key,'stats')
types=put_unique(read('pokemon_types'),key,'types')
moves=put_unique(read('current_pokemon_moves'),key,'moves')
evo=put_unique(read('pokemon_evolutions'),key,'evolutions')
lily=put_unique(read('lily'),lambda r:r['dexNr'],'species metadata')
game_meta=read('wat-form')
mega=read('mega_pokemon')
assert len(released)>900 and len(stats)>1300 and stats.keys()==types.keys()==moves.keys()
type_table=read('type_effectiveness')
assert len(type_table)==18 and all(set(v)==set(type_table) for v in type_table.values())
assert type_table['Ghost']['Normal']==0.390625 and type_table['Fire']['Grass']==1.6
cp={str(int(v['level'])):v['multiplier'] for v in read('cp_multiplier') if v['level'] in (20,25,40)}
assert len(cp)==3
entries=collections.defaultdict(dict)
for (n,f), stat in stats.items():
    m=moves[n,f]
    raw=stat['form']
    entries[n][f]={'f':raw,'t':types[n,f]['type'],'b':[stat['base_attack'],stat['base_defense'],stat['base_stamina']],
                   'm':[m[k] for k in ('fast_moves','charged_moves','elite_fast_moves','elite_charged_moves')]}
    if (n,f) in evo:
        entries[n][f]['e']=[[v['pokemon_id'],v['form'],v.get('candy_required'),v.get('item_required')]
                           for v in evo[n,f]['evolutions']]
assert all(len(a['t']) in (1,2) and all(t in type_table for t in a['t']) for forms in entries.values() for a in forms.values())
movebook={}
def add_moves(mode,category,rows):
    by_name=collections.defaultdict(list)
    for v in rows: by_name[v['name']].append(v)
    for name, versions in by_name.items():
        # A GO move name can represent several internal variants. Prefer the
        # unsuffixed entry for Shadow/Purified plus moves; never guess a type.
        vs=sorted(versions,key=lambda v:v['move_id'])
        v=vs[0]
        k=category+':'+name
        known=movebook.setdefault(k,{'t':v['type'] if len({j['type'] for j in vs})==1 else ''})
        if name in ('Hidden Power','Weather Ball','Aura Wheel Electric'):known['t']=''
        if len({j['type'] for j in vs})>1:known['ambiguous']=True
        known[mode]=[v['power'],v['energy_delta'],v.get('duration',v.get('turn_duration'))]
        if mode=='p' and v.get('buffs'):known[mode].append(v['buffs'])
for mode,prefix in [('r',''),('p','pvp_')]:
    for category in ('fast','charged'):
        add_moves(mode,category,read(prefix+category+'_moves'))
notes={
    (646,'black'):('Black Kyurem','Fusion','Freeze Shock','Fuse with Zekrom. Glaciate becomes Freeze Shock; this is not an Elite TM option on the fused form.','https://pokemongo.com/news/kyurem-fusion-raid-day-2026'),
    (646,'white'):('White Kyurem','Fusion','Ice Burn','Fuse with Reshiram. Glaciate becomes Ice Burn; this is not an Elite TM option on the fused form.','https://pokemongo.com/news/kyurem-fusion-raid-day-2026'),
    (800,'duskmane'):('Dusk Mane','Fusion','Sunsteel Strike','Fuse with Solgaleo to gain Sunsteel Strike.','https://pokemongo.com/news/dusk-mane-dawn-wings-necrozma-fusion'),
    (800,'dawnwings'):('Dawn Wings','Fusion','Moongeist Beam','Fuse with Lunala to gain Moongeist Beam.','https://pokemongo.com/news/dusk-mane-dawn-wings-necrozma-fusion'),
    (888,'crownedsword'):('Crowned Sword','Crowned','Behemoth Blade','Transform Zacian using Crowned Sword Energy. Iron Head becomes Behemoth Blade. This form can also join Max Battles.','https://pokemongo.com/news/crowned-energy-resource-zacian-zamazenta'),
    (889,'crownedshield'):('Crowned Shield','Crowned','Behemoth Bash','Transform Zamazenta using Crowned Shield Energy. Iron Head becomes Behemoth Bash. This form can also join Max Battles.','https://pokemongo.com/news/crowned-energy-resource-zacian-zamazenta'),
    (890,'eternamax'):('Eternamax','Max battle','', 'Max Battle boss only; this form cannot be caught. Obtainable Eternatus is a separate entry.','https://pokemongo.com/news/dynamax-trails-eternamax-eternatus-2026'),
}
known_signature={
    3:('G-Max Vine Lash', 'Grass'),6:('G-Max Wildfire','Fire'),9:('G-Max Cannonade','Water'),
    12:('G-Max Befuddle','Bug'),94:('G-Max Terror','Ghost'),99:('G-Max Foam Burst','Water'),
    131:('G-Max Resonance','Ice'),812:('G-Max Drum Solo','Grass'),815:('G-Max Fireball','Fire'),
    818:('G-Max Hydrosnipe','Water'),849:('G-Max Stun Shock','Electric'),
}
max_references={
    'starter':'https://pokemongo.com/news/go-big-dynamax',
    'finale':'https://pokemongo.com/gofestmaxfinale',
    'inteleon':'https://pokemongo.com/news/gigantamax-inteleon-max-battle-day-2026',
    'eternatus':'https://pokemongo.com/news/dynamax-trails-eternamax-eternatus-2026',
}
max_starter={1,2,3,4,5,6,7,8,9,819,820,831,832}
max_roster=json.loads(pathlib.Path(__file__).with_name('pokedex-max-roster.json').read_text())
max_by_species=collections.defaultdict(list)
for number,mode,form in max_roster['rows']:
    assert isinstance(number,int) and mode in ('DMAX','GMAX') and re.fullmatch('[a-z]*',form)
    max_by_species[number].append((mode,form))
# Fixed names/types from the Max Battle move reference. Kept outside TM pools.
known_signature.update({25:('G-Max Volt Crash','Electric'),52:('G-Max Gold Rush','Normal'),
    68:('G-Max Chi Strike','Fighting'),143:('G-Max Replenish','Normal'),569:('G-Max Malodor','Poison'),
    861:('G-Max Snooze','Dark'),884:('G-Max Depletion','Dragon')})

# The initial Max records are a curated, sourced subset. Missing Max support
# is not evidence that a Pokémon cannot have Max capability.
scheme={'normal':'Standard','hero':'Hero of Many Battles','defense':'Defense Forme',
 'drills':'Three-Segment','twosegment':'Two-Segment','threesegment':'Three-Segment',
 'dawnwings':'Dawn Wings','duskmane':'Dusk Mane','black':'Black Kyurem','white':'White Kyurem',
 'origin':'Origin Forme','altered':'Altered Forme','incarnate':'Incarnate Forme','therian':'Therian Forme',
 'paldeaaqua':'Paldean · Aqua Breed','paldeablaze':'Paldean · Blaze Breed','paldeacombat':'Paldean · Combat Breed'}
known_form_ids={
  (150,'a'),(386,'normal'),(386,'attack'),(386,'defense'),(386,'speed'),
  (487,'altered'),(487,'origin'),(483,'origin'),(484,'origin'),(720,'confined'),(720,'unbound'),
  (641,'incarnate'),(641,'therian'),(642,'incarnate'),(642,'therian'),(645,'incarnate'),(645,'therian'),
  (888,'hero'),(889,'hero'),(128,'paldeaaqua'),(128,'paldeablaze'),(128,'paldeacombat'),
  (194,'paldea'),(980,'normal'),(849,'amped'),(849,'lowkey'),
}
regions={'alola':'Alolan','galarian':'Galarian','galar':'Galarian','hisuian':'Hisuian','hisui':'Hisuian','paldea':'Paldean'}
def clean_costume(form):
    return re.sub(r'\b(Noevolve|No Evolve|Evolve)\b','',label(form)).strip()
def shape(n,f,detail,default,is_released,costume_form):
    shown=detail.pop('f')
    category='Standard' if f==default else 'Form'
    display=scheme.get(f,regions.get(f,label(shown)))
    if n==150 and f=='a':display='Armored Mewtwo'
    if n==201:display={'exclamationpoint':'!','questionmark':'?'}.get(f,shown.upper())
    status='listed' if is_released and f==default else 'unverified'
    if f in regions or f.startswith('paldea'):category='Regional'
    if f in ('male','female'):category='Appearance'
    if costume_form or re.search(r'\d{4}|costume|hat|crown|shirt|visor|winter|holiday|party|spring|summer|fall|autumn|safari|balloon',shown,re.I) and f not in ('crownedsword','crownedshield'):
        category='Costume'
        display=clean_costume(shown)
    if (n,f) in known_form_ids:status='verified'
    if n==150 and f=='a': display,category='Armored Mewtwo','Form'
    if (n,f) in notes:
        display,category,signature,note,source=notes[n,f]
        status='boss' if f=='eternamax' else 'verified'
        if signature:
            assert 'charged:'+signature in movebook
            detail['x']=signature
        detail.update({'u':source,'n':note})
    return {'id':f,'l':display,'c':category,'s':status,**detail}
species=[]
for n, forms in sorted(entries.items()):
    base_record=lily.get(n,{})
    aliases={token(x.get('formName','')):x for x in game_meta
             if x.get('proto','').startswith(str(base_record.get('id') or '\\0')+'_')}
    normal=next((f for f in ('normal','hero','incarnate','altered','confined','amped','male') if f in forms),None)
    if not normal:
        plain=[f for f in forms if not aliases.get(f,{}).get('isCostume') and not re.search(r'\d{4}',forms[f]['f'])]
        normal=next(iter(plain or forms))
    main=stats[n,normal]['pokemon_name']
    is_released=str(n) in released
    listed=sorted((shape(n,f,{**detail},normal,is_released,aliases.get(f,{}).get('isCostume'))
                   for f,detail in forms.items()),key=lambda e:(e['id']!=normal,e['s']=='unverified',e['l']))
    known_ids={v['id'] for v in listed}
    # Physical costume assets can exist before release. Include them as
    # reference-only appearance rows, never as combat data or release proof.
    for asset in base_record.get('assetForms',[]):
        costume=asset.get('costume')
        if not costume or not re.fullmatch(r'[A-Z0-9_]{1,60}',costume):continue
        style='costume'+token(costume)
        if style in known_ids or token(costume) in known_ids:continue
        image=asset.get('image','')
        if not re.fullmatch(r'https://raw\.githubusercontent\.com/pokemon-go-api/assets/main/Pokemon/pm[\w.]+\.png',image):continue
        known_ids.add(style)
        listed.append({'id':style,'l':clean_costume(costume),'c':'Costume','s':'unverified','i':image.rsplit('/',1)[1],
                       'n':'Appearance reference. This costume’s release and battle data are not verified.'})
    for m in mega:
        if m['pokemon_id']!=n:continue
        name=m['mega_name']
        tag='Primal' if name.startswith('Primal ') else 'Mega'
        slug='primal' if tag=='Primal' else 'megax' if name.endswith(' X') else 'megay' if name.endswith(' Y') else 'mega'
        # The checked-in data distinguishes the base form's shared move pool
        # from the Mega's own changed typing/stats.
        if slug in known_ids:continue
        bs=m['stats']
        detail={'id':slug,'l':name,'c':tag,'s':'unverified','t':m['type'],
                'b':[bs['base_attack'],bs['base_defense'],bs['base_stamina']],'inherit':normal,
                'n':'Uses its base form’s moves. This is a temporary transformation.',
                'energy':m.get('first_time_mega_energy_required')}
        if name in ('Mega Venusaur','Mega Charizard X','Mega Charizard Y','Mega Blastoise','Mega Gengar','Mega Rayquaza','Mega Glalie','Primal Kyogre','Primal Groudon'):
            detail['s']='verified'
        if n==384:
            detail.update({'x':'Dragon Ascent','n':'Rayquaza must know Dragon Ascent to Mega Evolve; use a Meteorite, not an Elite TM.',
                           'u':'https://pokemongo.com/news/mega-rayquaza-arrives-go-fest-2023'})
        known_ids.add(slug);listed.append(detail)
    for mode,variant in max_by_species[n]:
        parent=variant or normal
        if parent not in forms:
            print('Skipped unsupported exact Max form',n,mode,parent,file=sys.stderr)
            continue
        gmax=mode=='GMAX'
        slug=('gigantamax' if gmax else 'dynamax')+variant
        if slug in known_ids:continue
        display=('Gigantamax' if gmax else 'Dynamax')+(' · '+listed[next(i for i,v in enumerate(listed) if v['id']==parent)]['l'] if variant else '')
        item={'id':slug,'l':display,'c':'Max battle','s':'reported','inherit':parent,'u':max_roster['source'],
              'n':'Only Max-capable catches or their evolutions can Dynamax. Max Attack generally follows the type of the selected Fast Attack.'}
        if gmax:
            item['n']='Gigantamax has a fixed G-Max Move. It is not a regular Charged Attack or an Elite TM option.'
            if n in known_signature:item['g']=list(known_signature[n])
        if (not gmax and n in max_starter) or (gmax and n in {3,6,9,12,94,99,131,812,815,818,849,884}):
            item['s']='verified'
            item['u']=max_references['starter' if not gmax else 'inteleon' if n==818 else 'finale'] if n!=884 else 'https://pokemongo.com/gowildarea/global'
        known_ids.add(slug);listed.append(item)
    info={'n':n,'name':main,'released':('listed' if is_released else 'conflicting' if base_record.get('released') or max_by_species[n] else 'unverified'),
          'gen':base_record.get('generation'),'base':normal,'forms':listed}
    if str(n) in shiny:info['shiny']=True
    if str(n) in shadow:info['shadow']=True
    if base_record.get('buddyDistance'):info['buddy']=base_record['buddyDistance']
    if n==890:
        listed[0].update({'n':'Eternatus can join Max Battles. Dynamax Cannon is its signature Charged Attack; the catchable form does not become Eternamax.',
                          'u':max_references['eternatus']})
    species.append(info)
assert len(species)>990 and all(f['id'] for p in species for f in p['forms'])
assert all(len({f['id'] for f in p['forms']})==len(p['forms']) for p in species)
manifest={'version':1,'asOf':DAY,'typeTable':type_table,'cp':cp,'moves':movebook,'species':species}
OUT.write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'))+'\n')
print(f'{len(species)} species; {sum(p["released"]=="listed" for p in species)} released-source species; {sum(len(p["forms"]) for p in species)} form records; {OUT.stat().st_size} bytes')
