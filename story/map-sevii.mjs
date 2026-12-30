import { onMaps, placesOfWorld, transportOf } from './map-data.mjs';
import { availableTransportTrips, stopsOf } from './transport-services.mjs';
import { SEVII_STAGES, storyJudge } from './map-conditions.mjs';
import { rideLine, ro } from './map-trip.mjs';

let SEVII = transportOf('sevii', 'frlg');

export let SEVII_PIERS = [];
let PLACE = {};
onMaps(() => {
  SEVII = transportOf('sevii', 'frlg');
  SEVII_PIERS = stopsOf(SEVII);
  PLACE = { ...placesOfWorld('kanto-johto'), ...placesOfWorld('sevii') };
});

const BILL = {
  bill_first_visit: { ko: '이수재와 함께 1섬항구로 이동합니다.', en: 'Sail to One Island Port with Bill.' },
  bill_return: { ko: '이수재와 함께 홍련섬으로 돌아갑니다.', en: 'Return to Cinnabar Island with Bill.' },
};
const FERRY = { ko: '바다날쌩마호', en: 'Seagallop Ferry', aboard: 'the Seagallop Ferry' };
const BOAT = { ko: '배', en: 'Ship', aboard: 'the ferry' };
const FERRY_LINES = ['seagallop', 'navel_rock_ferry', 'navel_rock_ferry_return', 'birth_island_ferry', 'birth_island_ferry_return'];
export const seviiMapAvailable = (now, state) => now?.era === 'original'
  && (SEVII_STAGES.includes(state?.seviiFirstTrip) || now.here?.region === 'sevii' || state.badges?.includes('kanto-volcano'));

export function seviiBoatOffers(now, state, lang, chatLang = lang, blocked = false) {
  if (now?.era !== 'original' || !now.here || now.positionKey !== now.key) return [];
  const judge = storyJudge(now, state);
  const met = id => id === 'cinnabar_gym_cleared' ? !!state.badges?.includes('kanto-volcano') : judge(id);
  const show = lang === 'ko' ? 'ko' : 'en', say = chatLang === 'ko' ? 'ko' : 'en';
  return availableTransportTrips(SEVII, [now.here.region, now.here.id], met, 'sevii', 'frlg', blocked).map(trip => {
    const ferry = FERRY_LINES.includes(trip.service), boat = ferry ? FERRY : BOAT;
    const a = PLACE[now.here.id].names, b = PLACE[trip.to[1]].names;
    return { ...trip, service: ferry ? 'seagallop' : trip.service, at: now.here.id, how: boat[show],
      text: BILL[trip.service]?.[show] ?? (show === 'ko' ? `${ro(b.ko)} 이동합니다.` : `Sail to ${b.en}.`),
      line: rideLine(a[say], b[say], boat, say) };
  });
}
