# PokéCommand

An installable, offline-capable Pokémon GO companion PWA.

## Features
- Dashboard with explicitly dated November 2026 event snapshot (not live).
- Shiny hunt counters, history, undo and editable totals. Shadow Tornadus starts at 9 raids / 1 shiny.
- Editable Pokémon collection with IVs, moves, Candy and Max Move fields.
- Preliminary raid team suggestions. These are not battle simulations.
- Community meetup planning.
- Local storage and JSON export/restore.
- Local Pokémon GO appraisal video scanning with a review step before import.

## Publish
In GitHub Settings → Pages, select Deploy from a branch → main → /(root) → Save. Open https://tristramlal.github.io/pokecommand/ in iPhone Safari and use Share → Add to Home Screen.

## Privacy
Collections and original recordings stay on the device. The importer can send anonymised recognition diagnostics; it does not upload videos or captured frames. Export backups regularly. Clearing website data can erase local records. The live and beta collections are stored separately.

This is an independent fan-made utility and is not affiliated with Niantic or The Pokémon Company.

### Collection reference artwork

Uploaded appraisal photos always take precedence. For entries without a photo, the app can display reference art for supported species and forms, including shiny variants where available. Unknown forms use a placeholder rather than a different form's image. Reference art isn't part of the collection backup. Images are linked from the [PokéAPI sprites repository](https://github.com/PokeAPI/sprites); Pokémon artwork belongs to its respective rights holders.

The index was generated with `python scripts/build-pokemon-art-index.py <source-directory> >pokemon-art-index.js`. The source directory contains `pokemon.csv`, `pokemon_species.csv`, and `pokemon_species_names.csv` from [PokéAPI data at 5787c890](https://github.com/PokeAPI/pokeapi/tree/5787c890a4d0650e4c624bf1d17e5e7286b4500c/data/v2/csv), and GitHub recursive tree responses saved as `official-artwork.json` and `home.json` for the corresponding directories at [sprites commit d7b009d9](https://github.com/PokeAPI/sprites/tree/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites/pokemon/other).

### Pokémon GO Pokédex reference
Open **Pokémon → Pokédex**. The catalogue is read-only and independent of the local or signed-in trainer collection. Search by species, Dex number or form; GO moves from raids and Trainer Battles are shown separately.

The versioned `pokedex-data.json` is a dated, same-origin snapshot, not an account export. For a reviewed refresh, download the public PoGoAPI JSON endpoints listed below into an input directory. Add the Lily Dex `pokedex.json` as `lily.json` and the WatWowMap form index `data/v1/forms.json` as `wat-form.json`. Review the checked-in Max roster mapping against its source; Crowned Pokémon aren't separate Dynamax catches.
Then run `python3 scripts/build-go-pokedex.py INPUT_DIR pokedex-data.json YYYY-MM-DD` and `node tests/pokedex.cjs`. Use an explicit date and update the asset query version in the two shells and service worker together.

- [PoGoAPI](https://pogoapi.net/documentation/): released_pokemon, shadow_pokemon, shiny_pokemon, pokemon_stats, pokemon_types, current_pokemon_moves, pokemon_evolutions, mega_pokemon, fast_moves, charged_moves, pvp_fast_moves, pvp_charged_moves, type_effectiveness and cp_multiplier.
- [Lily Dex](https://github.com/mknepprath/lily-dex-api) and [WatWowMap](https://github.com/WatWowMap/pogo-data-api): species metadata, game-data form names and costume asset references. A sprite or Game Master entry is not proof a form is obtainable.
- [Godex Max roster](https://godex.site/maxdex): Max availability reference. Official Pokémon GO announcements are attached to the reviewed signature and other special-form entries.
