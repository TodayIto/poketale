<p align="center">
  <img src="docs/images/poketale.png" alt="PokéTale  |  Pokémon battles in RisuAI" width="860">
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="PokéTale 1.0.0" src="https://img.shields.io/badge/Pok%C3%A9Tale-1.0.0-df334b"></a>
  <img alt="RisuAI Plugin API 3.0" src="https://img.shields.io/badge/RisuAI-API%203.0-1b65bd">
  <a href="LICENSE"><img alt="AGPL-3.0-only" src="https://img.shields.io/badge/License-AGPL--3.0--only-19365d"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

**PokéTale** lets you catch, train and battle Pokémon in RisuAI chats. Pick your next stop on the map and send your travels and battle results back to the story. Play in English or Korean.

**[Download](https://github.com/TodayIto/poketale/releases/latest/download/poke-battle.js)** · [Player guide](docs/guide.md) · [Changelog](CHANGELOG.md)

## Install and update

1. Save [poke-battle.js](https://github.com/TodayIto/poketale/releases/latest/download/poke-battle.js). Use a version of RisuAI that supports plugin API 3.0.
2. In RisuAI, open **Settings → Plugins**, choose **Import** and select the file.
3. Open a chat. PokéTale starts automatically for bots with **Poké**, **Pokemon** or **포켓몬** in their names. For other bots, open **PokéTale → Bot** from the chat input menu and enable **Use with This Bot**.

When a new version is available, select the update button next to PokéTale in **Settings → Plugins**.

[Continue an existing adventure](docs/guide.md#start-playing) · [Story and caching](docs/guide.md#story-and-caching)

## From Pallet Town to Viridian City

<p>
  <img src="docs/images/kanto-en.png" alt="A red pin on Kanto Route 1 between Pallet Town and Viridian City" width="860">
</p>

Open **Travel → Map &amp; Journey** to find your red pin. On Route 1, choose **Viridian City → Travel → On foot** to head north into town.

Explore 12 areas, from Kanto to Paldea and Kitakami. Surf across water or Fly back to a town you’ve visited. [Find your way on the map](docs/guide.md#find-your-way-on-the-map)

## From chat to battle

![A wild Mankey encounter in tall grass and a Double Battle with Pikachu and Gyarados](docs/images/battle.png)

Choose **Start battle** on the card below a reply. Pick a move, switch Pokémon or throw a Poké Ball at a wild Pokémon. After the battle, choose **Send to the story** to bring the outcome back into chat.

- **[Explore and fish](docs/guide.md#explore-and-raid)** — Search for a particular species in a Wild Area or cast a line by the water.
- **[Set the rules](docs/guide.md#choose-battle-settings)** — Choose a generation and adjust team difficulty, opponent levels and battle AI separately.

![Pikachu enjoying a snack in Pokémon-Amie and a team facing Gigantamax Gengar](docs/images/amie-raid.png)

- **[Raise your Pokémon](docs/guide.md#raise-your-pokémon)** — Pet your partners in Pokémon-Amie and train individual stats with punching bags.
- **[Join a raid](docs/guide.md#explore-and-raid)** — Take on a Max Raid Battle in a Galar den or challenge a Terastallized Pokémon at a Tera Raid Crystal in Paldea.
- **[Customize your trainer](docs/guide.md#change-your-trainer-and-sound)** — Use the [persona skill](skills/poketale-persona/) to make a trainer portrait and a throwing animation from one character picture.

## Contribute

[Report a bug](https://github.com/TodayIto/poketale/issues/new) with the steps that led to it and your plugin version. See [Contributing](CONTRIBUTING.md) for build instructions and pull requests.

### Special Thanks

Thank you to [marv435624q](https://github.com/TodayIto/poketale/pull/109) for mapping all 12 areas and documenting the routes between towns and the requirements for each journey.

Thanks to the [contributors](https://github.com/TodayIto/poketale/graphs/contributors) who brought in battle rules from different generations, added raids and improved battle performance and animations. Thanks to everyone who played early builds and helped track down bugs.

## License and credits

PokéTale’s code, including map display and routing, is licensed under [AGPL-3.0-only](LICENSE). Third-party code, data, fonts, artwork and audio retain their own terms.

**[Map terms](https://poke-region-maps.pages.dev/)** — Separate terms apply to marv435624q’s map artwork, icons and location and route data. You may share screenshots and recordings of gameplay.

You need [prior written approval](https://github.com/marv435624q/poke-region-maps/issues) to modify or redistribute the map assets or use them in another project. This includes distributing a fork of PokéTale that uses those assets.

[Third-party notices](THIRD-PARTY-NOTICES.md) · [PokeRogue adaptations](view/LICENSE-NOTE.md) · [Image credits](docs/images/README.md)

This unofficial fan project is not affiliated with or endorsed by Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, Pokémon Showdown or PokeRogue. Pokémon and Pokémon character names are trademarks of Nintendo.

Pokémon © Nintendo, Creatures Inc., GAME FREAK inc.
