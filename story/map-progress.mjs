import { worldVariant, worldData, worldOfMap } from './map-data.mjs';
import { SEVII_KEYS, SEVII_STAGES, storyJudge } from './map-conditions.mjs';
import { mapNow, regionName, labelName } from './map.mjs';

export const MAP_HEADER = `### Map Progress
When one of these has fully happened in the story, record its line in a Change Block.`;
const lines = {
  kanto: [
    ['kanto-route16', "- The Snorlax on Route 16 no longer blocks the road → roadblock: kanto-route16"],
    ['kanto-route12', "- The Snorlax on Route 12 no longer blocks the road → roadblock: kanto-route12"],
  ],
  johto: [
    ['johto-route36', "- The Sudowoodo on Route 36 no longer blocks the road → roadblock: johto-route36"],
  ],
  kalos: [
    ['kalos-route7', "- The Snorlax on Route 7 no longer blocks the bridge → roadblock: kalos-route7"],
  ],
  sevii: [
    ['invitation-accepted', "- {{user}} accepts Bill's invitation to One Island → sevii: invitation-accepted"],
    ['arrived', "- The boat arrives at One Island → sevii: arrived"],
    ['tasks-complete', "- Lostelle is rescued and the Meteorite is delivered → sevii: tasks-complete"],
    ['returned', "- The boat brings {{user}} back to Cinnabar Island → sevii: returned"],
    ['rainbow-pass', "- Celio takes the Ruby and gives {{user}} the Rainbow Pass → sevii: rainbow-pass"],
    ['rocket-passwords', "- {{user}} knows both Rocket Warehouse passwords → sevii: rocket-passwords"],
  ],
  hoenn: [
    ['hoenn_peeko_rescued', "- Peeko is rescued in Rusturf Tunnel → hoenn: peeko-rescued"],
    ['hoenn_route112_magma_gone', "- Team Magma no longer blocks the cable car on Route 112 → hoenn: route112-magma-gone"],
  ],
  sinnoh: [
    ['sinnoh_psyduck_cleared', "- The Psyduck on Route 210 no longer block the road → sinnoh: psyduck-cleared"],
    ['sinnoh_route212_open', "- The reporters at the Hearthome City gate no longer block Route 212 → sinnoh: route212-open"],
    ['sinnoh_valor_entrance_open', "- The people at Valor Lakefront no longer block the entrance to Lake Valor → sinnoh: valor-entrance-open"],
    ['sinnoh_verity_mars_defeated', "- Mars is defeated at Lake Verity → sinnoh: verity-mars-defeated"],
    ['sinnoh_galactic_hq_cleared', "- The Team Galactic HQ in Veilstone City is cleared → sinnoh: galactic-hq-cleared"],
    ['sinnoh_distortion_world_exited', "- {{user}} returns from the Distortion World → sinnoh: distortion-world-exited"],
    ['sinnoh_valor_refilled', "- Lake Valor is filled with water again → sinnoh: valor-refilled"],
    ['sinnoh_route222_open', "- The man at Valor Lakefront no longer blocks Route 222 → sinnoh: route222-open"],
  ],
  post: [
    ['sinnoh_national_dex', "- {{user}} receives the National Pokédex → sinnoh: national-dex"],
    ['sinnoh_oaks_letter_event', "- The Seabreak Path appears, leading from Route 224 to Flower Paradise → sinnoh: oaks-letter-event"],
    ['sinnoh_eldritch_request', "- The sailor in Canalave City asks {{user}} to help his son → sinnoh: eldritch-request"],
    ['sinnoh_cresselia_event_done', "- The sailor's son has recovered → sinnoh: cresselia-event-done"],
    ['sinnoh_darkrai_encounter_done', "- {{user}}'s first encounter with Darkrai is over → sinnoh: darkrai-encounter-done"],
  ],
};

function requiredBy(region, key) {
  const world = worldOfMap(region);
  const graph = world && worldData(world)?.variants[worldVariant(world, key)];
  const ids = new Set();
  function include(rule) {
    for (const k of ['requires', 'requires_all', 'requires_any', 'requires_none'])
      for (const id of rule?.[k] ?? []) ids.add(id);
  }
  for (const [, , , req, , , extra] of graph?.edges ?? []) {
    for (const id of req) ids.add(id);
    const rule = extra?.rule;
    if (rule) { ids.add(rule.flag); include(rule.set); include(rule.unset); }
  }
  for (const service of [...graph?.services ?? [], ...graph?.exits ?? []]) {
    include(service);
    for (const stop of service.stops ?? []) include(stop);
  }
  return ids;
}

function progressLines(now, state) {
  if (!now.maps || !now.here || now.key !== now.positionKey) return [];
  const region = now.here.region, judge = storyJudge(now, state);
  const group = region === 'sinnoh' && state.badges?.includes('sinnoh-champion') ? 'post' : region;
  const required = requiredBy(region, now.mapEra);
  const results = region === 'sevii' ? [] : (lines[group] ?? [])
    .filter(([id]) => required.has(id) && judge(id) !== true).map(([, text]) => text);
  if (now.era === 'original' && (region === 'sevii' || (region === 'kanto' && state.badges?.includes('kanto-volcano')))) {
    const needs = requiredBy('sevii', now.mapEra);
    const next = SEVII_KEYS.findIndex((group, i) => i > SEVII_STAGES.indexOf(state.seviiFirstTrip)
      && group.some(id => needs.has(id) && judge(id) !== true));
    if (next >= 0) results.push(lines.sevii[next][1]);
  }
  return results;
}

export function refreshProgress(text, progress) {
  return text.replace(/(Changes listed in <pkb-log> are already applied,[^\n]*message also describes\.)(?:\n\n### Map Progress\nWhen one of these[^\n]*(?:\n- [^\n]*)*)?(?=\n\n### Example)/g,
    (_, end) => end + progress);
}

export function refreshLocation(text, { locationFormat, location }) {
  return text.replace(/(\nmoney: \+N \| -N)(?:\nlocation: Region \| Place)?(?=\n)/g, (_, end) => end + locationFormat)
    .replace(/(Shop purchases and battle prize money are counted on their own, so leave them out\.)(?:\n- location: Where [^\n]*)?(?=\n)/g, (_, end) => end + location);
}

export function locationTexts(now) {
  if (!now.other || !now.maps || !now.here) return { locationFormat: '', location: '' };
  const { region, id } = now.here;
  const where = now.told ? `${now.told.region} | ${now.told.location}` : regionName(region, 'en').replace(/ Region$/, '') + ' | ' + labelName(id, 'en', now.mapEra);
  return { locationFormat: '\nlocation: Region | Place',
    location: `\n- location: Where {{user}} is at the end of the response, when {{user}} has moved to another town, route, cave or landmark: the region and the place, by their official English names (e.g., location: Kanto | Route 3). {{user}} is now in: ${where}.` };
}

export function mapProgress(chat, state, now = mapNow(chat)) {
  const remaining = progressLines(now, state);
  return remaining.length ? '\n\n' + [MAP_HEADER, ...remaining].join('\n') : '';
}
