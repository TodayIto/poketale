import TABLE from '../data/wild-tera.json' with { type: 'json' };
import { seededIndex, messageId } from './blocks.mjs';
import { placeList, findPlace } from './fishing.mjs';
import { storyDay } from './shop.mjs';
import { zoneRecordOf } from './zone-ledger.mjs';

const entries = new Map(TABLE.encounters.map(e => [e.id, e]));
const places = placeList(Object.fromEntries(['paldea', 'kitakami'].map(region =>
  [region, { places: TABLE.places.filter(p => p.region === region) }])));

/** Fixed spawns only belong to named SV areas, never the regional fallback pool. */
export function wildTeraPlace({ region, game }, names) {
  return game === 'sv' ? findPlace(places, region, names)?.place ?? null : null;
}

/** One encounter among this card's shared attempts; dated cards also share an area cooldown. */
export function wildTeraPlan({ chat, at, id, key, where, names, date, actions = [], tries = 5, gen = null, rule = null }) {
  if ((Number.isInteger(gen) && gen < 9) || rule === 'champions') return null;
  const place = wildTeraPlace(where, names);
  if (!place) return null;
  const day = storyDay(date);
  const ids = new Set((chat?.message ?? []).slice(0, at + 1).map((m, i) => messageId(m, i)));
  const used = actions.map(zoneRecordOf).filter(r => r?.teraSpawn && ids.has(r.at));
  const cardUsed = used.some(r => r.at === id && r.key === key);
  const areaUsed = day !== null && used.some(r => r.teraDay === day && r.teraPlace === place.id);
  // A source entry may have multiple valid met locations. Crossing their boundary must not respawn it.
  const candidates = place.encounters.filter(spawn => day === null || !used.some(r => r.teraDay === day && r.teraSpawn === spawn));
  const seed = `wild-tera|${place.id}|${day ?? `${id}|${key}`}`;
  const entry = candidates.length && !cardUsed && !areaUsed ? entries.get(candidates[seededIndex(`${seed}|spawn`, candidates.length)]) : null;
  return { place, day, entry: entry || null, slot: seededIndex(`${seed}|slot`, tries) };
}

export function wildTeraResult(plan, { used, repel = false, dex = null, seed }) {
  if (!plan?.entry || repel || used < plan.slot) return null;
  const e = plan.entry;
  const abilities = dex?.species.get(e.species).abilities ?? {};
  const keys = e.ability === 1 ? ['0'] : e.ability === 2 ? ['1'] : e.ability === 4 ? ['H']
    : e.ability === -1 ? ['0', '1', 'H'] : ['0', '1'];
  const choices = [...new Set(keys.map(k => abilities[k]).filter(Boolean))];
  const perfect = [0, 1, 2, 3, 4, 5].sort((a, b) => seededIndex(`${seed}|perfect|${a}`, 65536) - seededIndex(`${seed}|perfect|${b}`, 65536)).slice(0, e.perfect);
  return { got: 'battle', species: e.species, level: e.level, teraType: e.teraType,
    teraSpawn: e.id, teraPlace: plan.place.id, teraDay: plan.day,
    ...(choices.length ? { ability: choices[seededIndex(`${seed}|ability`, choices.length)] } : {}),
    ...(e.gender === 0 || e.gender === 1 ? { gender: e.gender === 0 ? 'M' : 'F' } : {}),
    moves: e.moves, ivs: Array.from({ length: 6 }, (_, i) => perfect.includes(i) ? 31 : seededIndex(`${seed}|iv|${i}`, 32)) };
}
