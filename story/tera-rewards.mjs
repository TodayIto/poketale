import { hashKey } from './blocks.mjs';
import { OUTSIDE_ITEMS } from './items.mjs';

// Compact, shared star tiers inspired by SV raid item categories, not species/event tables.
// https://www.serebii.net/scarletviolet/teraraidbattles/6star.shtml
const frozen = rows => Object.freeze(rows.map(row => Object.freeze(row)));
export const TERA_REWARDS = Object.freeze({
  candies: frozen([
    ['expcandyxs', 5, 'expcandys', 1], ['expcandys', 5, 'expcandym', 1],
    ['expcandym', 5, 'expcandyl', 1], ['expcandym', 2, 'expcandyl', 3],
    ['expcandyl', 2, 'expcandyxl', 1], ['expcandyl', 4, 'expcandyxl', 2],
    ['expcandyl', 6, 'expcandyxl', 3],
  ]),
  rareCandy: Object.freeze([0, 0, 0, 0, 1, 2, 3]),
  // Each category rolls independently; berries roll twice. Rates are percent per roll.
  rates: Object.freeze(Object.fromEntries(Object.entries({
    candy: [50, 55, 60, 65, 70, 75, 80], shards: [20, 25, 30, 35, 40, 45, 50],
    berry: [60, 60, 60, 50, 40, 30, 25], treasure: [20, 25, 30, 40, 50, 60, 70],
    training: [30, 35, 40, 45, 50, 60, 70], ppup: [0, 0, 5, 10, 15, 20, 25],
    rarecandy: [0, 0, 10, 15, 20, 25, 30], bottlecap: [0, 0, 0, 0, 5, 10, 15],
    abilitycapsule: [0, 0, 0, 0, 5, 8, 10], abilitypatch: [0, 0, 0, 0, 0, 2, 3],
  }).map(([key, rates]) => [key, Object.freeze(rates)]))),
  shardBonus: Object.freeze([1, 1, 2, 2, 3, 4, 5]),
  candyBonus: Object.freeze([1, 1, 1, 2, 2, 2, 3]),
});

const FEATHERS = Object.keys(OUTSIDE_ITEMS).filter(id => id.endsWith('feather') && OUTSIDE_ITEMS[id].kind === 'train');
const VITAMINS = ['hpup', 'protein', 'iron', 'calcium', 'zinc', 'carbos'];
const MINTS = Object.keys(OUTSIDE_ITEMS).filter(id => OUTSIDE_ITEMS[id].mint);
const BERRIES = ['oranberry', 'sitrusberry', 'cheriberry', 'chestoberry', 'pechaberry', 'rawstberry', 'aspearberry', 'persimberry'];
const EV_BERRIES = Object.keys(OUTSIDE_ITEMS).filter(id => OUTSIDE_ITEMS[id].evBerry);
const TREASURES = [
  ['tinymushroom', 'pearl', 'stardust'],
  ['bigmushroom', 'bigpearl', 'nugget', 'starpiece'],
  ['nugget', 'bignugget', 'balmmushroom', 'pearlstring', 'cometshard'],
];

export function teraRewards(den, { seed, known = id => Object.hasOwn(OUTSIDE_ITEMS, id) || BERRIES.includes(id) || id === 'rarecandy' }) {
  const s = den.stars, i = s - 1;
  if (!Number.isInteger(s) || s < 1 || s > 7) throw new RangeError('Tera raid stars must be 1–7.');
  const out = new Map();
  const add = (id, n) => { if (n > 0 && known(id)) out.set(id, (out.get(id) ?? 0) + n); };
  const roll = key => parseInt(hashKey(`${seed}:tera:${key}`), 36) / 36 ** 6 % 1;
  const bonus = (category, pool, n = 1, suffix = '') => {
    if (roll(`${category}${suffix}`) * 100 >= TERA_REWARDS.rates[category][i]) return;
    const valid = pool.filter(known);
    if (valid.length) add(valid[Math.floor(roll(`${category}${suffix}:item`) * valid.length)], n);
  };
  const shard = `${String(den.teraType).toLowerCase()}terashard`;
  const [small, smallCount, large, largeCount] = TERA_REWARDS.candies[i];
  add(shard, 2 * s);
  add(small, smallCount); add(large, largeCount);
  add('rarecandy', TERA_REWARDS.rareCandy[i]);
  bonus('candy', [small, large], TERA_REWARDS.candyBonus[i]);
  bonus('shards', [shard], TERA_REWARDS.shardBonus[i]);
  for (let k = 0; k < 2; k++) bonus('berry', s < 3 ? BERRIES : [...BERRIES, ...EV_BERRIES], 1, k);
  bonus('treasure', TREASURES[s < 3 ? 0 : s < 5 ? 1 : 2]);
  bonus('training', s < 3 ? FEATHERS : s < 5 ? VITAMINS : [...VITAMINS, ...MINTS], s < 3 ? 2 : 1);
  for (const id of ['ppup', 'rarecandy', 'bottlecap', 'abilitycapsule', 'abilitypatch']) bonus(id, [id]);
  return [...out];
}
