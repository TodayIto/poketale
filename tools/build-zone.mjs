import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { rows, readSources as fishingSources, koreanNames, pokeapiSpecies } from './build-fishing.mjs';
import { englishID, toID } from './sources.mjs';
import { MACHINE_STANDARDS } from '../story/machine-standards.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
export const OUT = 'data/zone.json';
const SRC = 'data/sources/zone';

const ENCOUNTERS = 'data/encounters.json';

const COMMIT = '2bf639e5572812a67d2b94903fdcb9d095f5aeb2';
const POKEAPI = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${COMMIT}/data/v2/csv`;

export const GAMES = Object.freeze({
  rb: [1, 2], // Red, Blue
  gs: [4, 5], // Gold, Silver (Johto and Kanto)
  rs: [7, 8], // Ruby, Sapphire
  frlg: [10, 11], // FireRed, LeafGreen
  dp: [12, 13],
  hgss: [15, 16], // HeartGold, SoulSilver (Johto and Kanto)
  bw: [17, 18], // Black, White
  bw2: [21, 22],
  xy: [23, 24], // X, Y
  sm: [27, 28], // Sun, Moon
  swsh: [33, 34, 35, 50, 36, 51], // Sword, Shield, The Isle of Armor, The Crown Tundra
});

export const ENCOUNTER_GAMES = Object.freeze(['oras', 'lgpe', 'bdsp', 'sv', 'za']);

const ERA_OF = Object.freeze({ bw2: 'bw' });
/** A game's regions: its machine standard's */
const regionsOf = game => MACHINE_STANDARDS[ERA_OF[game] ?? game].regions;

export const NO_RATES = Object.freeze({ stage: Object.freeze([16, 8, 1]), rare: 1, borrow: Object.freeze({ bdsp: 'dp' }) });

const LAND = Object.freeze({ 1: 'walk', 8: 'dark-grass', 9: 'grass-spots', 10: 'cave-spots', 11: 'bridge-spots', 14: 'yellow-flowers', 15: 'purple-flowers', 16: 'red-flowers',
  17: 'rough-terrain', 38: 'overworld', 40: 'overworld-flying', 56: 'overworld-dirt', 57: 'wanderer' });

const SURF = Object.freeze({ 5: 'surf', 13: 'surf-spots', 39: 'overworld-water', 58: 'wanderer-water' });
const OPEN = Object.freeze(['overworld', 'overworld-flying', 'overworld-dirt']);
const FLOWERS = Object.freeze(['yellow-flowers', 'purple-flowers', 'red-flowers']);

const SWAMPS = new Set(['kalos-route-14', 'kalos-route-19']);

const LGPE_RATES = Object.freeze({ src: 'data/sources/lgpe-rates', rare: 0.5, bird: 0.05, birds: Object.freeze(['articuno', 'zapdos', 'moltres']),
  sky: Object.freeze([['pidgey', 60], ['pidgeotto', 35], ['pidgeot', 5]]) });
/** Our region ids (data/status-words.json regions) of PokeAPI's regions */
const REGION_IDS = Object.freeze({ 1: 'kanto', 2: 'johto', 3: 'hoenn', 4: 'sinnoh', 5: 'unova', 6: 'kalos', 7: 'alola', 8: 'galar' });
const TIME_CONDITION = '2';
const SEASON_CONDITION = '6';

const SEASONS = Object.freeze(['autumn', 'spring', 'summer', 'winter']);
const STORY_CONDITION = '9';
/** Time of day: one table per time (morning / day / night) */
const TIMES = Object.freeze({ 'time-morning': 'morning', 'time-day': 'day', 'time-night': 'night' });

const WEATHERS = Object.freeze({ normal: 'none', overcast: 'none', raining: 'rain', thunderstorm: 'rain', snowing: 'snow', snowstorm: 'snow', sandstorm: 'sand', 'intense-sun': 'sun', fog: 'mist' });

const STORY_KEPT = new Set(['story-progress-before-hall-of-fame', 'story-progress-before-national-dex']);

const WILD_AREA_BEFORE = 'max-den-rarity-special';

const DEXES = Object.freeze({ kanto: [['kanto']], johto: [['johto']], hoenn: [['hoenn']], sinnoh: [['sinnoh']], unova: [['unova']], kalos: [['kalos']], alola: [['alola']],
  galar: [['galar']], hisui: [['hisui', null]], paldea: [['paldea', null], ['paldea', 'blueberry']], kitakami: [['paldea', 'kitakami']] });
/** Regional forms by the region's name (Showdown species id suffix) */
const FORM_SUFFIX = Object.freeze({ alola: 'alola', galar: 'galar', hisui: 'hisui', paldea: 'paldea', kitakami: 'paldea' });

const NOT_WILD = new Set(['Restricted Legendary', 'Sub-Legendary', 'Mythical', 'Ultra Beast', 'Paradox']);

const FALLBACK = Object.freeze({ stage: [5, 20, 35], bst: { from: 400, per: 10 } });

const sha = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const unrows = list => (list.length ? `${Object.keys(list[0]).join(',')}\n${list.map(r => Object.values(r).join(',')).join('\n')}\n` : '');

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.text()).replace(/\r\n/g, '\n');
}

const VERSIONS = new Set(Object.values(GAMES).flat().map(String));

async function fetchSources() {
  mkdirSync(resolve(root, SRC), { recursive: true });
  const fishing = fishingSources();
  const methodOf = new Map(rows(fishing['encounter_slots.csv']).map(r => [r.id, r.encounter_method_id]));
  const files = {}, derived = {};
  const encounters = await get(`${POKEAPI}/encounters.csv`);
  const land = rows(encounters).filter(r => VERSIONS.has(r.version_id) && Object.hasOwn(LAND, methodOf.get(r.encounter_slot_id)));
  files['encounters.zone.csv'] = unrows(land);
  derived['encounters.zone.csv'] = { from: 'encounters.csv', sha256_of_source: sha(encounters),
    rule: `version_id 가 ${[...VERSIONS].join('·')} (게임 표들 - tools/build-zone.mjs GAMES) 이고 encounter_slot 의 방법이 땅(${Object.entries(LAND).map(([id, name]) => `${name} ${id}`).join(', ')})인 줄만. 줄 내용은 그대로 (원본 3.2MB 를 저장소에 넣지 않으려고)` };
  const surf = rows(encounters).filter(r => VERSIONS.has(r.version_id) && Object.hasOwn(SURF, methodOf.get(r.encounter_slot_id)));
  files['encounters.surf.csv'] = unrows(surf);
  derived['encounters.surf.csv'] = { from: 'encounters.csv', sha256_of_source: sha(encounters),
    rule: `encounters.zone.csv 와 같은 판들이고 encounter_slot 의 방법이 파도타기(${Object.entries(SURF).map(([id, name]) => `${name} ${id}`).join(', ')})인 줄만. 줄 내용은 그대로` };
  const ids = new Set(land.map(r => r.id)), surfIds = new Set(surf.map(r => r.id));
  const conditions = await get(`${POKEAPI}/encounter_condition_value_map.csv`);
  files['encounter_condition_value_map.zone.csv'] = unrows(rows(conditions).filter(r => ids.has(r.encounter_id)));
  derived['encounter_condition_value_map.zone.csv'] = { from: 'encounter_condition_value_map.csv', sha256_of_source: sha(conditions),
    rule: 'encounters.zone.csv 에 있는 encounter_id 의 줄만. 줄 내용은 그대로' };
  files['encounter_condition_value_map.surf.csv'] = unrows(rows(conditions).filter(r => surfIds.has(r.encounter_id)));
  derived['encounter_condition_value_map.surf.csv'] = { from: 'encounter_condition_value_map.csv', sha256_of_source: sha(conditions),
    rule: 'encounters.surf.csv 에 있는 encounter_id 의 줄만. 줄 내용은 그대로' };
  for (const [file, text] of Object.entries(files)) writeFileSync(resolve(root, SRC, file), text);
  const source = {
    pokeapi: { repository: 'https://github.com/PokeAPI/pokeapi', commit: COMMIT, path: 'data/v2/csv', license: 'BSD-3-Clause - data/sources/pokeapi/LICENSE.md' },
    shared: 'encounter_slots·location_areas·locations·versions·encounter_condition_values·location_names.en 와 PKHeX 장소 이름 글은 낚시 원본(data/sources/fishing, 같은 커밋)을 같이 씀',
    files: Object.keys(files),
    sha256: Object.fromEntries(Object.entries(files).map(([file, text]) => [file, sha(text)])),
    derived,
    normalization: 'UTF-8, CRLF normalized to LF before hashing',
  };
  writeFileSync(resolve(root, SRC, 'source.json'), `${JSON.stringify(source, null, 2)}\n`);
}

export function readSources() {
  const source = JSON.parse(readFileSync(resolve(root, SRC, 'source.json'), 'utf8'));
  const own = Object.fromEntries(source.files.map(file => {
    const text = readFileSync(resolve(root, SRC, file), 'utf8');
    if (sha(text) !== source.sha256[file]) throw new Error(`구역 원본 체크섬 불일치: ${file}`);
    return [file, text];
  }));
  const lgpe = JSON.parse(readFileSync(resolve(root, LGPE_RATES.src, 'source.json'), 'utf8')), rates = readFileSync(resolve(root, LGPE_RATES.src, 'rates.csv'), 'utf8');
  if (sha(rates) !== lgpe.sha256['rates.csv']) throw new Error('레츠고 확률 원본 체크섬 불일치: rates.csv');
  return { ...fishingSources(), ...own, 'lgpe-rates.csv': rates };
}

const round1 = x => Math.round(10 * x) / 10;
const round2 = x => Math.round(100 * x) / 100;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function placeRows(...groups) {
  const tables = groups.flat();
  const keys = [...new Set(tables.flatMap(t => [...t.variants.keys()].filter(Boolean)))].sort();
  const rowsFor = key => {
    const sums = new Map();
    const here = groups.map(g => g.map(t => t.variants.get(key) ?? t.variants.get('')).filter(Boolean)).filter(g => g.length);
    for (const group of here) for (const one of group) for (const [species, s] of one) {
      const r = sums.get(species) ?? { share: 0, min: Infinity, max: -Infinity };
      r.share += s.share / group.length; r.min = Math.min(r.min, s.min); r.max = Math.max(r.max, s.max);
      sums.set(species, r);
    }
    const n = here.length;
    return [...sums].map(([species, r]) => [species, r.min, r.max, round1(r.share / n)]).filter(row => row[3] > 0)
      .sort((a, b) => b[3] - a[3] || a[0].localeCompare(b[0]));
  };
  if (!keys.length) return rowsFor('');
  const out = keys.map(rowsFor);
  if (out.every(list => JSON.stringify(list) === JSON.stringify(out[0]))) return out[0];
  const all = new Map();
  out.forEach((list, k) => {
    for (const [species, min, max, share] of list) {
      const r = all.get(species) ?? { min: Infinity, max: -Infinity, shares: keys.map(() => 0) };
      r.min = Math.min(r.min, min); r.max = Math.max(r.max, max); r.shares[k] = share;
      all.set(species, r);
    }
  });
  const sum = shares => shares.reduce((a, b) => a + b, 0);
  return { by: keys, rows: [...all].map(([species, r]) => [species, r.min, r.max, r.shares]).sort((a, b) => sum(b[3]) - sum(a[3]) || a[0].localeCompare(b[0])) };
}

function tableSet(tables, place) {
  const of = (...methods) => tables.filter(t => methods.includes(t.method));
  const grass = of('walk'), seen = of(...OPEN), rough = of('rough-terrain'), colours = FLOWERS.map(m => of(m)).filter(l => l.length), roam = of('wanderer');
  const swampy = SWAMPS.has(place);
  const mains = [[grass, seen].filter(l => l.length), swampy ? [] : [rough], [colours.flat()], [rough], [of('bridge-spots')]];
  const k = mains.findIndex(groups => groups.flat().length), main = mains[k] ?? [];
  const bloom = k === 2;
  const shake = { ...(of('grass-spots').length ? { grass: placeRows(of('grass-spots')) } : {}), ...(of('cave-spots').length ? { cave: placeRows(of('cave-spots')) } : {}) };
  const water = [of('surf'), of('overworld-water')].filter(l => l.length), waterRoam = of('wanderer-water'), ripple = of('surf-spots');
  const surf = water.length ? water : ripple.length ? [ripple] : [];
  return {
    land: main.length ? placeRows(...main) : [],
    ...(grass.length && seen.length ? { open: placeRows(seen) } : {}),
    ...(colours.length && (!bloom || colours.length > 1) ? { flowers: colours.map(l => placeRows(l)), ...(bloom ? { bloom: 1 } : {}) } : {}),
    ...(swampy && rough.length && main[0] !== rough ? { swamp: placeRows(rough) } : {}),
    ...(Object.keys(shake).length ? { shake } : {}),
    ...(roam.length ? { roam: placeRows(roam) } : {}),
    ...(surf.length ? { surf: placeRows(...surf) } : {}),
    ...(ripple.length && water.length ? { surfShake: placeRows(ripple) } : {}),
    ...(waterRoam.length ? { surfRoam: placeRows(waterRoam) } : {}),
  };
}

export function areaKeys(identifier) {
  const floors = [...String(identifier).matchAll(/(?:^|-)(b?\d+f)(?![0-9])/g)].map(m => m[1]);
  if (floors.length) return [...new Set(floors)];
  const words = String(identifier).split('-');
  const out = words.flatMap(w => ({ outside: ['outside'], exterior: ['outside'], outer: ['outside'], inside: ['inside'], interior: ['inside'], inner: ['inside'], entrance: ['entrance'],
    top: ['top'], summit: ['top'], peak: ['top'], north: ['north'], south: ['south'], east: ['east'], west: ['west'], northeast: ['north', 'east'], northwest: ['north', 'west'],
    se: ['south', 'east'], sw: ['south', 'west'] })[w] ?? []);
  const area = /^area-(\d+)/.exec(identifier)?.[1];
  // "north-towards-floaroma-town": the side it is on, the first word alone
  return [...new Set([...(words.includes('towards') ? out.slice(0, 1) : out), ...(area ? [`area${area}`] : [])])];
}

const BARE_FLOORS = Object.freeze({ 'pokemon-tower': ['1f', '2f'], 'sprout-tower': ['1f'], 'bell-tower': ['1f'], 'sky-pillar': ['2f', '4f'], 'celestial-tower': ['1f'] });

function areaSets(tables, place, whole) {
  const byKey = new Map();
  for (const t of tables) for (const key of areaKeys(t.area)) { if (!byKey.has(key)) byKey.set(key, []); byKey.get(key).push(t); }
  const same = JSON.stringify(whole), out = {};
  for (const [key, list] of [...byKey].sort(([a], [b]) => a.localeCompare(b))) { const set = tableSet(list, place); if (JSON.stringify(set) !== same) out[key] = set; }
  for (const key of BARE_FLOORS[place] ?? []) out[key] = { land: [] };
  return Object.keys(out).length ? out : null;
}

/** Every row of a place table, a share by key as their mean */
export const allRows = land => (Array.isArray(land) ? land : land.rows.map(([s, min, max, shares]) => [s, min, max, shares.reduce((a, b) => a + b, 0) / shares.length]));

const ENCOUNTER_LAND = Object.freeze(['land', 'flying']);
const ENCOUNTER_RARE = Object.freeze({ land: ['rare', 'rare-flying'], surf: ['rare-water'] });

const SV_TIMES = Object.freeze({ morning: 'morning', day: 'day', evening: 'dusk', night: 'night' });

const placeKey = name => englishID(String(name).replace(/^Mount /, 'Mt. ').replace(/^Sea Route/, 'Route'));
const slug = text => String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function finished(list, round = round1) {
  const out = new Map();
  for (const [s, min, max, share, boss] of list) {
    const k = `${s}|${boss ? 1 : 0}`, r = out.get(k);
    if (r) { r[1] = Math.min(r[1], min); r[2] = Math.max(r[2], max); r[3] += share; } else out.set(k, [s, min, max, share, ...(boss ? [1] : [])]);
  }
  return [...out.values()].map(([s, min, max, share, ...boss]) => [s, min, max, round(share), ...boss]).filter(r => r[3] > 0)
    .sort((a, b) => b[3] - a[3] || a[0].localeCompare(b[0]) || (a[4] ?? 0) - (b[4] ?? 0));
}

function byKeys(keys, lists) {
  if (keys.length === 1 || lists.every(list => JSON.stringify(list) === JSON.stringify(lists[0]))) return lists[0];
  const all = new Map();
  lists.forEach((list, k) => {
    for (const [s, min, max, share, boss] of list) {
      const id = `${s}|${boss ? 1 : 0}`;
      const r = all.get(id) ?? { s, boss, min: Infinity, max: -Infinity, shares: keys.map(() => 0) };
      r.min = Math.min(r.min, min); r.max = Math.max(r.max, max); r.shares[k] = share;
      all.set(id, r);
    }
  });
  const sum = shares => shares.reduce((a, b) => a + b, 0);
  return { by: keys, rows: [...all.values()].map(r => [r.s, r.min, r.max, r.shares, ...(r.boss ? [1] : [])]).sort((a, b) => sum(b[3]) - sum(a[3]) || a[0].localeCompare(b[0])) };
}

export function encounterGames(encounters, Dex, pokeapi, rates = '') {
  const lgpeSets = lgpeTables(rates, Dex);
  const S = i => encounters.species[i];
  const unpack = part => (!part ? null : Array.isArray(part) ? part.map(([i, ...rest]) => [S(i), ...rest]) : { by: part.by, rows: part.rows.map(([i, ...rest]) => [S(i), ...rest]) });
  const stage = id => { let n = 0; for (let s = Dex.species.get(id); s.prevo && n < 2; s = Dex.species.get(s.prevo)) n++; return n; };
  const water = id => Dex.species.get(id).types.includes('Water');

  const byStage = list => {
    const total = list.reduce((sum, [s]) => sum + NO_RATES.stage[stage(s)], 0);
    return list.map(([s, min, max, , boss]) => [s, min, max, (100 * NO_RATES.stage[stage(s)]) / total, boss]);
  };

  const withFixed = (list, rare) => {
    const fixed = finished(rare.map(([s, min, max, , boss]) => [s, min, max, 1, boss])); // one a species (a rare spawn on land and in the sky: once)
    const sum = list.reduce((a, r) => a + r[3], 0), room = Math.max(0, 100 - NO_RATES.rare * fixed.length);
    return [...(sum > 0 ? list.map(([s, min, max, share, boss]) => [s, min, max, (share * (fixed.length ? room : 100)) / sum, boss]) : []),
      ...fixed.map(([s, min, max, , boss]) => [s, min, max, NO_RATES.rare, boss])];
  };

  const withRare = (list, rare) => {
    if (!list.length) return [];
    const birds = [], others = [];
    for (const [s, min, max] of finished(rare.map(([s, min, max]) => [s, min, max, 1]))) (LGPE_RATES.birds.includes(s) ? birds : others).push([s, min, max]);
    const room = 100 - (others.length ? LGPE_RATES.rare : 0) - birds.length * LGPE_RATES.bird, sum = list.reduce((a, r) => a + r[3], 0);
    return finished([...list.map(([s, min, max, share]) => [s, min, max, (share * room) / sum]), ...others.map(([s, min, max]) => [s, min, max, LGPE_RATES.rare / others.length]),
      ...birds.map(([s, min, max]) => [s, min, max, LGPE_RATES.bird])], round2);
  };
  const base = id => toID(Dex.species.get(id).baseSpecies);

  const borrowed = (list, dp) => {
    if (!dp) return finished(byStage(list));
    const keys = Array.isArray(dp) ? [''] : dp.by;
    const at = new Map(); // species (and its base) -> its shares by key
    for (const [s, , , share] of Array.isArray(dp) ? dp : dp.rows) for (const id of [s, base(s)]) if (!at.has(id)) at.set(id, Array.isArray(dp) ? [share] : share);
    const known = s => at.get(s) ?? at.get(base(s)) ?? null;

    const missing = list.filter(([s]) => !known(s)), share = missing.length * NO_RATES.rare;
    const lists = keys.map((_, k) => {
      const kept = list.filter(([s]) => known(s)).map(([s, min, max]) => [s, min, max, known(s)[k]]);
      const sum = kept.reduce((a, r) => a + r[3], 0);
      return finished([...kept.map(([s, min, max, x]) => [s, min, max, sum > 0 ? (x * (100 - share)) / sum : 0]), ...missing.map(([s, min, max]) => [s, min, max, NO_RATES.rare])]);
    });
    return byKeys(keys, lists);
  };

  const timed = (part, keep) => {
    if (!part) return [['', []]];
    if (Array.isArray(part)) return [['', part.filter(([s]) => keep(s))]];
    return part.by.map((t, k) => [SV_TIMES[t] ?? t, part.rows.filter(([s, , , times]) => keep(s) && times[k] !== 0).map(([s, min, max]) => [s, min, max, null])]);
  };

  const field = (p, keep) => {
    const alphas = (unpack(p.alpha) ?? []).filter(([s]) => keep(s)).map(([s, min, max]) => [s, min, max, null, 1]);
    const times = timed(unpack(p.wild), keep);
    const sorted = times.map(([key, list]) => [key, list]).sort(([a], [b]) => a.localeCompare(b));
    const lists = sorted.map(([, list]) => (list.length || alphas.length ? finished(withFixed(list.length ? byStage(list) : [], alphas)) : []));
    const table = byKeys(sorted.map(([key]) => key), lists);
    if (Array.isArray(table) || alphas.length) return table;

    const at = new Map();
    sorted.forEach(([, list], k) => { for (const [s, min, max] of list) {
      const r = at.get(s) ?? { min: Infinity, max: -Infinity, mask: 0 };
      r.min = Math.min(r.min, min); r.max = Math.max(r.max, max); r.mask |= 1 << k;
      at.set(s, r);
    } });
    const always = (1 << sorted.length) - 1; // at every time: no mask
    table.weighted = { by: table.by, weights: [...at].map(([s, r]) => [s, r.min, r.max, NO_RATES.stage[stage(s)], ...(r.mask === always ? [] : [r.mask])]).sort((a, b) => b[3] - a[3] || a[0].localeCompare(b[0])) };
    return table;
  };
  const empty = part => !(Array.isArray(part) ? part.length : part?.rows?.length);
  const dpPlaces = new Map((pokeapi[NO_RATES.borrow.bdsp]?.sinnoh ?? []).flatMap(p => p.en.map(name => [placeKey(name), p])));
  const out = {};
  for (const game of ENCOUNTER_GAMES) {
    const g = encounters.games[game];
    const ids = new Set();
    for (const p of g.places) {
      const get = name => unpack(p[name]);
      let land, surf, dexnav = null, spots = null;
      if (game === 'oras') {
        land = finished(get('land') ?? []); surf = finished(get('surf') ?? []);
        const onLand = new Set(land.map(r => r[0]));
        dexnav = (get('dexnav') ?? []).filter(([s]) => !onLand.has(s)).map(([s, min, max]) => [s, min, max]);
      } else if (game === 'bdsp') {
        const dp = dpPlaces.get(placeKey(p.en));
        land = get('land') ? borrowed(get('land'), dp && !empty(dp.land) ? dp.land : null) : [];
        surf = get('surf') ? borrowed(get('surf'), dp?.surf ?? null) : [];
      } else if (game === 'lgpe') {
        const rare = part => ENCOUNTER_RARE[part].flatMap(get).filter(Boolean).map(([s, min, max]) => [s, min, max]);
        const own = lgpeSets.get(p.pokeapi), landRows = ENCOUNTER_LAND.flatMap(name => get(name) ?? []);
        const set = (l, w) => ({ land: withRare(l, rare('land')), surf: withRare(w, rare('surf')) });
        ({ land, surf } = own ? set(own.whole.land, own.whole.surf) : set(landRows.length ? byStage(landRows) : [], get('surf') ? byStage(get('surf')) : []));
        if (own?.areas) spots = Object.fromEntries(Object.entries(own.areas).map(([key, a]) => { const x = set(a.land, a.surf); return [key, { land: x.land, ...(empty(x.surf) ? {} : { surf: x.surf }) }]; }));
      } else {
        land = field(p, s => !water(s)); surf = field(p, water);
      }
      if (empty(land) && empty(surf)) continue;
      const region = p.region ?? g.region;
      const plain = p.en.replace(/^Sea Route/, 'Route');
      let id = p.pokeapi ?? slug(p.en);
      if (ids.has(`${region}|${id}`)) id = `${id}-${p.ids[0]}`;
      ids.add(`${region}|${id}`);
      ((out[game] ??= {})[region] ??= []).push({ id, ko: p.ko ? [p.ko] : [], en: [...new Set([p.en, plain])], ...(p.route ? { route: p.route } : {}), land: empty(land) ? [] : land,
        ...(empty(surf) ? {} : { surf }), ...(dexnav?.length ? { dexnav } : {}), ...(spots ? { areas: spots } : {}) });
    }
  }
  return out;
}

function lgpeTables(text, Dex) {
  const byNum = new Map();
  for (const s of Dex.species.all()) if (s.num > 0 && !s.forme && !byNum.has(s.num)) byNum.set(s.num, s.id);
  const places = new Map();
  for (const r of text ? rows(text) : []) {
    if (!places.has(r.place)) places.set(r.place, new Map());
    const areas = places.get(r.place);
    if (!areas.has(r.area)) areas.set(r.area, new Map());
    const parts = areas.get(r.area);
    if (!parts.has(r.part)) parts.set(r.part, { most: Number(r.max_spawns), versions: new Set(), list: [] });
    const part = parts.get(r.part);
    part.versions.add(r.version_id);
    part.list.push([byNum.get(Number(r.pokemon_id)), Number(r.min_level), Number(r.max_level), Number(r.rate)]);
  }
  const mean = part => part.list.map(([s, min, max, share]) => [s, min, max, share / part.versions.size]);
  const sum = (lists, n) => lists.flat().map(([s, min, max, share]) => [s, min, max, share / n]);
  const out = new Map();
  for (const [id, areas] of places) {
    const sets = [...areas].map(([area, parts]) => {
      const sky = parts.get('sky') ?? (id === 'kanto-route-13' ? { most: 3, versions: new Set(['31']), list: LGPE_RATES.sky.map(([s, share]) => [s, 3, 56, share]) } : null); // no sky table in the source
      const here = [parts.get('ground'), sky].filter(Boolean), most = here.reduce((a, p) => a + p.most, 0);
      return [area, { land: here.flatMap(p => mean(p).map(([s, min, max, share]) => [s, min, max, (share * p.most) / most])), surf: parts.get('water') ? mean(parts.get('water')) : [] }];
    });
    const together = part => { const lists = sets.map(([, set]) => set[part]).filter(l => l.length); return sum(lists, lists.length); };
    out.set(id, { whole: { land: together('land'), surf: together('surf') }, areas: sets.length > 1 ? Object.fromEntries([...(BARE_FLOORS[id] ?? []).map(key => [key, { land: [], surf: [] }]), ...sets]) : null });
  }
  return out;
}

export function buildZone(files, Dex, dexLists, fishing, encounters) {
  const slots = new Map(rows(files['encounter_slots.csv']).map(r => [r.id, r]));
  const areas = new Map(rows(files['location_areas.csv']).map(r => [r.id, r]));
  const locations = new Map(rows(files['locations.csv']).map(r => [r.id, r]));
  const values = new Map(rows(files['encounter_condition_values.csv']).map(r => [r.id, r]));
  const english = new Map(rows(files['location_names.en.csv']).map(r => [r.location_id, r.name]));
  const gamesOfVersion = new Map();
  for (const [game, list] of Object.entries(GAMES)) for (const v of list) gamesOfVersion.set(String(v), [...gamesOfVersion.get(String(v)) ?? [], game]);
  const conditionsOf = new Map();
  for (const r of ['zone', 'surf'].flatMap(kind => rows(files[`encounter_condition_value_map.${kind}.csv`] ?? ''))) {
    if (!conditionsOf.has(r.encounter_id)) conditionsOf.set(r.encounter_id, []);
    conditionsOf.get(r.encounter_id).push(values.get(r.encounter_condition_value_id));
  }
  const showdown = pokeapiSpecies(Dex);

  const keyOf = id => {
    let key = '';
    for (const v of conditionsOf.get(id) ?? []) {
      if (v.identifier.startsWith('weather-')) { key = WEATHERS[v.identifier.slice('weather-'.length)]; if (!key) return null; } // the weather values carry a wrong condition id in the source - read by name
      else if (v.encounter_condition_id === TIME_CONDITION) { if (!TIMES[v.identifier]) return null; key = TIMES[v.identifier]; }
      else if (v.encounter_condition_id === SEASON_CONDITION) key = v.identifier.slice('season-'.length);
      else if (v.identifier === WILD_AREA_BEFORE) continue; // read as before the Hall of Fame
      else if (v.encounter_condition_id === STORY_CONDITION) { if (!STORY_KEPT.has(v.identifier)) return null; }
      else if (v.is_default !== '1') return null;
    }
    return key;
  };

  const tables = new Map();
  for (const [kind, r] of [...rows(files['encounters.zone.csv']).map(r => ['land', r]), ...rows(files['encounters.surf.csv'] ?? '').map(r => ['surf', r])]) {
    const area = areas.get(r.location_area_id), location = locations.get(area.location_id);
    const region = REGION_IDS[location?.region_id];
    const games = (gamesOfVersion.get(r.version_id) ?? []).filter(game => regionsOf(game).includes(region)); // HeartGold's Kanto is not FireRed's
    if (!region || !games.length) continue;
    const key = keyOf(r.id);
    if (key === null) continue;
    const slot = slots.get(r.encounter_slot_id);
    for (const game of games) {
      const id = `${game}|${r.version_id}|${area.id}|${slot.encounter_method_id}`;
      if (!tables.has(id)) tables.set(id, { game, place: location.id, region, kind, area: area.identifier, method: (kind === 'land' ? LAND : SURF)[slot.encounter_method_id], raw: [] });
      tables.get(id).raw.push({ key, rarity: Number(slot.rarity), species: showdown(r.pokemon_id), min: Number(r.min_level), max: Number(r.max_level) });
    }
  }
  for (const t of tables.values()) {
    const keys = [...new Set(t.raw.map(r => r.key))];
    const variantKeys = keys.some(k => SEASONS.includes(k)) ? SEASONS : keys.some(Boolean) ? keys.filter(Boolean) : [''];
    t.variants = new Map(variantKeys.map(k => {
      const here = t.raw.filter(r => r.key === '' || r.key === k);
      const total = here.reduce((sum, r) => sum + r.rarity, 0);
      const species = new Map();
      for (const r of here) {
        const s = species.get(r.species) ?? { share: 0, min: Infinity, max: -Infinity };
        s.share += (100 * r.rarity) / total; s.min = Math.min(s.min, r.min); s.max = Math.max(s.max, r.max);
        species.set(r.species, s);
      }
      return [k, species];
    }));
  }

  const ko = koreanNames(files);
  const games = {}, unnamed = [];
  for (const game of Object.keys(GAMES)) {
    const byPlace = new Map();
    for (const t of tables.values()) {
      if (t.game !== game) continue;
      if (!byPlace.has(t.place)) byPlace.set(t.place, []);
      byPlace.get(t.place).push(t);
    }
    for (const [place, list] of [...byPlace].sort(([a], [b]) => Number(a) - Number(b))) {
      const location = locations.get(place), region = list[0].region;
      const en = english.get(place) ?? location.identifier;
      const plain = en.replace(/^Sea Route/, 'Route');
      const names = [...(ko.get(englishID(plain)) ?? [])];
      const route = /^Route (\d+)$/.exec(plain)?.[1];
      if (!names.length && !route) { if (!unnamed.includes(location.identifier)) unnamed.push(location.identifier); continue; }
      ((games[game] ??= {})[region] ??= []);
      const set = tableSet(list, location.identifier), areas = areaSets(list, location.identifier, set);
      const all = list.filter(t => t.kind === 'land'); // every land row, whatever its ground (the first levels below - not shipped)
      games[game][region].push({ id: location.identifier, ko: names, en: [...new Set([en, plain])], ...(route ? { route: Number(route) } : {}), ...set, ...(areas ? { areas } : {}),
        all: { land: all.length ? placeRows(all) : [], surf: list.length > all.length ? placeRows(list.filter(t => t.kind === 'surf')) : [] } });
    }
  }
  Object.assign(games, encounterGames(encounters, Dex, games, files['lgpe-rates.csv']));

  const regions = {};
  for (const game of Object.keys(GAMES)) for (const [region, places] of Object.entries(games[game] ?? {})) (regions[region] ??= { places: [] }).places.push(...places);

  const lowest = new Map(); // region -> species -> level
  const note = (region, species, level) => {
    if (!lowest.has(region)) lowest.set(region, new Map());
    const m = lowest.get(region);
    m.set(species, Math.min(m.get(species) ?? Infinity, level));
  };
  for (const [region, r] of Object.entries(regions)) for (const p of r.places) for (const [s, min] of allRows(p.all.land)) note(region, s, min);
  const landAnywhere = new Map();
  for (const m of lowest.values()) for (const [s, level] of m) landAnywhere.set(s, Math.min(landAnywhere.get(s) ?? Infinity, level));
  const fishRegions = Object.entries(fishing.regions);
  for (const [region, r] of fishRegions) for (const [i, , min] of [...r.fallback, ...r.places.flatMap(p => p.rows)]) note(region, fishing.species[i], min);
  for (const [region, r] of Object.entries(regions)) for (const p of r.places) for (const [s, min] of allRows(p.all.surf)) note(region, s, min);
  const anywhere = new Map();
  for (const m of lowest.values()) for (const [s, level] of m) anywhere.set(s, Math.min(anywhere.get(s) ?? Infinity, level));
  const stageOf = s => (!s.prevo ? (s.evos?.length ? 0 : 1) : s.evos?.length ? 1 : 2);
  const estimate = id => {
    const s = Dex.species.get(id), bst = Object.values(s.baseStats).reduce((a, b) => a + b, 0);
    return clamp(Math.round(FALLBACK.stage[stageOf(s)] + Math.max(0, bst - FALLBACK.bst.from) / FALLBACK.bst.per), 1, 100);
  };

  const dexNums = (key, section) => {
    const dex = dexLists.dexes.find(d => d.key === key);
    const list = section ? dex?.sections?.find(s => s.key === section)?.list : section === null ? dex?.list : [dex?.list, ...(dex?.sections ?? []).map(s => s.list)].flat();
    if (!list?.length) throw new Error(`${key}${section ? `/${section}` : ''}: data/dex-lists.json 에 없는 도감`);
    return list;
  };
  const byNum = new Map();
  for (const s of Dex.species.all()) if (s.exists && s.num > 0 && !s.forme && s.isNonstandard !== 'CAP' && !byNum.has(s.num)) byNum.set(s.num, s);
  const regionForm = (num, region) => {
    const base = byNum.get(num);
    if (!base) return null;
    const suffix = FORM_SUFFIX[region];
    const form = suffix ? Dex.species.get(`${base.id}${suffix}`) : null;
    return form?.exists && form.isNonstandard !== 'CAP' ? form : base;
  };

  const regionRows = (all, part = 'land') => {
    const list = all.filter(p => allRows(p[part] ?? []).length); // the places that have this part (a surf-only place is not a land place)
    const sums = new Map();
    for (const p of list) for (const [s, min, max, share] of allRows(p[part] ?? [])) {
      const r = sums.get(s) ?? { share: 0, min: Infinity, max: -Infinity };
      r.share += share; r.min = Math.min(r.min, min); r.max = Math.max(r.max, max);
      sums.set(s, r);
    }
    return new Map([...sums].map(([s, r]) => [s, [s, r.min, r.max, round1(r.share / list.length)]]));
  };
  const fished = new Set(fishRegions.flatMap(([, r]) => [...r.fallback, ...r.places.flatMap(p => p.rows)].map(([i]) => fishing.species[i])));

  const moreOf = (region, own, onLand) => {
    const nums = new Set(DEXES[region].flatMap(([key, section]) => dexNums(key, section)));
    const ownNums = new Set([...own.keys()].map(id => Dex.species.get(id).num));
    const more = [];
    for (const num of [...nums].sort((a, b) => a - b)) {
      const s = regionForm(num, region);
      if (!s || ownNums.has(num) || (s.tags ?? []).some(tag => NOT_WILD.has(tag))) continue;
      if (!onLand(s.id) && !onLand(byNum.get(num).id) && (fished.has(s.id) || s.types.includes('Water'))) continue;
      more.push(s.id);
    }
    return more;
  };

  const out = {};
  for (const region of Object.keys(DEXES)) {
    const places = (regions[region]?.places ?? []).map(p => p.all);
    const own = regionRows(places);
    const more = moreOf(region, own, id => landAnywhere.has(id));
    const fishHere = fishing.regions[region] ? [...fishing.regions[region].fallback, ...fishing.regions[region].places.flatMap(p => p.rows)].map(([i]) => fishing.species[i]) : [];
    const firsts = new Map();
    const surfOwn = regionRows(places, 'surf');
    for (const s of new Set([...own.keys(), ...more, ...fishHere, ...surfOwn.keys()])) firsts.set(s, lowest.get(region)?.get(s) ?? anywhere.get(s) ?? estimate(s));
    out[region] = { first: firsts, estimated: [...firsts.keys()].filter(s => lowest.get(region)?.get(s) === undefined && anywhere.get(s) === undefined) };
  }

  const everyPlace = Object.values(regions).flatMap(r => r.places).map(p => p.all);
  const everywhereFirst = new Map([...new Set([...regionRows(everyPlace).keys(), ...fished, ...regionRows(everyPlace, 'surf').keys()])].map(s => [s, anywhere.get(s) ?? estimate(s)]));

  const gameSpecies = Object.values(games).flatMap(g => Object.values(g).flat()).flatMap(p => [...allRows(p.all?.land ?? p.land), ...allRows(p.all?.surf ?? p.surf ?? []), ...(p.dexnav ?? [])].map(r => r[0]));
  const all = new Set([...everywhereFirst.keys(), ...Object.values(out).flatMap(r => [...r.first.keys()]), ...gameSpecies]);
  const species = [...all].sort();
  const index = new Map(species.map((s, i) => [s, i]));
  const packed = list => list.map(([s, ...rest]) => [index.get(s), ...rest]);
  const packLand = land => (Array.isArray(land) ? packed(land) : land.weighted ? { by: land.by, weights: packed(land.weighted.weights) } : { by: land.by, rows: packed(land.rows) });
  const packSet = ({ land, surf, open, flowers, swamp, shake, roam, surfShake, surfRoam, ...rest }) => ({ ...rest, land: packLand(land), ...(surf ? { surf: packLand(surf) } : {}),
    ...(open ? { open: packLand(open) } : {}), ...(flowers ? { flowers: flowers.map(packLand) } : {}), ...(swamp ? { swamp: packLand(swamp) } : {}),
    ...(shake ? { shake: Object.fromEntries(Object.entries(shake).map(([k, l]) => [k, packLand(l)])) } : {}), ...(roam ? { roam: packLand(roam) } : {}),
    ...(surfShake ? { surfShake: packLand(surfShake) } : {}), ...(surfRoam ? { surfRoam: packLand(surfRoam) } : {}) });
  const packPlace = ({ all: _all, dexnav, areas: spots, ...p }) => ({ ...packSet(p), ...(dexnav ? { dexnav: packed(dexnav) } : {}),
    ...(spots ? { areas: Object.fromEntries(Object.entries(spots).map(([k, set]) => [k, packSet(set)])) } : {}) });
  const firstsOf = map => [...map].sort(([a], [b]) => index.get(a) - index.get(b)).map(([s, level]) => [index.get(s), level]);
  return {
    source: `PokeAPI ${COMMIT.slice(0, 12)} data/v2/csv encounters (땅·파도타기 줄, 게임마다) + data/encounters.json (ORAS·레츠고·BDSP·SV·Z-A) + PKHeX 장소 이름 글 (tools/build-zone.mjs)`,
    note: '야생 구역 표. row = [species 번호, 최저 레벨, 최고 레벨, 그 장소 땅 표에서 차지한 몫 % (, 1 = Z-A 오야붕 - 야생 보스)]. games.<게임>.<지방>.places = 그 게임의 땅·파도타기 만남이 있는 장소(ko·en 이름, route 도로 번호), land = 땅 줄 목록 (파도타기만 있는 곳은 빈 목록) 또는 { 시간(morning·day·dusk·night) / 가라르 날씨(normal·raining …): 줄 목록 }, '
      + 'surf = 파도타기 줄 (land 와 같은 모양, 물 구역 탐사 — 있는 곳만), dexnav = ORAS 도감내비로만 찾는 종 [species 번호, 최저, 최고] (찾기로만). 시간대마다 다른 SV 표는 { by, weights: [[species 번호, 최저, 최고, 진화 단계 무게 16·8·1, 나오는 시간 비트 (by 의 k 번째 = 1<<k, 없으면 늘)]] } (몫은 플레이 때 그 시간에 나오는 줄의 무게로 나눔). 비율 없는 게임(SV·Z-A)은 진화 단계 16:8:1, 오야붕 한 종 1%, 레츠고는 자기 비율(data/sources/lgpe-rates: 땅과 하늘은 한 번에 뜨는 최대 수대로, 드문 출현 합쳐 0.5%, 전설의 새 한 종 0.05%), BDSP 는 DP 비율 + DP 에 없는 종 1% (tools/build-zone.mjs NO_RATES). '
      + '서로 다른 땅의 표는 섞지 않음: land = 풀숲(가라르는 튀어나오는 표와 보이는 표 반반), open = 가라르 보이는 표만 (풀숲이 아닌 지형), flowers = 꽃 색마다 한 표 (bloom 1 = 그곳 땅이 꽃밭뿐), swamp = 늪, shake.grass·cave = 흔들리는 풀숲·흙먼지, surfShake = 물거품, roam·surfRoam = 돌아다니는 고정 포켓몬 (하루 한 번), areas.<층·구역> = 그 층의 표 (land 와 같은 이름들). bw2 = 블랙2·화이트2 시대의 하나. '
      + 'by 가 계절(spring·summer·autumn·winter)인 표 = 하나의 계절. 장소를 모르면 표가 없음 (카드를 띄우지 않음). '
      + 'regions.<지방>.first = [species 번호, 처음 레벨] (그 지방 PokeAPI 게임들(GAMES) 땅·파도타기·낚시 표의 가장 낮은 레벨, 없으면 다른 지방, 없으면 진화 단계·종족값 — estimated) — 낚시 대체 목록의 종 포함 (story/wild-bands.mjs). '
      + 'everywhereFirst = 지방을 모를 때의 처음 레벨. tools/build-zone.mjs 로 만든다 (손으로 고치지 않는다). 읽기: story/zone.mjs',
    species,
    regions: Object.fromEntries(Object.entries(out).map(([region, r]) => [region, {
      first: firstsOf(r.first),
      estimated: r.estimated.map(s => index.get(s)).sort((a, b) => a - b),
    }])),
    games: Object.fromEntries(Object.entries(games).map(([game, byRegion]) => [game, Object.fromEntries(Object.entries(byRegion).map(([region, places]) => [region, { places: places.map(packPlace) }]))])),
    everywhereFirst: firstsOf(everywhereFirst),
    unnamed,
  };
}

/** One line per place (a short diff when the sources change) */
export const serialize = table => `{"source":${JSON.stringify(table.source)},"note":${JSON.stringify(table.note)},\n"species":${JSON.stringify(table.species)},\n"regions":{\n`
  + Object.entries(table.regions).map(([r, rest]) => `${JSON.stringify(r)}:{` + Object.entries(rest).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n') + '}').join(',\n')
  + '\n},\n"games":{\n' + Object.entries(table.games).map(([game, byRegion]) => `${JSON.stringify(game)}:{\n` + Object.entries(byRegion).map(([r, { places, ...rest }]) => `${JSON.stringify(r)}:{"places":[\n${places.map(p => JSON.stringify(p)).join(',\n')}\n]`
    + Object.entries(rest).map(([k, v]) => `,\n${JSON.stringify(k)}:${JSON.stringify(v)}`).join('') + '}').join(',\n') + '}').join(',\n')
  + `\n},\n"everywhereFirst":${JSON.stringify(table.everywhereFirst)},\n"unnamed":${JSON.stringify(table.unnamed)}}\n`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--fetch')) await fetchSources();
  const { Dex } = require(resolve(root, 'vendor/pokemon-showdown/dist/sim/index.js'));
  const dexLists = JSON.parse(readFileSync(resolve(root, 'data/dex-lists.json'), 'utf8'));
  const fishing = JSON.parse(readFileSync(resolve(root, 'data/fishing.json'), 'utf8'));
  const encounters = JSON.parse(readFileSync(resolve(root, ENCOUNTERS), 'utf8'));
  const table = buildZone(readSources(), Dex, dexLists, fishing, encounters);
  const text = serialize(table);
  writeFileSync(resolve(root, OUT), text);
  const counts = Object.entries(table.games).map(([game, byRegion]) => `${game} ${Object.entries(byRegion).map(([r, { places }]) => `${r} ${places.length}곳`).join('·')}`).join(', ');
  console.log(`${OUT}: ${(text.length / 1024).toFixed(1)}KB, 종 ${table.species.length} — ${counts}${table.unnamed.length ? ` (이름 없어 뺀 곳: ${table.unnamed.join(', ')})` : ''}`);
}
