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
