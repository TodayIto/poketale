// Where the plugin does something else than the maps say. All such exceptions for single roads and places are here.
//
// The maps are their author's own work under their own terms (THIRD-PARTY-NOTICES.md, section 2) and are not changed: the
// downloaded files stay as they are, and loadMaps() (map-data.mjs) puts these lists on top each time. So a mistake in the
// maps that holds a player up can be put right here at once. Tell the maps' author too: once the maps are corrected, the
// entry can go. An entry that fits nothing in the maps does nothing, and says so in the console.
//
// Not here: which conditions are looked at in the first place, for every road that names them (map-access.mjs), and what
// the boats and trains you board ask for (map-rides.mjs, map-sevii.mjs).
//
// Places go by their id. `variants`: only in these versions of a region's maps ('original', 'johto', 'dp', 'pt', 'bdsp',
// 'common', 'bw', 'b2w2'); without it, in all of them.
export const MAP_EXCEPTIONS = {
  // Roads that ask for less than the maps say. `conditions`: the ones to leave out; without it the road asks for nothing.
  //   { between: ['route_5', 'saffron'], conditions: ['kanto-tea-delivered'], variants: ['original'] },
  open: [],
  // Roads nobody can take, in either direction.
  //   { between: ['route_5', 'saffron'] },
  closed: [],
  // Names shown differently, without what tells two ends of a cave apart, "(동)". The old name is still understood in a
  // Status Window. All the points of one name go in one entry, those without a pin too. Where one era has a name of its
  // own for a place (the Power Plant), that name stays.
  //   { places: ['digletts_cave', 'digletts_cave_2'], ko: '디그다의굴', en: "Diglett's Cave" },
  names: [],
};

// A condition of ours on entering a place, on top of what the roads ask for.
export const ENTRY_PROGRESS = { mt_silver: 'silver_badges' };
// Places whose only road asks for story progress: whoever stands there has come that way, so it asks for none on the way out.
export const LEFT_FREELY = new Set(['sendoff_spring']);
// Where a journey through a world begins, for a world whose roads ask for much of its story (Sinnoh). Whoever stands in a
// place there has come in somehow, so a record of the story or a Bicycle the chat does not show holds nobody in: the
// way in from here, walked back, asks for moves alone. The way in stays closed, and so do the roads further on.
export const STARTS = { sinnoh: 'twinleaf' };

const joins = ([a, b], [c, d]) => (a === c && b === d) || (a === d && b === c);
const without = (asked, conditions) => (conditions ? asked.filter(id => !conditions.includes(id)) : []);
function opened([a, b, kind, asked, via, oneway, more], { conditions }) {
  const side = way => ({ ...way, requires: without(way.requires, conditions) }), rule = more?.rule;
  return [a, b, kind, without(asked, conditions), via, oneway, rule ? { ...more, rule: { ...rule, set: side(rule.set), unset: side(rule.unset) } } : more];
}
function renamed(place, names) {
  const old = place.base ?? place.names, langs = Object.keys(old).filter(lang => names[lang]);
  const said = all => ({ ...all, ...Object.fromEntries(langs.filter(lang => all[lang]).map(lang => [lang, all[lang].replace(old[lang], () => names[lang])])) });
  return { ...place, names: said(place.names), ...(place.base && { base: said(place.base) }),
    ...(place.eraNames && { eraNames: Object.fromEntries(Object.entries(place.eraNames).map(([era, all]) => [era, said(all)])) }),
    aliases: [...(place.aliases ?? []), ...langs.map(lang => old[lang])] };
}

// The worlds of the map data with the exceptions on top; `worlds` itself stays as it is.
export function withExceptions(worlds, { open = [], closed = [], names = [] } = MAP_EXCEPTIONS, unused = entry => console.warn('[poke-battle] 지도 예외: 지도에 맞는 곳이 없음', entry)) {
  const used = new Set(), named = new Map(names.flatMap(entry => entry.places.map(id => [id, entry])));
  const fits = (list, variant, road) => list.filter(entry => (!entry.variants || entry.variants.includes(variant)) && joins(entry.between, road)).map(entry => { used.add(entry); return entry; });
  const place = ([id, was]) => { const entry = named.get(id); if (entry) used.add(entry); return [id, entry ? renamed(was, entry) : was]; };
  const made = Object.fromEntries(Object.entries(worlds).map(([id, world]) => [id, { ...world,
    places: Object.fromEntries(Object.entries(world.places).map(place)),
    variants: Object.fromEntries(Object.entries(world.variants).map(([variant, graph]) => [variant, { ...graph,
      edges: graph.edges.filter(road => !fits(closed, variant, road).length).map(road => fits(open, variant, road).reduce(opened, road)) }])) }]));
  for (const entry of [...open, ...closed, ...names]) if (!used.has(entry)) unused(entry);
  return made;
}