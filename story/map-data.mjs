// The map data the plugin reads. It is not part of the plugin: the maps (pictures, places, roads, conditions) are
// downloaded once and kept on the device (plugin/battle/map-files.js), and loadMaps() puts them in. Until then every
// value here is empty and nobody can travel. Positions, names, roads and connections all come from that data; what the
// plugin does otherwise at single places is in map-exceptions.mjs.
//
// A world is a set of maps that share one coordinate space (Kanto and Johto); a variant is one version of a world
// (the original and the Johto era). The data names the rules that pick variants and show maps; the rules live
// here because they read the card. The first world leads: its variant is what the rest of the
// plugin calls the era. Another world exists beside the lead world's variants it `needs` (the Sevii Islands only
// beside original-era Kanto). Its variant is the one its own rule picks (Sinnoh's edition, Unova's time), else its
// default. All of that in one word is the key the map code goes by: the era, then every other variant a rule picked
// ("original", "johto:pt", "original:pt:b2w2").
import { statusIn } from './compat.mjs';
import { knownUnovaEra, readLeague } from './badges.mjs';
import { withExceptions } from './map-exceptions.mjs';

export const MAP_FORMAT = 1;                                  // the form of the data this code reads
export let MAP_INDEX = { regions: {}, maps: {}, worlds: {} };
let WORLDS = {};
export let WORLD_ORDER = [];
export let LEAD_WORLD = null;
export let MAP_ART = { surf: {}, roadblocks: {} };            // pictures used on the maps: the surfing Lapras, the roadblocks, the Pokémon that fly (`fly`, not in every set)
// Every map in the data's order: size, how wide a rim of the picture is see-through (`edge`) and world offset.
export let WORLD_MAPS = {};
// The conditions a road opens by itself once someone has been through it (`sets` on the crossing), in any variant.
export let CROSSINGS = new Set();

let pictureOf = () => null;
export const pictureUrl = key => (key ? pictureOf(key) ?? null : null);

// Counts the maps put in: 0 while there are none. A position read from the chat (map.mjs mapNow) says which it is for.
export let mapsLoaded = 0;
const builders = new Set();
// `build` runs whenever maps are put in, and at once when they already are. Returns how to stop that.
export function onMaps(build) {
  builders.add(build);
  if (mapsLoaded) build();
  return () => { builders.delete(build); };
}

// data: { format, index, worlds, art }; picture: the name of a map picture -> its address; exceptions: map-exceptions.mjs
export function loadMaps(data, picture = () => null, exceptions = undefined) {
  if (data?.format !== MAP_FORMAT) throw new Error(`maps of format ${data?.format}, not ${MAP_FORMAT}`);
  MAP_INDEX = data.index;
  WORLDS = withExceptions(data.worlds, exceptions);
  WORLD_ORDER = Object.keys(MAP_INDEX.worlds);
  LEAD_WORLD = WORLD_ORDER[0];
  MAP_ART = data.art;
  pictureOf = picture;
  WORLD_MAPS = Object.fromEntries(Object.entries(MAP_INDEX.maps).map(([id, { w, h, edge, off }]) => [id, { w, h, edge, off }]));
  CROSSINGS = new Set(Object.values(data.worlds).flatMap(world => Object.values(world.variants))
    .flatMap(variant => variant.edges.flatMap(edge => edge[6]?.sets ?? [])));
  mapsLoaded++;
  for (const build of builders) build();
}

// Card rules a world's `select` can name: chat -> variant. YariPoké is the card this plugin follows first; a card
// the rule does not fit gets the world's default variant.
const SELECT = {
  // $yp_StartRegion 1 (Kanto, also when the card has not set it) starts the original era, any other region the
  // Johto era.
  'yaripoke-start-region': chat => (String(chat?.scriptstate?.$yp_StartRegion ?? '1').trim() === '1' ? 'original' : 'johto'),
  // $pkb_SinnohEdition, else the newest Status Window that writes one behind the region: "Sinnoh Region (pt)"
  'sinnoh-edition': (chat, editions) => {
    const configured = chat?.scriptstate?.$pkb_SinnohEdition;
    return editions.includes(configured) ? configured : (chat?.message ?? []).findLast(m => m.role === 'char' && SINNOH_SAID.test(m.data) && statusIn(m)?.location)
      ?.data.match(SINNOH_SAID)[1].toLowerCase();
  },
  // Black and White, or Black 2 and White 2 two years later: $yp_UnovaEra, else the league record (story/badges.mjs)
  'yaripoke-unova-era': chat => ({ unova: 'bw', unova2: 'b2w2' })[knownUnovaEra(chat, readLeague(chat)?.slots ?? new Map())],
};
const SINNOH_SAID = /\bRegion\s*[:：]\s*(?:Sinnoh(?: Region)?|신오\s*지방|シンオウ地方)\s*\((dp|pt|bdsp)\)\s*(?:[|｜\]])/i;

// the lead world's variant for this chat: the era
export function eraOf(chat) {
  const lead = MAP_INDEX.worlds[LEAD_WORLD];
  const picked = SELECT[lead.select]?.(chat);
  return lead.variants.includes(picked) ? picked : lead.default;
}

// the key of this chat: the era, and the variants the other worlds' rules pick where that is not their default
export function mapKey(chat) {
  return [eraOf(chat), ...WORLD_ORDER.filter(id => id !== LEAD_WORLD).map(id => {
    const world = MAP_INDEX.worlds[id], picked = SELECT[world.select]?.(chat, world.variants);
    return world.variants.includes(picked) && picked !== world.default ? picked : null;
  }).filter(Boolean)].join(':');
}

// a world's variant for a key; null when the world does not exist then
export function worldVariant(id, key) {
  const world = MAP_INDEX.worlds[id], parts = key.split(':');
  if (Object.entries(world.needs ?? {}).some(([other, variant]) => worldVariant(other, key) !== variant)) return null;
  return parts.find(part => world.variants.includes(part)) ?? world.default;
}

export const worldOfMap = id => MAP_INDEX.maps[id]?.world ?? null;
export const worldData = id => WORLDS[id] ?? null;
export const placesOfWorld = id => WORLDS[id]?.places ?? {};

// The travel graph pieces of every world that exists for this key, in the data's order.
export function worldGraph(key) {
  const parts = WORLD_ORDER.map(id => WORLDS[id].variants[worldVariant(id, key)]).filter(Boolean);
  return {
    on: Object.assign({}, ...parts.map(part => part.on)),
    edges: parts.flatMap(part => part.edges),
    centers: parts.flatMap(part => part.centers),
    entrances: Object.assign({}, ...parts.map(part => part.entrances)),
    exits: parts.flatMap(part => part.exits ?? []),
    areas: parts.flatMap(part => part.areas ?? []),                 // { id, map, labels: { ko|en|ja: { box, text } } }
    anywhere: parts.flatMap(part => part.anywhere ?? []),           // { id, mode, place: [region, id] }: reached from any outdoor place
    shores: Object.assign({}, ...parts.map(part => part.shores)),   // the pin of a stretch of water -> the shore it stands for
  };
}

// What a map shows in its world's variants: `field` is roadblocks ({ id, map, box: [x, y, w, h] }) or areas, each with the
// `variant` it belongs to.
export function shownOn(map, field) {
  const world = worldOfMap(map);
  return (MAP_INDEX.worlds[world]?.variants ?? []).flatMap(variant => (WORLDS[world].variants[variant][field] ?? []).filter(x => x.map === map).map(x => ({ ...x, variant })));
}

// A world's transport services in the shape story/transport-services.mjs reads.
export function transportOf(id, variant) {
  const world = MAP_INDEX.worlds[id];
  return { region: world ? MAP_INDEX.maps[world.maps[0]].region : null, era: variant,
    transport_services: WORLDS[id]?.variants[variant]?.services ?? [] };
}
