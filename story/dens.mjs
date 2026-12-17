import DENS_TABLE from '../data/dens.json' with { type: 'json' };
import CRYSTAL_TABLE from '../data/tera-crystals.json' with { type: 'json' };
import { RAID, STARS, TERA_RAID, TERA_STARS, raidRule, raidOpen } from '../engine/raid.mjs';
import { ruleGen } from '../engine/generation.mjs';
import { STATS } from '../engine/mon.mjs';
import { hashKey, messageId } from './blocks.mjs';
import { isDen } from './zone-ledger.mjs';
import { latestScene, sceneAt } from './scene.mjs';
import { storyDay } from './shop.mjs';
import { machinesOf } from './item-info.mjs';
import { TR_STANDARD } from './machine-standards.mjs';
import { gimmicksFor } from './gimmicks.mjs';
import { eggMovesOf } from '../engine/breeding.mjs';
import { badgeCountIn, earnedBadges } from './badges.mjs';
import { HERBA_MYSTICA, OUTSIDE_ITEMS, isTr } from './items.mjs';
import { rulesAt } from './setting-changes.mjs';

export const DENS = Object.freeze({
  glow: Object.freeze({ one: 20, from: 5, most: 50 }),
  rare: 12.5,
  stars: Object.freeze([[0, [1]], [1, [1, 2]], [3, [1, 2, 3]], [4, [2, 3]], [6, [3, 4]], [8, [3, 4, 5]]].map(Object.freeze)),
  levelFix: 10,
  rarePerfect: 1,
  hidden: Object.freeze({ from: 3, normal: 'wild', rare: Object.freeze([1, 3]), dlcRare: Object.freeze([1, 1]) }),
  shiny: Object.freeze([1, 4096]),
  lostMessages: 10,
  windowMessages: 10,
  gmax: Object.freeze({ from: 4, normal: 11, rare: 22 }),
  eggMove: Object.freeze({ 1: 0, 2: 0, 3: 3, 4: 5, 5: 10 }),
});

const frozenTable = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([k, v]) => [k, Object.freeze(v.map(pair => Object.freeze(pair)))])));
export const DEN_REWARDS = Object.freeze({
  candies: frozenTable({ 1: [['expcandyxs', 5], ['expcandys', 1]], 2: [['expcandys', 5], ['expcandym', 1]], 3: [['expcandym', 5], ['expcandyl', 1]],
    4: [['expcandym', 2], ['expcandyl', 3]], 5: [['expcandyl', 2], ['expcandyxl', 1]] }),
  rareCandies: frozenTable({ 1: [['expcandyxs', 7], ['expcandys', 2]], 2: [['expcandys', 7], ['expcandym', 2]], 3: [['expcandym', 7], ['expcandyl', 2]],
    4: [['expcandym', 3], ['expcandyl', 5]], 5: [['expcandyl', 3], ['expcandyxl', 3]] }),
  dynamaxCandy: Object.freeze({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 2 }),
  rareDynamaxCandy: Object.freeze({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 3 }),
  trs: Object.freeze({ 1: 1, 2: 1, 3: 2, 4: 3, 5: 3 }),
  bottleCap: Object.freeze({ 1: 0, 2: 0, 3: 1, 4: 2, 5: 3 }),
  rareCandy: Object.freeze({ from: 3, percent: 25 }),
  berries: Object.freeze({ count: 2, percent: 80, from: Object.freeze(['oranberry', 'sitrusberry', 'lumberry', 'leppaberry', 'cheriberry', 'chestoberry', 'pechaberry',
    'rawstberry', 'aspearberry', 'persimberry']) }),
  treasures: Object.freeze({ percent: Object.freeze({ 1: 20, 2: 25, 3: 30, 4: 35, 5: 50 }), from: Object.freeze(['nugget', 'pearl', 'bigpearl', 'starpiece', 'bignugget', 'cometshard']) }),
});

const marked = (source, value) => Object.freeze({ source, value: Object.freeze(value) });
export const TERA_REWARDS = Object.freeze({
  shards: marked('original', { 1: Object.freeze([0, 0]), 2: Object.freeze([0, 0]), 3: Object.freeze([1, 2]), 4: Object.freeze([1, 3]), 5: Object.freeze([2, 4]),
    6: Object.freeze([3, 6]) }),
  shards7: marked('ours', Object.freeze([14, 14])),
  candies: marked('draft', [['expcandyxs', 5, 'expcandys', 1], ['expcandys', 5, 'expcandym', 1], ['expcandym', 5, 'expcandyl', 1], ['expcandym', 2, 'expcandyl', 3],
    ['expcandyl', 2, 'expcandyxl', 1], ['expcandyl', 4, 'expcandyxl', 2], ['expcandyl', 6, 'expcandyxl', 3]].map(row => Object.freeze(row))),
  rates: marked('draft', Object.fromEntries(Object.entries({
    candy: [50, 55, 60, 65, 70, 75, 80], shards: [20, 25, 30, 35, 40, 45, 50], berry: [60, 60, 60, 50, 40, 30, 25], treasure: [20, 25, 30, 40, 50, 60, 70],
    training: [30, 35, 40, 45, 50, 60, 70], ppup: [0, 0, 5, 10, 15, 20, 25], rarecandy: [0, 0, 10, 15, 20, 25, 30], bottlecap: [0, 0, 0, 0, 5, 10, 15],
    abilitycapsule: [0, 0, 0, 0, 5, 8, 10], abilitypatch: [0, 0, 0, 0, 0, 2, 3],
  }).map(([key, rates]) => [key, Object.freeze(rates)]))),
  herba: marked('ours', { rate: Object.freeze([0, 0, 0, 0, 10, 14, 14]), from: Object.freeze(Object.keys(HERBA_MYSTICA)) }),
  shardBonus: marked('draft', [1, 1, 2, 2, 3, 4, 5]),
  candyBonus: marked('draft', [1, 1, 1, 2, 2, 2, 3]),
  pools: marked('draft', {
    berries: Object.freeze(['oranberry', 'sitrusberry', 'cheriberry', 'chestoberry', 'pechaberry', 'rawstberry', 'aspearberry', 'persimberry']),
    treasures: Object.freeze([Object.freeze(['tinymushroom', 'pearl', 'stardust']), Object.freeze(['bigmushroom', 'bigpearl', 'nugget', 'starpiece']),
      Object.freeze(['nugget', 'bignugget', 'balmmushroom', 'pearlstring', 'cometshard'])]),
    vitamins: Object.freeze(['hpup', 'protein', 'iron', 'calcium', 'zinc', 'carbos']),
  }),
});

const roll = seed => parseInt(hashKey(seed), 36) / 36 ** 6 % 1;
const pickOf = (list, seed) => list[Math.floor(roll(seed) * list.length) % list.length];
const intIn = ([low, high], seed) => low + (Math.floor(roll(seed) * (high - low + 1)) % (high - low + 1));

/** A zone place's dens (data/dens.json) | null */
export const denZone = place => (place && Object.hasOwn(DENS_TABLE.zones, place) ? DENS_TABLE.zones[place] : null);

/** % of a day a zone of this many dens glows */
export function glowPercent(dens) {
  const { one, from, most } = DENS.glow;
  if (!(dens >= 1)) return 0;
  return dens >= from ? most : one + ((most - one) * (dens - 1)) / (from - 1);
}

/** The AI messages up to message i (counting it when it is one) */
const aiCount = (chat, i) => (chat?.message ?? []).slice(0, i + 1).filter(m => m?.role === 'char').length;

export function denDay(chat, i) {
  return dayOf(latestScene(chat, i)?.date, aiCount(chat, i));
}

function dayOf(date, ai) {
  const day = storyDay(date);
  return day !== null ? { key: `d${day}`, dated: true, ai } : { key: `w${Math.floor(Math.max(0, ai - 1) / DENS.windowMessages)}`, dated: false, ai };
}

function denDays(chat) {
  const messages = chat?.message ?? [];
  const scene = sceneAt(chat);
  const counts = [0], days = new Map();
  const statusDates = scene.ours ? null : new Array(messages.length);
  const dateAt = i => {
    if (scene.ours) return scene.latest(i)?.date;
    // The latest status window replaces the old one even when it omits the date.
    let at = i;
    for (; at >= 0 && statusDates[at] === undefined; at--) {
      const status = scene.in(at);
      if (status) { statusDates[at] = status.date ?? null; break; }
    }
    const date = statusDates[at] ?? null;
    statusDates.fill(date, at + 1, i + 1);
    return date;
  };
  return i => {
    if (!Number.isInteger(i) || i < -1) return denDay(chat, i);
    const end = Math.min(i + 1, messages.length);
    if (days.has(end)) return days.get(end);
    for (let k = counts.length - 1; k < end; k++) counts.push(counts[k] + (messages[k]?.role === 'char' ? 1 : 0));
    const day = dayOf(dateAt(end - 1), counts[end]);
    days.set(end, day);
    return day;
  };
}

export function denStars(badges, top, seed) {
  const list = [...DENS.stars].reverse().find(([from]) => badges >= from)[1];
  let stars = pickOf(list, `${seed}:stars`);
  const [low, high] = RAID.levels.value[stars];
  if (Number.isFinite(top) && top >= high + DENS.levelFix && stars < 5) stars++;
  else if (Number.isFinite(top) && top < low - DENS.levelFix && stars > 1) stars--;
  return stars;
}

/** Species of a star table, by share (seeded) | null */
function drawSpecies(rows, seed) {
  const total = rows.reduce((sum, [, share]) => sum + share, 0);
  if (!total) return null;
  let at = roll(seed) * total;
  for (const [id, share] of rows) { at -= share; if (at < 0) return id; }
  return rows.at(-1)[0];
}

const isGmaxId = id => /gmax$/.test(id);
const gmaxBase = id => id.replace(/gmax$/, '');

const GMAX_SPECIES = new Set(Object.values(DENS_TABLE.zones).flatMap(zone => [zone.common, zone.rare].flatMap(Object.values).flat())
  .filter(([id]) => isGmaxId(id)).map(([id]) => gmaxBase(id)));

function folded(rows) {
  const out = new Map();
  for (const [id, share] of rows ?? []) out.set(gmaxBase(id), (out.get(gmaxBase(id)) ?? 0) + share);
  return [...out];
}

function rareRows(zone, stars) {
  const common = new Set(folded(zone.common[stars]).map(([id]) => id));
  const rows = folded(zone.rare[stars]).filter(([id]) => !common.has(id));
  return rows.length ? rows : folded(zone.rare[stars]);
}

/** 31 IVs at n stats (seeded), the others 0-31 */
function denIvs(n, seed) {
  const stats = [0, 1, 2, 3, 4, 5];
  const perfect = new Set();
  while (perfect.size < Math.min(6, n)) perfect.add(stats.filter(s => !perfect.has(s))[Math.floor(roll(`${seed}:iv${perfect.size}`) * (6 - perfect.size)) % (6 - perfect.size)]);
  return stats.map(s => (perfect.has(s) ? 31 : Math.floor(roll(`${seed}:ivs${s}`) * 32) % 32));
}

export function denContent(place, day, { badges = 0, top = null, dex = null, rare = null } = {}) {
  const zone = denZone(place);
  if (!zone) return null;
  const seed = `den|${place}|${day}`;
  let stars = denStars(badges, top, seed);
  // a star with no table here: the nearest one that has
  const has = s => (zone.common[s]?.length ?? 0) > 0;
  if (!has(stars)) stars = [1, 2, 3, 4, 5].filter(has).sort((a, b) => Math.abs(a - stars) - Math.abs(b - stars))[0] ?? null;
  if (!stars) return null;
  const isRare = rare ?? roll(`${seed}:rare`) * 100 < DENS.rare;

  const rows = isRare ? rareRows(zone, stars) : folded(zone.common[stars]);
  const gmaxRows = stars >= DENS.gmax.from ? rows.filter(([id]) => GMAX_SPECIES.has(id)) : [];
  const gigantamax = gmaxRows.length > 0 && roll(`${seed}:gmax`) * 100 < (isRare ? DENS.gmax.rare : DENS.gmax.normal);
  const species = drawSpecies(gigantamax ? gmaxRows : rows, `${seed}:species`);
  if (!species) return null;
  const level = intIn(RAID.levels.value[stars], `${seed}:level`);
  const { ivs, hidden, ability, shiny, eggMove } = denBoss(seed, { stars, rare: isRare, dlc: zone.dlc, species, dex });
  return { place, day, stars, rare: isRare, species, gigantamax, level, ivs, hidden, ...(ability ? { ability } : {}), shiny, ...(eggMove ? { eggMove: true } : {}),
    ...(zone.dlc ? { dlc: zone.dlc } : {}) };
}

function denBoss(seed, { stars, rare, dlc = null, species, dex = null }) {
  const eggMove = roll(`${seed}:eggmove`) * 100 < (DENS.eggMove[stars] ?? 0);
  const ivs = denIvs(RAID.perfectIvs.value[stars] + (rare ? DENS.rarePerfect : 0), seed);
  const odds = rare && dlc ? DENS.hidden.dlcRare : rare && stars >= DENS.hidden.from ? DENS.hidden.rare : null;
  const abilities = dex?.species.get(species)?.abilities ?? {}, hiddenName = abilities.H ?? null;
  const hidden = !!odds && !!hiddenName && roll(`${seed}:hidden`) * odds[1] < odds[0];

  const others = [abilities[0], abilities[1]].filter(Boolean);
  const ability = hidden ? hiddenName : odds && hiddenName && others.length ? pickOf(others, `${seed}:ability`) : null;
  const shiny = Math.floor(roll(`${seed}:shiny`) * DENS.shiny[1]) < DENS.shiny[0];
  return { ivs, hidden, ability, shiny, eggMove };
}

export function denGlows(place, day, usePlaceOdds = true) {
  const zone = denZone(place);
  if (!zone) return false;
  const percent = (usePlaceOdds ? zone.glow : undefined) ?? glowPercent(zone.dens);
  return roll(`den|${place}|${day}:glow`) * 100 < percent;
}

export const TERA_CRYSTALS = Object.freeze({
  glow: 50,
  stars: Object.freeze([[0, { 1: 80, 2: 20 }], [3, { 1: 30, 2: 40, 3: 30 }], [6, { 1: 20, 2: 20, 3: 30, 4: 30 }], [8, { 3: 40, 4: 35, 5: 25 }]]
    .map(([from, odds]) => Object.freeze([from, Object.freeze(odds)]))),
  unlocked: Object.freeze({ badges: 8, champion: 'paldea-champion', odds: Object.freeze({ 3: 30, 4: 40, 5: 30 }) }),
  types: Object.freeze(['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost',
    'Dragon', 'Dark', 'Steel', 'Fairy']),
});

const BLUEBERRY = new Set(CRYSTAL_TABLE.places.blueberry);

export const crystalRegion = (region, place) => (region === 'kitakami' ? 'kitakami' : region === 'paldea' ? (BLUEBERRY.has(place) ? 'blueberry' : 'paldea') : null);

const crystalPlace = (crystal, place) => place ?? crystal;

export const crystalsUnlocked = state => badgeCountIn(state, 'paldea') >= TERA_CRYSTALS.unlocked.badges && earnedBadges(state).includes(TERA_CRYSTALS.unlocked.champion);

export function crystalStars(badges, unlocked, seed) {
  const odds = Object.entries(unlocked ? TERA_CRYSTALS.unlocked.odds : [...TERA_CRYSTALS.stars].reverse().find(([from]) => badges >= from)[1]);
  return Number(drawSpecies(odds, `${seed}:stars`));
}

// Preserve the old list and its order for messages before raidPlaceOdds013.
const BLACK_PLACES = Object.fromEntries(Object.entries(CRYSTAL_TABLE.places).map(([region, ids]) =>
  [region, ids.filter(id => CRYSTAL_TABLE.glow[region][id] > 0)]));
export const blackPlace = (crystal, day, usePlaceOdds = true) => pickOf((usePlaceOdds ? BLACK_PLACES : CRYSTAL_TABLE.places)[crystal], `crystal|${crystal}|${day}:black`);

export function crystalGlows(crystal, place, day, unlocked = false, usePlaceOdds = true) {
  if (unlocked && place === blackPlace(crystal, day, usePlaceOdds)) return true;
  const odds = usePlaceOdds && Object.hasOwn(CRYSTAL_TABLE.glow[crystal] ?? {}, place) ? CRYSTAL_TABLE.glow[crystal][place] : null;
  if (odds === 0) return false;
  let percent = odds ?? TERA_CRYSTALS.glow;
  if (unlocked && odds !== null) {

    const places = BLACK_PLACES[crystal].length;
    percent = (odds * places - 100) / (places - 1);
  }
  return roll(`crystal|${crystal}|${place}|${day}:glow`) * 100 < percent;
}

const crystalRows = (crystal, stars) => (CRYSTAL_TABLE.regions[crystal]?.[stars] ?? []).map((row, k) => [k, row[5] === 'sv' ? 2 : 1]);

function crystalAbility(species, allowed, seed, dex) {
  const abilities = dex?.species.get(species)?.abilities ?? {};
  const keys = { 0: ['0', '1'], 1: ['0', '1', 'H'], 2: ['0'], 3: ['1'], 4: ['H'] }[allowed] ?? ['0', '1'];
  const names = [...new Set(keys.map(k => abilities[k]).filter(Boolean))];
  if (!names.length) return { ability: null, hidden: false };
  const ability = pickOf(names, `${seed}:ability`);
  return { ability, hidden: ability === abilities.H && abilities.H !== abilities[0] && abilities.H !== abilities[1] };
}

export function crystalContent(crystal, place, day, { badges = 0, unlocked = false, usePlaceOdds = true, dex = null } = {}) {
  if (!CRYSTAL_TABLE.regions[crystal]) return null;
  const key = crystalPlace(crystal, place), seed = `crystal|${crystal}|${key}|${day}`;
  const black = unlocked && key === blackPlace(crystal, day, usePlaceOdds);
  const stars = black ? 6 : crystalStars(badges, unlocked, seed);
  const at = drawSpecies(crystalRows(crystal, stars), `${seed}:species`);
  if (at === null) return null;
  const [species, caught, perfect, allowed, gender, , moves] = CRYSTAL_TABLE.regions[crystal][stars][at];
  const level = TERA_RAID.levels.value[stars];
  const { ability, hidden } = crystalAbility(species, allowed, seed, dex);
  const shiny = Math.floor(roll(`${seed}:shiny`) * DENS.shiny[1]) < DENS.shiny[0];
  return { kind: 'tera', crystal, place: key, day, stars, species, level, ...(caught !== level ? { catchLevel: caught } : {}), teraType: pickOf(TERA_CRYSTALS.types, `${seed}:tera`),
    ivs: denIvs(perfect, seed), hidden, ...(ability ? { ability } : {}), ...(gender ? { gender } : {}), moves: [...moves], shiny, ...(black ? { black: true } : {}) };
}

function denRecords(chat, actions, place) {
  const index = new Map((chat?.message ?? []).map((m, i) => [messageId(m, i), i]));
  const out = { challenges: [], wishes: [] };
  for (const action of actions ?? []) {
    const record = action?.type === 'zone' ? action.ops?.[0]?.zone : null;
    if (!isDen(record) || record.place !== place || !index.has(record.at)) continue;
    (record.got === 'den' ? out.challenges : out.wishes).push({ record, index: index.get(record.at), time: action.at });
  }
  return out;
}

export function denAt(chat, i, { place, region, state = null, actions = [], top = null, dex = null, battleOf = () => null, spec = null } = {}) {
  const crystal = crystalRegion(region, place);
  if (!crystal && (region !== 'galar' || !denZone(place))) return null;
  if (spec && !raidOpen(spec, crystal ? 'tera' : 'max').ok) return null;
  const key = crystal ? crystalPlace(crystal, place) : place;
  const { challenges, wishes } = denRecords(chat, actions, key);
  const dayAt = challenges.length || (!crystal && wishes.length) ? denDays(chat) : at => denDay(chat, at);
  const day = dayAt(i);
  const today = challenges.filter(c => dayAt(c.index).key === day.key);
  const last = challenges.at(-1) ?? null;
  const readAt = rulesAt(chat);
  const cleared = challenge => {
    const outcome = battleOf(challenge.record)?.outcome;
    return outcome === 'capture' || (outcome === 'win' && readAt(challenge.index, challenge.time).denWins013);
  };
  if (today.some(cleared)) return null;

  const lostStays = last && !cleared(last) && battleOf(last.record)?.phase !== 'discarded'
    && (day.dated ? dayAt(last.index).key === day.key : day.ai - dayAt(last.index).ai < DENS.lostMessages);
  const wished = !crystal && wishes.some(w => dayAt(w.index).key === day.key);
  const unlocked = !!crystal && !!state && crystalsUnlocked(state);
  const placeOdds = readAt(i).raidPlaceOdds013;
  const glows = crystal ? crystalGlows(crystal, key, day.key, unlocked, placeOdds) : denGlows(place, day.key, placeOdds);
  const lit = lostStays ? 'lost' : wished ? 'wish' : glows ? 'day' : null;
  if (!lit) return null;

  const badges = state ? badgeCountIn(state, crystal ? 'paldea' : 'galar') : 0;
  const content = lostStays ? contentOf(last.record)
    : crystal ? crystalContent(crystal, place, day.key, { badges, unlocked, usePlaceOdds: placeOdds, dex }) : denContent(place, day.key, { badges, top, dex });
  if (!content) return null;
  const challenge = lostStays || today.length ? (lostStays ? last : today.at(-1)) : null;
  const battle = challenge ? battleOf(challenge.record) : null;
  return { ...content, lit, challenge: challenge?.record ?? null, battle: battle?.key ?? null, phase: battle?.phase ?? null, outcome: battle?.outcome ?? null };
}

/** The den's content kept in its challenge record */
const CONTENT_KEYS = ['kind', 'teraType', 'place', 'day', 'stars', 'rare', 'species', 'gigantamax', 'level', 'ivs', 'hidden', 'ability', 'shiny', 'eggMove', 'dlc',
  'crystal', 'catchLevel', 'gender', 'moves', 'black'];
export const contentOf = record => Object.fromEntries(CONTENT_KEYS.filter(k => record?.[k] !== undefined).map(k => [k, record[k]]));

function denMoves(den, { dex = null, learnset = null } = {}) {
  if (!den?.eggMove || !dex || !learnset) return null;
  const eggs = eggMovesOf(dex, den.species);
  if (!eggs.length) return null;
  const egg = pickOf(eggs, `${den.seed ?? `den|${den.place}|${den.day}`}:eggmoveid`);
  const recent = [];
  for (const [at, move] of learnset(den.species) ?? []) {
    if (at < 1 || at > den.level || move === egg) continue;
    const k = recent.indexOf(move);
    if (k >= 0) recent.splice(k, 1);
    recent.push(move);
  }
  const four = recent.slice(-4);
  return [egg, ...(four.length === 4 ? four.slice(1) : four)].map(m => dex.moves.get(m).name ?? m);
}

export function denBlock(den, { name, terrain, dex = null, learnset = null }) {

  const moves = den.kind === 'tera' && den.moves?.length ? den.moves.map(m => dex?.moves.get(m).name ?? m) : denMoves(den, { dex, learnset });
  const fields = [den.ability && `ability ${den.ability}`, moves && `moves ${moves.join(', ')}`, `ivs ${den.ivs.join('/')}`, den.shiny && 'shiny',
    den.kind === 'tera' && den.gender && `gender ${den.gender}`].filter(Boolean);
  const who = den.gigantamax ? `gigantamax ${name}` : name;
  return `<pkb-battle>\nopponent: wild\nplace: ${terrain}\npokemon: ${who} Lv${den.level}${fields.map(f => ` | ${f}`).join('')}\n</pkb-battle>`;
}

// -- A raid from the AI's battle block ---------------------

export function blockDen(battle, key, { dex = null, dlc = null } = {}) {
  const stars = battle?.raid, mon = battle?.team?.[0], tera = battle?.raidKind === 'tera';
  if (!(tera ? TERA_STARS : STARS).includes(stars) || battle.wild !== true || battle.team.length !== 1 || !mon?.species) return null;
  const seed = `raidblock|${key}`, rare = !!battle.raidRare, species = String(mon.species).toLowerCase().replace(/[^a-z0-9]/g, '');

  if (tera) return { kind: 'tera', place: null, day: null, seed, stars, rare: false, species, level: mon.level,
    teraType: mon.teraType ?? dex?.species.get(species)?.types?.[0] ?? 'Normal', ivs: denIvs(TERA_RAID.perfectIvs.value[stars], seed), hidden: false, shiny: false };
  const { ivs, hidden, ability, shiny, eggMove } = denBoss(seed, { stars, rare, dlc, species, dex });
  return { place: null, day: null, seed, stars, rare, species, gigantamax: !!mon.gigantamax, level: mon.level, ivs, hidden, ...(ability ? { ability } : {}), shiny,
    ...(eggMove ? { eggMove: true } : {}), ...(rare && dlc ? { dlc } : {}) };
}

export function raidBlockBattle(battle, den, { dex = null, learnset = null } = {}) {
  if (!den || !battle?.team?.length) return battle;
  const [boss, ...rest] = battle.team;
  const moves = boss.moves?.length ? null : denMoves(den, { dex, learnset })?.map(name => dex.moves.get(name).id); // ids, as the block reads them
  const ability = den.ability && !boss.ability ? dex?.abilities.get(den.ability)?.id ?? null : null; // as the block reads it (an id)
  const set = { ...boss, ...(boss.ivs || boss.perfectIvs ? {} : { ivs: Object.fromEntries(STATS.map((s, i) => [s, den.ivs[i]])) }), ...(ability ? { ability } : {}),
    ...(moves ? { moves } : {}), ...(den.shiny && boss.shiny === undefined ? { shiny: true } : {}) };
  return { ...battle, team: [set, ...rest] };
}

export const denRecord = ({ at, key, den, block }) => ({ at, key, n: 0, got: 'den', ...contentOf(den), block });

export const denWishRecord = ({ at, key, place }) => ({ at, key, n: 0, got: 'denwish', place });

export function raidSpec(spec, den, { myRows = null, rule = null } = {}) {

  const tera = den.kind === 'tera', gimmick = tera ? 'tera' : 'dynamax';
  const mine = myRows ? gimmicksFor(myRows, { rule, region: tera ? 'paldea' : 'galar', dynamax: !tera }).filter(g => !tera || g !== 'dynamax') : null;

  const partners = (spec.partners?.length > 1 ? spec.partners : spec.partner ? [spec.partner] : []).filter(p => p?.team?.length).slice(0, RAID.partnerSlots.value.length - 1)
    .map(p => ({ ...p, team: p.team.map(({ heldGimmick: _, ...member }) => member) })); // a raid's partners use no gimmick of their own (director/index.js)
  const { partners: _, partner: __, double: ___, ...rest } = spec;

  const open = tera ? (spec.gimmicksOpen ?? []).filter(g => g !== 'dynamax') : spec.gimmicksOpen ?? [];
  return { ...rest, raid: { ...(tera ? { kind: 'tera' } : {}), stars: den.stars, slots: RAID.slots.value, revive013: true, ...(tera ? { teraStun014: true } : {}) }, wild: true, dynamaxHere: !tera,
    ...(tera ? { p2: { ...spec.p2, team: spec.p2.team.map(member => ({ ...member, noTera: false, trainerGimmicks: ['tera'], set: { ...member.set, teraType: den.teraType } })) } } : {}),
    ...(partners.length ? { partner: partners } : {}),
    ...(mine ? { myGimmicks: mine, gimmicksOpen: [...new Set([...open, ...mine, gimmick])] } : {}) };
}

export const raidsOpenAt = (spec, reading = null, kind = 'max') => (kind === 'tera'

  ? raidOpen(spec, 'tera').ok && reading?.teraRaids013 !== false
  : raidRule(spec).ok && (ruleGen(spec) !== 'champions' || reading?.champRaid013 !== false));

export function blockRaidSpec(spec, den, { reading = null, ...options } = {}) {
  const raid = raidSpec(spec, den, options);
  return raidsOpenAt(raid, reading, den.kind === 'tera' ? 'tera' : 'max') ? raid : null;
}

const bagKnows = dex => id => Object.hasOwn(OUTSIDE_ITEMS, id) || isTr(id) || id === 'rarecandy' || !!dex?.items.get(id)?.exists;

export function denRewards(den, { seed, dex, bossTypes = [], known = bagKnows(dex), herba = true }) {
  const out = new Map();
  const add = (id, n = 1) => { if (id && n > 0 && known(id)) out.set(id, (out.get(id) ?? 0) + n); };
  if (den.kind === 'tera') return teraRewards(den, { seed, known, herba });
  const s = den.stars, rare = !!den.rare, chance = p => p;
  for (const [id, n] of (rare ? DEN_REWARDS.rareCandies : DEN_REWARDS.candies)[s]) add(id, n);
  add('dynamaxcandy', (rare ? DEN_REWARDS.rareDynamaxCandy : DEN_REWARDS.dynamaxCandy)[s]);

  const trs = machinesOf(TR_STANDARD).filter(m => m.kind === 'tr' && bossTypes.includes(dex?.moves.get(m.move)?.type));
  for (let k = 0, left = [...trs]; k < (DEN_REWARDS.trs[s] ?? 0) && trs.length; k++) {
    if (!left.length) left = [...trs];
    const tr = pickOf(left, `${seed}:tr${k ? k : ''}`);
    left = left.filter(m => m !== tr);
    add(tr.id, 1);
  }
  if (roll(`${seed}:bottlecap`) * 100 < (DEN_REWARDS.bottleCap[s] ?? 0)) add('bottlecap', 1);
  if (s >= DEN_REWARDS.rareCandy.from && roll(`${seed}:rarecandy`) * 100 < chance(DEN_REWARDS.rareCandy.percent)) add('rarecandy', 1);
  for (let k = 0; k < DEN_REWARDS.berries.count; k++) if (roll(`${seed}:berry${k}`) * 100 < chance(DEN_REWARDS.berries.percent)) add(pickOf(DEN_REWARDS.berries.from, `${seed}:berryid${k}`), 1);
  if (roll(`${seed}:treasure`) * 100 < chance(DEN_REWARDS.treasures.percent[s])) add(pickOf(DEN_REWARDS.treasures.from, `${seed}:treasureid`), 1);
  return [...out];
}

export function teraShards(stars, seed) {
  const [least, most] = stars === 7 ? TERA_REWARDS.shards7.value : TERA_REWARDS.shards.value[stars];
  return least + Math.floor(roll(`${seed}:tera:shardcount`) * (most - least + 1));
}

export function teraRewards(den, { seed, known, herba = true }) {
  const s = den.stars, i = s - 1, T = TERA_REWARDS;
  if (!TERA_STARS.includes(s)) throw new RangeError('Tera raid stars must be 1-7.');
  const out = new Map();
  const add = (id, n) => { if (n > 0 && known(id)) out.set(id, (out.get(id) ?? 0) + n); };
  const bonus = (category, pool, n = 1, suffix = '') => {
    if (roll(`${seed}:tera:${category}${suffix}`) * 100 >= T.rates.value[category][i]) return;
    const valid = pool.filter(known);
    if (valid.length) add(valid[Math.floor(roll(`${seed}:tera:${category}${suffix}:item`) * valid.length)], n);
  };
  const shard = `${String(den.teraType).toLowerCase()}terashard`;
  const [small, smallCount, large, largeCount] = T.candies.value[i];
  const feathers = Object.keys(OUTSIDE_ITEMS).filter(id => id.endsWith('feather') && OUTSIDE_ITEMS[id].kind === 'train');
  const mints = Object.keys(OUTSIDE_ITEMS).filter(id => OUTSIDE_ITEMS[id].mint), evBerries = Object.keys(OUTSIDE_ITEMS).filter(id => OUTSIDE_ITEMS[id].evBerry);
  const { berries, treasures, vitamins } = T.pools.value;
  add(shard, teraShards(s, seed));
  add(small, smallCount); add(large, largeCount);
  bonus('candy', [small, large], T.candyBonus.value[i]);
  bonus('shards', [shard], T.shardBonus.value[i]);
  for (let k = 0; k < 2; k++) bonus('berry', s < 3 ? berries : [...berries, ...evBerries], 1, k);
  bonus('treasure', treasures[s < 3 ? 0 : s < 5 ? 1 : 2]);
  bonus('training', s < 3 ? feathers : s < 5 ? vitamins : [...vitamins, ...mints], s < 3 ? 2 : 1);
  for (const id of ['ppup', 'rarecandy', 'bottlecap', 'abilitycapsule', 'abilitypatch']) bonus(id, [id]);
  if (herba && roll(`${seed}:tera:herba`) * 100 < T.herba.value.rate[i]) {
    const herbs = T.herba.value.from.filter(known);
    if (herbs.length) add(herbs[Math.floor(roll(`${seed}:tera:herba:item`) * herbs.length)], 1);
  }
  return [...out];
}

export const denBalls = (bag, isBall) => Object.entries(bag ?? {}).filter(([id, n]) => n > 0 && isBall(id));

export function raidCatch(result, ball, rewards = [], { level = null } = {}) {
  if (!result?.raid?.won) return result;
  const rewarded = { ...result, raidRewards: rewards.map(([id, n]) => [id, n]) };
  if (!ball || !result.raid.catch) return rewarded;
  const { uid, species } = result.raid.catch;
  return { ...rewarded, captured: { uid, species, ball, raid: true, ...(Number.isInteger(level) ? { level } : {}) },
    itemsUsed: [...(result.itemsUsed ?? []), { item: ball, raid: true }] };
}
