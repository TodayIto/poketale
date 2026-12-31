import { statusIn } from './compat.mjs';
import { knownUnovaEra, readLeague } from './badges.mjs';
import { withExceptions } from './map-exceptions.mjs';

export const MAP_FORMAT = 1;                                  // the form of the data this code reads
export let MAP_INDEX = { regions: {}, maps: {}, worlds: {} };
let WORLDS = {};
export let WORLD_ORDER = [];
let LEAD_WORLD = null;
export let MAP_ART = { surf: {}, roadblocks: {} };

export let WORLD_MAPS = {};

export let CROSSINGS = new Set();

let pictureOf = () => null;
export const hasPicture = key => !!key && !!pictureOf(key);
/** Its address, made when it is first asked for (null: the set has none) */
export const pictureUrl = async key => (key && await pictureOf(key)?.()) ?? null;

export let mapsLoaded = 0;
const builders = new Set();

export function onMaps(build) {
  builders.add(build);
  if (mapsLoaded) build();
  return () => { builders.delete(build); };
}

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

const selector = world => world.select?.replace(/^.*-(start-region|unova-era)$/, '$1');
const SELECT = {

  'start-region': chat => (String(chat?.scriptstate?.$yp_StartRegion ?? '1').trim() === '1' ? 'original' : 'johto'),

  'sinnoh-edition': (chat, editions) => {
    const configured = chat?.scriptstate?.$pkb_SinnohEdition;
    return editions.includes(configured) ? configured : (chat?.message ?? []).findLast(m => m.role === 'char' && SINNOH_SAID.test(m.data) && statusIn(m)?.location)
      ?.data.match(SINNOH_SAID)[1].toLowerCase();
  },

  'unova-era': chat => ({ unova: 'bw', unova2: 'b2w2' })[knownUnovaEra(chat, readLeague(chat)?.slots ?? new Map())],
};
const SINNOH_SAID = /\bRegion\s*[:：]\s*(?:Sinnoh(?: Region)?|신오\s*지방|シンオウ地方)\s*\((dp|pt|bdsp)\)\s*(?:[|｜\]])/i;

// the lead world's variant for this chat: the era
export function eraOf(chat) {
  const lead = MAP_INDEX.worlds[LEAD_WORLD];
  const picked = SELECT[selector(lead)]?.(chat);
  return lead.variants.includes(picked) ? picked : lead.default;
}

export function mapKey(chat, era = eraOf(chat)) {
  return [era, ...WORLD_ORDER.filter(id => id !== LEAD_WORLD).map(id => {
    const world = MAP_INDEX.worlds[id], picked = SELECT[selector(world)]?.(chat, world.variants);
    return world.variants.includes(picked) && picked !== world.default ? picked : null;
  }).filter(Boolean)].join(':');
}

export function worldVariant(id, key) {
  const world = MAP_INDEX.worlds[id], parts = key.split(':');
  if (Object.entries(world.needs ?? {}).some(([other, variant]) => worldVariant(other, key) !== variant)) return null;
  return parts.find(part => world.variants.includes(part)) ?? world.default;
}

export const worldOfMap = id => MAP_INDEX.maps[id]?.world ?? null;
export const worldData = id => WORLDS[id] ?? null;
export const placesOfWorld = id => WORLDS[id]?.places ?? {};

export function worldGraph(key) {
  const parts = WORLD_ORDER.map(id => WORLDS[id].variants[worldVariant(id, key)]).filter(Boolean);
  return {
    on: Object.assign({}, ...parts.map(part => part.on)),
    edges: parts.flatMap(part => part.edges),
    centers: parts.flatMap(part => part.centers),
    entrances: Object.assign({}, ...parts.map(part => part.entrances)),
    exits: parts.flatMap(part => part.exits ?? []),
    areas: parts.flatMap(part => part.areas ?? []),
    anywhere: parts.flatMap(part => part.anywhere ?? []),
    shores: Object.assign({}, ...parts.map(part => part.shores)),   // the pin of a stretch of water -> the shore it stands for
  };
}

export function shownOn(map, field) {
  const world = worldOfMap(map);
  return (MAP_INDEX.worlds[world]?.variants ?? []).flatMap(variant => (WORLDS[world].variants[variant][field] ?? []).filter(x => x.map === map).map(x => ({ ...x, variant })));
}

export function transportOf(id, variant) {
  const world = MAP_INDEX.worlds[id];
  return { region: world ? MAP_INDEX.maps[world.maps[0]].region : null, era: variant,
    transport_services: WORLDS[id]?.variants[variant]?.services ?? [] };
}
