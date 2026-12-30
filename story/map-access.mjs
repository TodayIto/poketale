import { CROSSINGS } from './map-data.mjs';
import { hasCampingGear } from './custom-items.mjs';
import { BADGES } from './badges.mjs';
import { storyJudge, storyRegion } from './map-conditions.mjs';
import { sinnohFlags } from './map-sinnoh.mjs';

export const FIELD_MOVES = Object.freeze({ cut: 'cut', rock_smash: 'rocksmash', strength: 'strength', surf: 'surf', dive: 'dive',
  waterfall: 'waterfall', whirlpool: 'whirlpool', rock_climb: 'rockclimb' });

// move id -> the first party member that knows it
export function fieldMoves(state) {
  const known = new Map();
  for (const mon of state?.party ?? []) for (const move of mon?.set?.moves ?? []) {
    const id = String(move).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!known.has(id)) known.set(id, mon);
  }
  return known;
}

const badge = id => state => !!state?.badges?.includes(id);
const SILVER_GYM_BADGES = BADGES.filter(b => b.kind === 'gym' && (b.region === 'kanto' || b.region === 'johto')).map(b => b.id);
const RECORDS = {
  camping_gear: hasCampingGear,
  bike: state => Object.keys(state?.bag ?? {}).some(id => /^(custom:)?(bicycle|bike|자전거)$/.test(id) && state.bag[id] > 0),

  fire_badge: badge('galar-fire'), dragon_badge: badge('galar-dragon'), dark_badge: badge('galar-dark'), spikemuth_cleared: badge('galar-dark'),
  silver_badges: state => SILVER_GYM_BADGES.every(id => state?.badges?.includes(id)),
};

const SEEN = {
  motostoke_station_open: ['galar_motostoke', 'galar_motostoke_station'],
  wyndon_visited: ['galar_wyndon', 'galar_wyndon_station'],
  armor_station_visited: ['galar_armor_station'],
  'kanto-victory-road-cleared': ['indigo'],

  'kalos-route7': ['connecting_cave', 'route_8', 'route_8_upper', 'ambrette', 'route_9', 'glittering_cave', 'cyllage', 'route_10', 'geosenge', 'route_11', 'reflection_cave', 'shalour'].map(id => `kalos_${id}`),
};
export const seenConditions = visited => Object.keys(SEEN).filter(id => SEEN[id].some(place => visited.includes(place)));

export function travelJudge(now, state, known = fieldMoves(state)) {
  const story = storyJudge(now, state), opened = new Set(now?.opened), sinnoh = sinnohFlags(state);
  const journey = sinnoh.has('sinnoh_journey_returned') ? 'returned' : sinnoh.has('sinnoh_journey_dream') ? 'dream' : 'before';
  return id => {
    if (Object.hasOwn(FIELD_MOVES, id)) return known.has(FIELD_MOVES[id]);
    if (opened.has(id)) return true;
    if (storyRegion(id)) return story(id);
    if (Object.hasOwn(RECORDS, id)) return RECORDS[id](state);
    if (Object.hasOwn(SEEN, id) || CROSSINGS.has(id)) return false;
    if (id.startsWith('sinnoh_journey_')) return id === `sinnoh_journey_${journey}`;
    return null;
  };
}
