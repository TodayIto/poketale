# PokéTale player guide

[PokéTale](../README.md) · English · [한국어](guide.ko.md)

1. [Start playing](#start-playing)
2. [Story and caching](#story-and-caching)
3. [Find your way on the map](#find-your-way-on-the-map)
4. [Explore and raid](#explore-and-raid)
5. [Choose battle settings](#choose-battle-settings)
6. [Raise your Pokémon](#raise-your-pokémon)
7. [Change your trainer and sound](#change-your-trainer-and-sound)
8. [Save and update](#save-and-update)
9. [Connections and permissions](#connections-and-permissions)

## Start playing

1. Download [`poke-battle.js`](https://github.com/TodayIto/poketale/releases/latest/download/poke-battle.js). In a version of RisuAI that supports plugin API 3.0, open **Settings → Plugins**, choose **Import** and select the file.
2. Open a chat. PokéTale starts automatically for bots with **Poké**, **Pokemon** or **포켓몬** in their names. For another bot, open **PokéTale → Bot** from the chat input menu and turn on **Use with This Bot**.
3. In the panel on the right, check **Pokémon** for your party. In a new story, start by telling the bot which Pokémon is traveling with you.

To reach the settings below, open **Settings → PokéTale → All settings** in the right panel.

**Continuing an existing adventure?** Under **Bot → Import Chat's Earlier Data**, choose **Import**. Review the party and Box, then choose **Check and apply**. If the panel already offers to bring in your Pokémon, choose **Bring in** or **Check and fix one by one**.

### Play a battle from chat

When a battle card appears under a reply, choose **Start battle**. Pick a move, switch Pokémon or throw a Poké Ball at a wild Pokémon. After the battle, choose **Send to the story** to include the result with your next message.

If a Trainer challenges you but no card appears, select the **sword** under the latest reply. One Poké Ball means **Trainer**, two mean **Double Battle**. RisuAI's helper model builds the encounter from the recent conversation and your party. If the sword is missing, check **Bot → Use Battles**.

## Story and caching

Under **Story**, choose how much of each battle to share with the bot and how to give commands.

- **AI Send Format** — **Result** sends the outcome and your party's condition. **Summary** lists who fought, who fainted and who won. **Highlights** covers the key moments. **Full** includes every turn.
- **Send Right Away** sends the result as soon as you select **Send to the story**.
- **Commands from Story Input** lets you type a command like “Pikachu, use Thunderbolt!” during battle. Turn on **Helper Model → Command Input** to have the helper model interpret it.

### Prompt Caching

Under **Story → Prompt Caching**, choose how long to include battle and action logs in requests to the bot.

- **Save Context** is the default. It drops a battle log after three turns and an action log on the next turn. This keeps requests shorter, but dropping a log interrupts prompt cache reuse.
- **Keep Cache** leaves those logs in place so the model can reuse the prompt cache. Requests grow longer as you battle.

## Find your way on the map

Open **Travel → Map &amp; Journey** in the right panel. The red pin marks your location. Green dots show places you’ve visited and gray dots show places you haven’t reached.

<p>
  <img src="images/kanto-en.png" alt="The player on Route 1 after leaving Pallet Town in Kanto" width="860">
</p>

1. On Route 1, select **Viridian City**, just north of the pin.
2. Choose **Travel** to see which ways you can get there.
3. Choose **On foot**. The route becomes part of the story. Other destinations may let you Fly or take a ship.

**If you see Starting Location** — For bots without a status window, choose a region and a place, then select **Set as my location**. In Kanto, you also choose an era. You can correct your position the same way or use **Turn Map Off** beside your location.

**If a road is blocked** — Select the destination to see why. You may need a Badge or a Pokémon that can Surf. If you’ve already woken Snorlax in the story but it still blocks the road, choose **Mark as done**.

**If the map won’t load** — Opening Travel for the first time downloads about 4.4 MB of map files to your device. If the download stops, select **Try again**. You can still battle and use the other features.

## Explore and raid

Select the location on a **Wild Area** card to open it. Choose **Search** next to a species to improve the odds of finding it, then **Explore**. An encounter starts a battle. Under **History**, select the paper plane beside a battle to tell the bot about it.

- **Fishing** — Near water, select a rod in the **Bag** and choose **Use**. Cast the line and press **Pull** when the exclamation mark appears.
- **Raids** — Choose **Challenge** at a glowing Pokémon Den in Galar or a Tera Raid Crystal in Paldea, Kitakami or Blueberry Academy. A Wishing Piece can light an inactive den.

Under **Bot → Explore Limit**, choose 5, 10 or unlimited attempts per card. **None** hides Wild Area cards, including dens and crystals. For raids, check **Battle → Detailed Rules → More → My Gimmicks**. Max Raids need Dynamax and Tera Raids need Terastallization.

## Choose battle settings

Under **Battle**, pick a preset first. **Casual** starts with Gen 9 rules and shares EXP across your party. **Classic** follows your starting region's generation and uses the original games' shops. With **Battle Rules → Auto**, visiting a newer region advances the generation. Returning to an earlier region keeps the newer rules.

| Setting | What changes |
| --- | --- |
| Difficulty | Opposing Trainers' teams. Hard raises levels and adds Pokémon and held items. Wild Pokémon are unaffected. |
| Opponent Level | **Default** follows the bot’s rules. **Original** uses the team and levels from the games. **Matched** keeps that team and scales its levels to your party. Options vary by bot. |
| Battle AI | How opponents choose moves and when they switch. Open **More** beside **Detailed Rules** to change it. |

**Suggested setup** — Try **Normal** difficulty, **Default** opponent level where available and **Hard** battle AI. Pick the AI last because changing presets resets it to Normal.

**Wild levels** — With **Matched**, a party averaging Lv. 20 encounters wild Pokémon at Lv. 15–20. At Lv. 50, expect Lv. 37–45. This also applies to fishing. With **Default**, location and badges matter too.

## Raise your Pokémon

- **Party order** — In **Pokémon**, select a partner and choose **Switch**. The first two lead in Double Battles. Choose **To party** in the **Box** to bring a Pokémon back.
- **Stats and moves** — Open **Summary** for the profile, stats and moves. Use **Finish level-up** when ▲ appears to learn moves or evolve. **Remember moves** lets you revisit earlier moves.
- **Training and care** — In **Training**, break a bag to earn EVs for its stat. In **Pokémon-Amie**, pet your Pokémon or play minigames for treats. Adjust EXP, friendship and hatching rates under **Battle → Convenience**.

**Champions** has its own stat system. Select **Battle → Battle Rules → Champions**, then open a Pokémon's **Summary → Stats → Points → Stat Points**. Use **Reset** to reclaim assigned points. Spend up to 32 per stat from a total of 66, then choose **OK**.

## Change your trainer and sound

Under **Display → My Look**, choose **Front → Add illustration** for a portrait. To change both the portrait and the throwing motion, open **List → ＋** and select a sprite ZIP without extracting it. **Remove** takes a sprite off the selected pose. The × in the list deletes it.

To make your own trainer sprites, create a ZIP containing the [`poketale-persona` folder](../skills/poketale-persona/) with just its three Markdown files and `scripts/`. Upload it with a character picture or description to an assistant that can generate images and run Python with Pillow. Ask it to make your trainer sprites using the attached skill. See the [skill instructions in Korean](../skills/poketale-persona/FOR-GPT.md).

| File | Use |
| --- | --- |
| `original.png` | Keep this high-resolution sheet of all six poses as a reference. |
| `illustrated.zip` | Import this version for fine outlines and shading. |
| `classic.zip` | Import this version for classic pixel art. |

If a separately downloaded skill also produces an `original.zip` sprite pack, you can import it through **List → ＋**.

**Sound → Master** starts at zero. Raise it first, then adjust music, effects, cries and menu sounds. Under **Cry Pack → Load**, import a [PokéPark 2 voice ZIP from The Sounds Resource](https://sounds.spriters-resource.com/wii/pokepark2wondersbeyond). In matching scenes, the voices replace the usual cries. The plugin does not include these files.

RisuAI stores panel preferences and imported cry packs on the device. If local storage is unavailable, panel preferences use shared settings and the imported pack lasts until you reload the page.

## Save and update

Open **Bot → Save slots → Save** and choose one of three slots. Use **Load** to continue in another chat. To keep your current progress, save it in a different slot first. **Export** creates a JSON file. **Import file** replaces the selected slot.

After the first installation, use PokéTale's update button in **RisuAI → Settings → Plugins**. Updates come from this repository's main branch. Check the [changelog](../CHANGELOG.md) before rolling back to an earlier version.

## Connections and permissions

PokéTale has no server of its own. Some animation frames and sounds come with the plugin. It also loads images and audio from PokeRogue assets and PokéAPI on `raw.githubusercontent.com`, and from `play.pokemonshowdown.com`. The Travel tab loads map artwork and data from [Poke-Region-Maps](https://poke-region-maps.pages.dev/). See the [asset notices](../THIRD-PARTY-NOTICES.md).

RisuAI may ask to let the plugin replace requests. This allows it to refresh your party and Bag when you regenerate a reply. Declining skips that refresh.
