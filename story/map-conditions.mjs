import { MAP_ROADBLOCKS } from './map-roadblocks.mjs';
import { SINNOH_PROGRESS, sinnohFlags } from './map-sinnoh.mjs';

export const SEVII_STAGES = ['invitation-accepted', 'arrived', 'tasks-complete', 'returned', 'rainbow-pass', 'rocket-passwords'];
export const SEVII_KEYS = [['bill_invitation_accepted'], ['sevii_first_trip_started', 'tri_pass'],
  ['lostelle_rescued', 'meteorite_delivered'], ['sevii_first_trip_completed'], ['rainbow_pass'], ['rocket_warehouse_passwords']];
const hoenn = { hoenn_peeko_rescued: 'hoennPeekoRescued', hoenn_route112_magma_gone: 'hoennRoute112MagmaGone' };

export function storyRegion(id) {
  if (Object.hasOwn(MAP_ROADBLOCKS, id)) return id.split('-')[0];
  if (Object.hasOwn(hoenn, id)) return 'hoenn';
  if (SEVII_KEYS.some(group => group.includes(id))) return 'sevii';
  if (SINNOH_PROGRESS.has(id) && !id.startsWith('sinnoh_journey_')) return 'sinnoh';
  return null;
}

export function storyJudge(now, state) {
  const sinnoh = sinnohFlags(state), stage = SEVII_STAGES.indexOf(state?.seviiFirstTrip);
  return id => {
    const region = storyRegion(id);
    if (!region) return null;
    if (now?.opened?.includes(id) || state?.clearedMapRoadblocks?.includes(id) || sinnoh.has(id)) return true;
    if (id === 'sinnoh_coronet_shortcut_open') return false;
    if (id === 'sinnoh_newmoon_boat_open') return sinnoh.has('sinnoh_journey_returned');
    if (region === 'hoenn' && state?.[hoenn[id]]) return true;
    if (region === 'sevii' && stage >= SEVII_KEYS.findIndex(group => group.includes(id))) return true;
    return now?.tracked?.includes(region) ? false : null;
  };
}
