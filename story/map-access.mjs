// Whether the conditions the map data puts on a road are met. Three answers:
//
//   true   the party, the bag, the badges, the story's records or the places seen so far show it
//   false  one of those would show it, and does not: the road is closed
//   null   nothing here keeps track of it (the tea, tickets, most items): it never closes a road, and it never counts
//          as done either
//
// The map data keeps every condition of the games under names of its own. Which of them get an answer is decided
// here: the eight field moves, what the story already records, and what
// the places in the Status Windows show. Nothing the card has no record of may stop a trip, so a condition added to
// the data later stays open until it is given a rule below.
import { CROSSINGS } from './map-data.mjs';
import { hasCampingGear } from './custom-items.mjs';
import { BADGES } from './badges.mjs';
import { mapRoadblockActive } from './map-roadblocks.mjs';
import { seviiStageReached } from './map-sevii.mjs';
import { SINNOH_PROGRESS, sinnohFlags } from './map-sinnoh.mjs';

// field moves as the map data names them -> move ids in a party member's move list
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
  // Galar: the White Hill train needs the Dragon Badge, Spikemuth's
  // front gate the Dark Badge
  fire_badge: badge('galar-fire'), dragon_badge: badge('galar-dragon'), dark_badge: badge('galar-dark'), spikemuth_cleared: badge('galar-dark'),
  silver_badges: state => SILVER_GYM_BADGES.every(id => state?.badges?.includes(id)),
  'kanto-route12': state => !mapRoadblockActive(state, 'kanto-route12'),
  'kanto-route16': state => !mapRoadblockActive(state, 'kanto-route16'),
  'johto-route36': state => !mapRoadblockActive(state, 'johto-route36'),
  'kalos-route7': state => !mapRoadblockActive(state, 'kalos-route7'),
  rocket_warehouse_passwords: state => seviiStageReached(state, 'rocket-passwords'),   // the bot's sevii: rocket-passwords record
};

// Roads that open once you have been somewhere. Galar's direct trains run for a second visit;
// the way back through Victory Road is open to whoever has stood at Indigo Plateau, since there is no other way up.
const SEEN = {
  motostoke_station_open: ['galar_motostoke', 'galar_motostoke_station'],
  wyndon_visited: ['galar_wyndon', 'galar_wyndon_station'],
  armor_station_visited: ['galar_armor_station'],
  'kanto-victory-road-cleared': ['indigo'],
  // whoever has been west of the Route 7 bridge got past its Snorlax, also when the story did not record it
  'kalos-route7': ['connecting_cave', 'route_8', 'route_8_upper', 'ambrette', 'route_9', 'glittering_cave', 'cyllage', 'route_10', 'geosenge', 'route_11', 'reflection_cave', 'shalour'].map(id => `kalos_${id}`),
};
export const seenConditions = visited => Object.keys(SEEN).filter(id => SEEN[id].some(place => visited.includes(place)));

// now.opened (story/map.mjs mapNow): what the places seen and the crossings made so far have opened
export function travelJudge(now, state, known = fieldMoves(state)) {
  const opened = new Set(now?.opened), sinnoh = sinnohFlags(state);
  const journey = sinnoh.has('sinnoh_journey_returned') ? 'returned' : sinnoh.has('sinnoh_journey_dream') ? 'dream' : 'before';
  return id => {
    if (Object.hasOwn(FIELD_MOVES, id)) return known.has(FIELD_MOVES[id]);
    if (opened.has(id)) return true;
    if (Object.hasOwn(RECORDS, id)) return RECORDS[id](state);
    if (Object.hasOwn(SEEN, id) || CROSSINGS.has(id)) return false;
    if (id.startsWith('sinnoh_journey_')) return id === `sinnoh_journey_${journey}`;
    if (id === 'sinnoh_newmoon_boat_open') return journey === 'returned';
    return SINNOH_PROGRESS.has(id) ? sinnoh.has(id) : null;
  };
}
