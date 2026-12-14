"""Draft-only test: actual Beta download against the verified staging parser."""
import base64, json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from tempfile import TemporaryDirectory

site = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
origin = f'http://127.0.0.1:{site.server_port}'
Thread(target=site.serve_forever, daemon=True).start()
records = {'version': 1, 'trainer': 'Legacy name', 'pokemon': [{'id': 'fixture-mon', 'name': 'Eevee', 'dexNumber': 133}],
           'hunts': [{'id': 'fixture-hunt', 'name': 'Sample hunt'}],
           'community': [{'id': 'fixture-meetup', 'name': 'Sample meetup', 'date': '2027-01-02T14:00',
                          'place': 'Sample park', 'notes': ''}]}
profile = {'version': 1, 'name': 'Sample Beta Trainer', 'level': 41}
other_profile = {'version': 1, 'name': 'Other app copy', 'level': 55}
data = {'pokecommand-beta:data:v1': records, 'pokecommand-beta:trainer-profile:v1': profile,
        'pokecommand:trainer-profile:v1': other_profile}
png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAIAAAUAAYaFO2kAAAAASUVORK5CYII=')

try:
    with sync_playwright() as pw, TemporaryDirectory() as scratch:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 320, 'height': 820}, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.route('https://**', lambda route: route.abort())
        page.add_init_script('for (const [key,value] of Object.entries(' + json.dumps(data) + ')) localStorage.setItem(key,JSON.stringify(value))')
        page.goto(origin+'/beta/')
        expect(page.locator('#appVersionBadge')).to_contain_text('0.13.0-beta.150')
        page.evaluate("(bytes)=>savePokemonPhoto('fixture-mon',new Blob([new Uint8Array(bytes)],{type:'image/png'}))", list(png))
        page.get_by_role('button', name='Pokémon', exact=True).click()
        page.get_by_role('button', name='Backup & recovery', exact=True).click()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        # Compare against the actual saved collection after app startup, not a
        # pre-startup fixture which may be normalized by existing app code.
        saved = page.evaluate("JSON.parse(localStorage.getItem('pokecommand-beta:data:v1'))")
        for bucket in ['pokemon', 'hunts', 'community']:
            assert [r['id'] for r in saved[bucket]] == [r['id'] for r in records[bucket]], saved
        for with_photos in [True, False]:
            label = 'Prepare backup with photos and teams' if with_photos else 'Prepare backup with teams, no photos'
            button = page.get_by_role('button', name=label, exact=True)
            button.click()
            link = page.get_by_role('link', name='Download collection backup')
            expect(link).to_be_visible()
            with page.expect_download() as event:
                link.click()
            path = Path(scratch) / ('with-photo.json' if with_photos else 'without-photo.json')
            event.value.save_as(path)
            body = json.loads(path.read_bytes())
            assert body['stagingProfile'] == profile
            assert body['records'] == saved, (body['records'], saved)
            assert [base64.b64decode(photo['data']) for photo in body['photos']] == ([png] if with_photos else [])
            subprocess.run(['node', '--input-type=module', '-e', '''
                import assert from 'node:assert/strict';
                import {readFile} from 'node:fs/promises';
                import Backup from './staging-baseline/collection-backup.js';
                import {planImport} from './staging-baseline/account-staging/importer/plan.mjs';
                const file=new Blob([await readFile(process.argv[1])]);
                const parsed=await Backup.preview(file);
                const plan=planImport({collection:null,profile:null,teams:[],photos:[]},[],
                  {records:parsed.records,teams:parsed.teams,photos:[],profile:parsed.stagingProfile,recoverProfileAndMeetups:true});
                assert.equal(plan.next.profile.name,'Sample Beta Trainer');
                assert.equal(plan.next.profile.level,41);
                assert.equal(plan.counts.added.community,1);
              ''', str(path)], check=True)
        assert page.evaluate("JSON.parse(localStorage.getItem('pokecommand-beta:data:v1'))") == saved
        assert page.evaluate("JSON.parse(localStorage.getItem('pokecommand:trainer-profile:v1'))") == other_profile
        browser.close()
    print('PASS: mobile Beta downloads preserve saved profile, photo bytes and records; staging accepts the profile')
finally:
    site.shutdown()
