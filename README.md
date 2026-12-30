# PokéTale

A RisuAI plugin for Pokémon battles inside chat. The interface and battle text support Korean and English.

## Install

Import [`dist/poke-battle.js`](dist/poke-battle.js) in RisuAI's plugin settings. A RisuAI version supporting plugin API 3.0 is required. Grant the requested permissions and open the PokéTale settings to select the bots it runs for.

Version 0.0.8 requests RisuAI's request-replacement permission to refresh party and bag information immediately before sending a regenerated reply. RisuAI asks again every three days and when the version changes. Declining keeps the previous behavior.

After installing this file once, future versions can be installed with RisuAI's plugin update control. Updates are downloaded from this repository's main branch.

Some battle animation images and sounds are bundled with the plugin. Other images and sounds are loaded at runtime from PokeRogue assets and PokéAPI Pokémon, badge and item sprites on `raw.githubusercontent.com`, and from `play.pokemonshowdown.com`. The region maps of the Travel tab are downloaded once from `poke-region-maps.pages.dev` when the Travel tab is first opened; they are their author's own work and are not covered by this project's license (see section 2 of [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)). The plugin has no server of its own.

## Version 1.0.0

The first full release. Adds region maps to the Travel tab: see where you are and where you have been, and travel by foot, Surf, Fly, ship and more across 12 areas from Kanto to Paldea. Bots without a status window can use the maps too, once you pick a starting location. A road the story has already opened can be marked as done. Adds a Prompt Caching setting: Save Context (the default) works as before, and Keep Cache leaves sent battle and action logs in place so the prompt cache can be reused. Korean interface text has been polished. The maps are contributed by marv435624q and are downloaded once, when the Travel tab is first opened.

## Version 0.1.6

My Look now lets you take a sprite off your front or ball-throw picture without deleting it, and remove sprites straight from the list. Tall ball-throw sprites stand like the game's own trainers, so the opponent's HP box no longer covers their face or hand. Also adds a skill for AI assistants that turns one character picture into sprite packs.

## Version 0.1.5

Wild encounters now follow each game's own tables, places without wild Pokémon in the games no longer show a wild card, and each chat can set how many times a wild area can be explored. Adds My Look: your front and ball-throw pictures in one place, with your own animated sprites from a ZIP. The party order you set now decides who goes out first. Fixes saved battles offering Poké Balls you no longer have, and the Summary format crediting an ally's Pokémon to you in raids. Some changes apply only to new messages.

## Version 0.1.4

Reworks the battle AI: easy is a little sharper, and on the highest difficulty bosses and elites look two turns ahead. Adds three opponent ranks (normal, elite and boss) with wild alphas as elites, a new Key send format, first-person sending, 229 Showdown trainer pictures, costume Pikachu, and wild Ogerpon and Terapagos battles. Fixes new rules not applying in chats whose first messages were deleted, and rare save slot and game record cases. Some changes apply only to new records.

## Version 0.1.3

Adds Tera Raid battles, Titan battles with a partner, wild Tera Pokémon, Tera Raid crystals in wild areas, Max Raid den rewards, the Switch and Set battle styles and Bag descriptions for every item. Gimmicks written in the story are used by anyone. Fixes save slots going back after a battle and keeps the game record when messages are deleted. Some changes apply only to new records.

## Version 0.1.2

Fixes slowdowns in chats of other bots, lets the story choose Mega Evolution, Z-Moves, Terastallization and Dynamax for trainers, follows the opponent level setting in wild areas and fishing, and sends panel actions with the next request. Some changes apply only to new records.

## Version 0.1.1

Adds wild areas with game encounter tables, Max Raid battles, a fishing minigame, save slots, a wallet and prize money in chats of other bots, opponent level and difficulty settings, and Champions stat points. Battle settings are now per chat; some changes apply only to new records.

Before reverting to 0.1.0, finish any active battle, especially Max Raid battles.

## Version 0.1.0

Adds Z-Moves, Ultra Burst, Dynamax and Gigantamax, generation 1-9 battle rules, regional machine discs and game-specific shop stock and prices.

Before reverting to 0.0.9, finish any active battle. Battles using automatic or numbered generation rules, or Dynamax on either side, cannot be resumed in 0.0.9.

## Device preferences and cry packs

Panel preferences are stored on this device through RisuAI's safe local storage. Cry packs are stored on this device through RisuAI's local plugin storage; neither stores story or chat state. If device storage is unavailable, preferences use the shared settings and imported cry packs remain available for the current page only.

To use a cry pack, download a ZIP from [The Sounds Resource — PokéPark 2](https://sounds.spriters-resource.com/wii/pokepark2wondersbeyond) yourself and import it under Settings > Sound. Matching scenes use the pack's voice clips instead of the normal cry. Cry-pack audio files are not included with this plugin.

## Build

Requirements: Node.js 24 or later, npm and Git. On Windows, run from the project root:

```powershell
powershell -ExecutionPolicy Bypass -File tools/fetch-vendor.ps1
npm run build
```

On Linux or macOS:

```sh
bash tools/fetch-vendor.sh
npm run build
```

The fetch script prepares the pinned upstream sources and installs dependencies. The build generates the required data and writes `dist/poke-battle.js`. To install only this project's locked dependencies after vendor sources are present, use `npm ci`.

Regenerating changed font subsets requires Python with `fonttools` and `brotli`. Normal builds use the included subsets when the required characters have not changed.

## License and credits

This project is licensed under **GNU Affero General Public License v3.0 only (AGPL-3.0-only)**; see [LICENSE](LICENSE). Third-party code, data, fonts and runtime assets retain their applicable licenses. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and [PokeRogue adaptation notices](view/LICENSE-NOTE.md).

Pokémon and Pokémon character names are trademarks of Nintendo. Pokémon © Nintendo, Creatures Inc., GAME FREAK inc. This is an unofficial fan project and is not affiliated with or endorsed by those companies, The Pokémon Company, Pokémon Showdown or PokeRogue.
