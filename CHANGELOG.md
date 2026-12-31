# Changelog

Version links open the corresponding public commits. Dates are in UTC.

## [1.0.1](https://github.com/TodayIto/poketale/commit/44f651b4b10efc2c8a75298517c486387586f462) — 2026-12-31

- Reduced peak memory use in long chats and chats with many Pokémon. In a simulated RisuAI session on desktop Chromium, opening a 4,000-message chat took 570 MB (down from 1,312 MB). Opening a chat with 100 Pokémon took 500 MB (down from 1,426 MB).
- Fixed a memory leak when switching panels. **Summary**, **Pokémon-Amie** and other screens opened from the panel now follow your **Quality** setting.
- In single battles against trainers, you can change **Battle style** (**Set** or **Switch**) after the battle card appears. The setting takes effect when you start the battle or choose **Retry**. Battles in progress keep their original setting.
- Map images now load into memory when you open each map. If an image fails to load, reopening the map triggers another attempt. The error message and **Try again** button remain available after repeated download failures.
- Fixed an issue that could record the wrong generation for a Pokémon encounter after you turned off the map. In chats with the map enabled, the next save also corrects affected records.

**Upgrading from 1.0.0** — Keep playing with your existing saves. Chats saved in 1.0.1 still open in 1.0.0. The plugin file is about 0.5 MB larger than in 1.0.0.

## [1.0.0](https://github.com/TodayIto/poketale/commit/07dab84b4f8fb2b1ddc5af60b4d764e0b9ba87b7) — 2026-12-30

- **Travel → Map &amp; Journey** shows your position and the places you’ve visited across 12 areas, including the Sevii Islands, Kitakami and Blueberry Academy. Choose a destination to see how to reach it. Walk, Surf, Fly or take a ship, then continue the trip in chat.
- On bots without a status window, choose a starting point on the map. If a road is blocked, select the destination to see why. Use **Mark as done** for an obstacle you’ve already cleared in the story.
- **Story → Prompt Caching** lets you keep battle and action logs in the prompt for cache reuse. **Save Context** stays on by default. Rematch details now appear at the end of the prompt so changes leave the earlier text intact.
- Revised Korean battle messages, menu labels and help text.

**Upgrading from 0.1.6** — Keep playing with your existing saves. The first time you open Travel, PokéTale downloads about 4.4 MB of maps to your device. Thanks to [marv435624q](https://github.com/TodayIto/poketale/pull/109) for the maps and travel data.

## [0.1.6](https://github.com/TodayIto/poketale/commit/b537a59464255285431b0b4841e93aee042281ee) — 2026-12-28

- In **My Look**, you can unequip a front or throwing sprite without deleting it, or delete it directly from the list.
- Adjusted tall throwing sprites so the opponent’s HP panel no longer covers the trainer’s face or hand.
- Added a [persona skill](skills/poketale-persona/) for AI assistants to turn a character image into trainer sprite packs.

## [0.1.5](https://github.com/TodayIto/poketale/commit/f3c5c4f40ffee6c5a7dd0f3d4531642927cbf279) — 2026-12-26

- Wild encounters now use each game’s encounter tables. Locations with no wild Pokémon no longer show a wild area card. Set the exploration limit for each chat.
- Added **My Look** to manage the trainer’s front view and throwing animation, including custom sprites imported from a ZIP file.
- Party order now determines which Pokémon enter battle first.
- Fixed saved battles offering Poké Balls you no longer had. Raid summaries now identify which Pokémon belong to your allies.

Some changes apply only to new messages.

## [0.1.4](https://github.com/TodayIto/poketale/commit/22bf212bd7effca0888ec41b7e642a5c7e8ce50a) — 2026-12-17

- Reworked battle AI. Easy opponents make better decisions. At the highest setting, elite and boss opponents can plan two turns ahead in singles.
- Added three opponent ranks (normal, elite and boss). Wild alpha Pokémon count as elite opponents.
- Added **Highlights** to send key moments from a battle and an option to narrate in the first person. The previous **Key** format became **Full**. Saved **Log** settings also switch to **Full**.
- Added 229 trainer portraits from Pokémon Showdown, costumed Pikachu and special encounters with wild Ogerpon and Terapagos.
- Fixed new rules failing to take effect after early chat messages were deleted. Also fixed several issues with save slots and game records.

Some changes apply only to new records.

## [0.1.3](https://github.com/TodayIto/poketale/commit/6c6cf440ab29588a584fefbd5629021759234bab) — 2026-12-13

- Added Tera Raid Battles, Tera Raid crystals in wild areas, wild Tera Pokémon, Titan battles with a partner and rewards from Max Raid dens.
- Added **Switch** and **Set** battle styles and descriptions for every item in the Bag.
- Any trainer can now use a battle mechanic specified in the story.
- Fixed save slots reverting to an earlier state after battle. Deleting messages now preserves the game record.

Some changes apply only to new records.

## [0.1.2](https://github.com/TodayIto/poketale/commit/9ec8652ba69e0cdfceb8cc41a3cb2888b1e1dc6e) — 2026-12-03

- The story can now specify Mega Evolution, Z-Moves, Terastallization or Dynamax for opposing trainers.
- Wild exploration and fishing now respect the **Opponent Level** setting. The next chat request now includes actions taken in the panel.
- Fixed slowdowns in chats with other bots.

Some changes apply only to new records.

## [0.1.1](https://github.com/TodayIto/poketale/commit/fafdb8ce096805fde1e3d6041593db4763b1a561) — 2026-11-30

- Added wild areas with encounter tables from the games, Max Raid Battles and a fishing minigame.
- Added save slots, plus a wallet and battle prize money for chats with other bots.
- Added opponent level and difficulty settings and stat points for Champions rules. Each chat now has its own battle settings.

Some changes apply only to new records.

**Before going back to 0.1.0**, finish any active battle, especially a Max Raid Battle.

## [0.1.0](https://github.com/TodayIto/poketale/commit/d39864097e81af8670cd7926ecb3c0dbac42bbe2) — 2026-11-22

- Added battle rules for Generations I–IX, Z-Moves, Ultra Burst, Dynamax and Gigantamax.
- TM, HM and TR numbers now follow the region’s games. Shops can use the original games’ stock and prices.

**Before going back to 0.0.9**, finish any active battle. Version 0.0.9 cannot resume battles that use automatic or numbered generation rules, or battles where either side uses Dynamax.

## [0.0.9](https://github.com/TodayIto/poketale/commit/7cd474cfdc17da175b11f052caa0b811c149ffc0) — 2026-11-19

- Reorganized the side panel and added device-specific controls for moving it, opening tabs and keeping it open.
- Added separate volume controls, local cry pack imports and a choice of 3D or pixel art for Pokémon.
- Added evolution locks, fossil restoration and fishing with a rod. Wild Pokémon can have Hidden Abilities in new records.

**Going back to 0.0.8** may show English item IDs for items introduced in 0.0.9.

## [0.0.8](https://github.com/TodayIto/poketale/commit/955f85f2c14e79a757ef621484284958dbb51ced) — 2026-11-16

- Added shops, a categorized Bag and an option to turn off battles for a chat while keeping shops available.
- Right-click now goes back outside text fields. Forgetting a move requires confirmation.
- Added region-specific trainer teams and battle mechanics. Fixed targeting and switching in Tag Battles with a full party.
- Added the **Result** format for continuing the story after a battle.

**Permission change.** PokéTale asks for RisuAI’s request-replacement permission to refresh the party and Bag when you regenerate a reply. RisuAI asks again every three days and when the version changes. Declining keeps the previous behavior.

## [0.0.7.1](https://github.com/TodayIto/poketale/commit/4178e2f769b4188fbc87c4030c0907baed7d85c6) — 2026-11-14

- The RisuAI plugin list now shows the installed version next to the PokéTale name.

## [0.0.7](https://github.com/TodayIto/poketale/commit/ae8b33552db39f35bc1ebf274e173d8e945bde92) — 2026-11-14

- Added the National Pokédex and 11 regional Pokédexes to **Travel**, with entries based on Pokémon seen or caught in the chat.
- Updated Pokémon-Amie and training visuals and added minigame high scores.
- Improved battle rendering and sound timing at higher speeds. Fixed completed battles sometimes showing the start button again.

## [0.0.6](https://github.com/TodayIto/poketale/commit/f81f843de8dd2ca4cf5fe4064e3971563b5d30c5) — 2026-11-12

- Added two short rests between full heals. A rest restores half of each conscious Pokémon’s maximum HP and move PP and clears status conditions.
- Added warnings for moves and Abilities a Pokémon cannot normally have.
- Fixed accidental selections from double taps, item targeting in Tag Battles and panel menus hidden behind the mobile keyboard.

## [0.0.5](https://github.com/TodayIto/poketale/commit/bc713b99e72a3fb5fb97ea52bbdad0780b9acfaa) — 2026-11-10

- The debug editor now accepts IVs and EVs up to 999 per stat and warns when values exceed the original games’ limits.
- Fixed stat colors for nature modifiers and maximum values.

## [0.0.4](https://github.com/TodayIto/poketale/commit/a7c6b8b141ecfc792d9bb41112334c099d6057c0) — 2026-11-10

- Added breeding, Egg hatching, friendship, Pokémon-Amie minigames and training bags.
- Added a Badge Case and expanded evolution rules.

## [0.0.3](https://github.com/TodayIto/poketale/commit/55f655d1fabe42b22a8b9d6788084693230a63d3) — 2026-11-05

- Expanded Double and Tag Battles to support two opposing trainers and a partner. If you have only one Pokémon, you can face the two trainers in consecutive singles.
- Added move relearning, adjustable EXP gain and battle commands through chat.
- Fixed missing trainer silhouettes and move effects on some Android browsers. Added connection options for party and Box pictures.

## [0.0.2](https://github.com/TodayIto/poketale/commit/08a14eee9ff126c459495d728be7094c5cd7cbc6) — 2026-10-31

- Added a way to review and import party and Box Pokémon from earlier chat messages.
- Added support for custom items from the story.

## [0.0.1](https://github.com/TodayIto/poketale/commit/a599ae45bd3cbfd304e230a8bc14e1bb9d643c02) — 2026-10-29

- Released PokéTale for Pokémon battles in RisuAI chats.
- Fixed mobile controls and enabled updates through RisuAI.
