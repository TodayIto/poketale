import { onMaps, worldData, worldVariant } from './map-data.mjs';

export let SINNOH_BERTHS = {};                                          // the ferries' pictures at each pier
let LABELS_KO = {};                                                     // what the map data itself calls a condition
onMaps(() => {
  const sinnoh = worldData('sinnoh');
  SINNOH_BERTHS = sinnoh?.berths ?? {};
  LABELS_KO = Object.fromEntries(sinnoh?.progressLabels ?? []);
});
export const SINNOH_EDITIONS = ['dp', 'pt', 'bdsp'];
export const sinnohOverlays = era => worldData('sinnoh').variants[worldVariant('sinnoh', era)].overlays;
export const sinnohFlags = state => new Set(state?.sinnohTravel ?? []);
// The story records of Sinnoh a chat can hold (`sinnoh:` in a change block, story/blocks.mjs). They are written here, not
// read from the maps, so that a chat's records count before the maps are downloaded. They are the conditions the maps
// put on Sinnoh's roads.
export const SINNOH_PROGRESS = new Set(['hall_of_fame', 'national_dex', 'coronet_shortcut_open', 'galactic_hq_cleared', 'psyduck_cleared',
  'route212_open', 'route222_open', 'valor_entrance_open', 'valor_refilled', 'oaks_letter_event', 'eldritch_request', 'verity_mars_defeated',
  'distortion_world_exited', 'cresselia_event_done', 'darkrai_encounter_done', 'newmoon_boat_open',
  'journey_before', 'journey_dream', 'journey_returned'].map(id => `sinnoh_${id}`));

// What a closed Sinnoh road says is missing. The journey steps to Newmoon Island have no words of their own.
const CONDITIONS_KO = {
  sinnoh_hall_of_fame: '전당등록', sinnoh_national_dex: '전국도감',
  sinnoh_oaks_letter_event: '오박사의 편지 사건', sinnoh_eldritch_request: '선원의 아들 사건',
  sinnoh_distortion_world_exited: '깨어진세계 탈출', sinnoh_newmoon_boat_open: '항구 숙소 복귀',
  sinnoh_psyduck_cleared: '210번도로 고라파덕 해결', sinnoh_route212_open: '212번도로 개통',
  sinnoh_galactic_hq_cleared: '갤럭시단 본부 격파', sinnoh_route222_open: '222번도로 개통',
};
const CONDITIONS_EN = {
  sinnoh_hall_of_fame: 'Hall of Fame', sinnoh_national_dex: 'National Pokédex',
  sinnoh_oaks_letter_event: "Oak's Letter event", sinnoh_eldritch_request: "The sailor's request",
  sinnoh_distortion_world_exited: 'Return from the Distortion World', sinnoh_newmoon_boat_open: 'Return to the Harbor Inn',
  sinnoh_psyduck_cleared: 'Psyduck on Route 210 cured', sinnoh_route212_open: 'Route 212 opened',
  sinnoh_galactic_hq_cleared: 'Galactic HQ cleared', sinnoh_route222_open: 'Route 222 opened',
  sinnoh_coronet_shortcut_open: 'Later shortcut in Mt. Coronet opened', sinnoh_verity_mars_defeated: 'Mars defeated at Lake Verity (Pt)',
  sinnoh_valor_entrance_open: 'Entrance to Lake Valor opened', sinnoh_valor_refilled: 'Lake Valor filled again',
  sinnoh_cresselia_event_done: "Cresselia's event done", sinnoh_darkrai_encounter_done: 'First meeting with Darkrai done',
};
export const sinnohCondition = (id, lang) => (lang === 'ko' ? CONDITIONS_KO[id] ?? LABELS_KO[id] : CONDITIONS_EN[id]) ?? null;
export const SINNOH_FERRY_NAMES = {
  battle_zone_ferry: ['파이트에리어 연락선', 'Battle Zone ferry'],
  iron_island_boat: ['강철섬 배', 'Iron Island boat'],
  fullmoon_boat: ['만월섬 배', 'Fullmoon Island boat'],
  newmoon_boat: ['신월섬 배', 'Newmoon Island boat'],
};
