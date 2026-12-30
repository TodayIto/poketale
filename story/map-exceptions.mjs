const MAP_EXCEPTIONS = {

  open: [],

  closed: [],

  names: [],
};

// A condition of ours on entering a place, on top of what the roads ask for.
export const ENTRY_PROGRESS = { mt_silver: 'silver_badges' };

export const LEFT_FREELY = new Set(['sendoff_spring']);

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
