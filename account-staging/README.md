# PokéCommand full-app account staging

Synthetic data only. This isolated Worker is not the pilot, the live Pages app, or the collection-backup Worker. It does not migrate any of them. The staging app starts empty, keeps drafts in page memory, and persists a test snapshot per signed-in trainer only after **Save test snapshot**. Snapshots include collection records, trainer profile, hunt history, saved raid teams, and associated test photo bytes. The whole request is capped at 1 MiB. If originals do not fit, staging resizes large test photos on-device before uploading. It never silently omits a photo. If all records and usable images still do not fit, the entire save fails. This processing does not alter the original image or anything in the live app.

## Local checks

Use Node 22.13+ and, for the browser check, Python Playwright with Chromium.
```sh
node account-staging/build.mjs
node --test account-staging/worker.test.mjs
python account-staging/browser-test.py
npx --yes wrangler@4.171.1 deploy --dry-run --config account-staging/wrangler.toml
```

The build derives the staging shell from the existing checked-out live app code without modifying it. It deliberately leaves out the PWA service worker, the live portable-backup controls, live encrypted backup and automatic scanner reporting. Test photo rendering, account switching in the same browser, late image writes, and offline Back before expanding access. This is not an assertion that the installed iPhone app or real backup migration works.

### Signed-in canary: save while an app update is offered

After building the account canary, run `python account-staging/account-save-update-race-browser-test.py` using the local Playwright setup. Set `PC_CARD_WEBKIT=1` to run the WebKit variant. The fixture uses an isolated, in-memory account store and generated users. It holds a collection save while an update is offered, then commits the save but drops the reply. Both states must block reload. A clean device on the same account sees exactly one saved entry; the other account stays empty. Set `PC_SAVE_RACE_PHOTO=1` to hold the final publication of a generated appraisal image instead; the other device must see the same original image bytes exactly once.

Run `python account-staging/raid-reconnect-browser-test.py` with the same browser setup to verify raid-feed recovery after a dropped connection. The fixture checks that reconnect refreshes the open schedule without clearing search, filters or keyboard focus, does not interrupt Build Team, and never writes account data.

Run `python account-staging/news-week-browser-test.py` to check Brisbane event filtering from other device time zones. Run `python account-staging/weekend-popup-account-browser-test.py` to check reopen, the daily hide choice, manual replay, and expiry on the signed-in install route. Both use generated events and accounts; neither uses the live feed or writes collection data.

## Invite-only Cloudflare deployment

Deploy as a **new** Worker named `pokecommand-full-staging`, not by modifying either existing Worker. Use the `account-staging` branch, repository root, no build directory, and deploy command:
```sh
node account-staging/build.mjs && npx --yes wrangler@4.171.1 deploy --config account-staging/wrangler.toml
```

Enable Cloudflare Access for **all traffic** on this Worker only. Allow only exact tester emails in the Access policy. Choose email one-time PIN and any other intended provider under the application's Authentication settings, not as separate policy Include rules. Do not add Everyone, Bypass or a Login Methods Include. Add Runtime variables `STAGING_ORIGIN` (the exact Worker HTTPS origin with no trailing slash) and `STAGING_ACCESS_AUD` (this new Access application's audience). Do not reuse the pilot audience. Preview URLs stay disabled. The Worker fails closed until configuration is complete. Use no real collections in hosted staging.

## Future staging updates

Under this Worker's **Settings → Builds → Branch control**, set its production branch to `account-staging` and leave preview builds disabled. This deploys only the staging Worker; GitHub Pages and the two earlier Workers are separate. For each build, verify the log checked out the intended staging SHA before retesting. A draft rejected by the old size limit was not saved; reopen the updated staging app and add a new test entry before saving again.

## Generated backup rehearsal

Both backup panels point to the built-in samples or the separate large rehearsal. Staging does not offer collection backup file pickers or downloads.

**Preview sample backup** uses only the built-in fixture, with one Pokémon, appraisal-style PNG, completed hunt and named raid lineup. No upload picker or real-data restore is enabled. Save existing staging drafts first. Preview is read-only; **Add sample items** writes the reviewed revision once, without replacing saved records or changing existing photo bytes. If the combined data exceeds 1 MiB, no items are added. Reload to verify the photo and references, then preview again to check that there is nothing new to add. Trainer profiles and community data are deliberately not copied.


**Preview 42-photo sample** tests a scan-sized generated batch with a completed hunt and a six-member raid team. It uses the same add-only preview and revision-checked atomic save. Staging enforces a 1 MiB snapshot limit; the initial page loads photo metadata only. Photo bytes are requested as needed under the signed-in account and saved revision. If a synthetic snapshot still exceeds the limit, the existing snapshot remains intact. This is not a real backup upload or migration path.


**Preview mixed photo sample** uses five synthetic raster files, not personal photos. It rehearses PNG with no MIME, a JPEG alias, WebP, AVIF and HEIC. Staging preserves the original bytes and MIME, and only serves a recognised raster content type. Files with unknown or inconsistent headers stop the entire rehearsal at preview. An unsupported browser can retain a HEIC original without displaying it; verify iPhone display separately. A passing sample does not enable real backup import or migration.

**Large backup rehearsal** is an invite-only, separate synthetic storage exercise.
It uses the same staging Access sign-in, but never writes to the normal staging
snapshot, existing backup vaults or the live app. It accepts only the built-in
24 MiB sample with 48 generated HEIC appraisals, a completed hunt and a raid team
(no user files). Pause and reopen to resume verified pieces, then explicitly
publish. An incomplete or stale batch cannot replace a saved sample. The
rehearsal uses a separate SQLite Durable Object binding; no existing namespace
or data format is migrated. Authenticated browser fixtures test both storage
surfaces and trainer isolation. This is not a real backup migration path.

**Try read-only destination preview** is separate from the import rehearsal.
It compares a generated portable v2 backup to one of two fictional destinations.
The counts distinguish entries already present, ID conflicts and possible
repeat scans without removing matching entries. The dialog has no file input
or write control and clears when the page is covered or the session ends.

**Compare your backup (read only)** opens a separate authenticated page for
the user to compare a local backup against the saved private staging account.
The page captures a revision once and carries only salted comparison hashes,
not account records or media. The source picker works entirely in memory.
The page blocks browser connections and form submissions, has no upload or
import feature, and clears when navigated away from. This is not a migration
or a guarantee that a saved revision is still current.

### Large backup import lab

`/import-lab/` is a private, generated-only import-and-edit test, separate from both the regular staging collection and the original 24 MiB rehearsal. It transfers a fixed 47-Pokémon / 44-HEIC batch, a hunt and a team; only exact generated chunks may be written. Publish after all parts verify. The built-in **Rename sample hunt** action changes only metadata at the reviewed revision and permits an exact retry when the first response is lost. No file picker, arbitrary record edits, live collection access, or real backup transfer is provided.

To run the mobile and desktop lab checks locally, build staging, then run `python account-staging/import-lab-browser-test.py` in the local Playwright test environment.

### Private staging importer (off by default)

`/private-import/` is independently gated by `STAGING_IMPORT_ENABLED=true` and one exact `STAGING_IMPORT_EMAIL` on the invite-only full-staging Worker. Leave that flag unset by default. Set it to `preview` with the exact approved email to allow review only; preparation and publication are blocked by the Worker in that mode. Enable writes separately only when approved. For local dummy-data testing, use `node account-staging/build.mjs` then `python account-staging/importer-browser-test.py`; the harness enables the flag only on its loopback instance.

The file chooser accepts portable backups and legacy records-only JSON. The preview sends records and photo hashes without persisting them. Explicit preparation sends only planned original photo bytes to a pending batch; a separate confirmation publishes all additions at the reviewed account revision, or none. Conflicting and unresolved linked records remain untouched. Trainer profile and meetups are out of scope. Pending uploads expire after one hour, are never published automatically, and expired pieces are cleaned by a storage alarm or the next preparation. No production deployment, actual account use, or backup upload is part of development. After an import, ordinary record edits retain saved photos. The staging editor can attach or replace an appraisal, but not silently detach one.


### Saving and backing up appraisals after import

Use **Add Pokémon** or **Edit Pokémon** in the imported staging collection. An appraisal is optional; choose a file to attach or replace one, save the editor draft, then choose **Save test snapshot**. Existing unrelated originals are retained. The Worker checks the current revision, validates each original and atomically publishes the photo and record changes. A failed upload leaves the previous revision intact; retry from the same tab. Photo bounds are 8 MiB each and 24 MiB across the saved collection. No photo is re-encoded on this path. Backup-import saving remains a separate preview-only gate.

After saving, choose **Prepare staging backup** and then **Download staging JSON**. It exports the saved staging revision, including original appraisal bytes, Pokémon, hunts and raid teams. It is a manual download, not an automatic backup; the trainer profile is separate and meetups are not restored by the importer. The local browser harness exercises attachment, replacement, interruption, lost-response retry, reload and a clean-account recovery of all photo bytes.
