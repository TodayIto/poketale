import { onMaps, placesOfWorld, transportOf } from './map-data.mjs';
import { availableTransportTrips, stopsOf } from './transport-services.mjs';

// Boats of the Sevii Islands world (FireRed/LeafGreen variant): Bill's first round trip between Cinnabar Island and
// One Island, and the Seagallop Ferry between Vermilion City and the island ports, Navel Rock and Birth Island.
export let SEVII = transportOf('sevii', 'frlg');
// every place a boat of this world leaves from or lands at (Vermilion City, Cinnabar Island, the island ports …)
export let SEVII_PIERS = [];
let PLACE = {};
onMaps(() => {
  SEVII = transportOf('sevii', 'frlg');
  SEVII_PIERS = stopsOf(SEVII);
  PLACE = { ...placesOfWorld('kanto-johto'), ...placesOfWorld('sevii') };
});
// Provisional progress records, replayed from the bot's change blocks: Bill's first round trip, the Rainbow Pass, then
// both Rocket Warehouse passwords ("Goldeen need log" at Mt. Ember before the Ruby, "Yes, nah, Chansey" from the thief
// in Dotted Hole's Sapphire room after the Rainbow Pass; pret pokefirered MtEmber_Exterior, SixIsland_DottedHole_SapphireRoom,
// FiveIsland_Meadow: the door opens on FLAG_LEARNED_YES_NAH_CHANSEY).
export const SEVII_FIRST_TRIP = ['invitation-accepted', 'arrived', 'tasks-complete', 'returned'];
export const SEVII_STAGES = [...SEVII_FIRST_TRIP, 'rainbow-pass', 'rocket-passwords'];
export const seviiStageReached = (state, stage) => SEVII_STAGES.indexOf(state?.seviiFirstTrip) >= SEVII_STAGES.indexOf(stage);

const BOATS = {
  bill_first_visit: {
    ko: ['이수재와 함께 1섬항구로 이동합니다.', '도착하면 상태창의 Region은 일곱섬, Location은 1섬항구로 쓰고, pkb-change 블록에 sevii: arrived를 기록합니다.'],
    en: ['Sail to One Island Port with Bill.', 'On arrival write Region: Sevii Islands and Location: One Island Port in the Status Window, and record sevii: arrived in the pkb-change block.'],
  },
  bill_return: {
    ko: ['이수재와 함께 홍련섬으로 돌아갑니다.', '도착하면 상태창의 Region은 관동지방, Location은 홍련섬으로 쓰고, pkb-change 블록에 sevii: returned를 기록합니다.'],
    en: ['Return to Cinnabar Island with Bill.', 'On arrival write Region: Kanto Region and Location: Cinnabar Island in the Status Window, and record sevii: returned in the pkb-change block.'],
  },
};

// The Seagallop Ferry. Its Korean name (고속선 바다날쌩마호) is official but rare on the web, so the line to the bot
// carries the English name too.
const FERRY = { ko: '바다날쌩마호', en: 'Seagallop Ferry' };
// The map data lists the lines to Navel Rock and Birth Island apart, for the tickets they ask for in the games. It is the
// same ferry, boarded at the same pier (pret pokefirered: Seagallop Hi-Speed 10 and 12), so they are two more of its
// destinations here.
const FERRY_LINES = ['seagallop', 'navel_rock_ferry', 'navel_rock_ferry_return', 'birth_island_ferry', 'birth_island_ferry_return'];
const REGION = { kanto: { ko: '관동지방', en: 'Kanto Region' }, sevii: { ko: '일곱섬', en: 'Sevii Islands' } };
const nameIn = (id, lang) => PLACE[id]?.names?.[lang] ?? PLACE[id]?.names?.en ?? id;
const toward = word => {                                   // Korean 로/으로 after the last syllable
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0 && code % 28 !== 8 ? `${word}으로` : `${word}로`;
};
function ferryWords(from, to, lang) {
  const there = nameIn(to[1], lang), region = REGION[to[0]]?.[lang] ?? to[0];
  if (lang === 'ko') {
    const pier = from === 'vermilion' ? '갈색시티 항구' : nameIn(from, 'ko');
    return [`${toward(there)} 이동합니다.`,
      `${pier}에서 고속선 바다날쌩마호(Seagallop Ferry)를 타고 ${toward(there)} 이동합니다. 도착하면 상태창의 Region은 ${region}, Location은 ${toward(there)} 씁니다.`];
  }
  const pier = from === 'vermilion' ? "Vermilion City's harbor" : nameIn(from, 'en');
  return [`Sail to ${there}.`,
    `Take the Seagallop Ferry from ${pier} to ${there}. On arrival write Region: ${region} and Location: ${there} in the Status Window.`];
}

export const seviiMapAvailable = (now, state) => now?.era === 'original'
  && (SEVII_STAGES.includes(state?.seviiFirstTrip) || now.here?.region === 'sevii');

// Boats leaving from where you stand, with what the menu shows (`how`, `text`) and the line the bot receives.
export function seviiBoatOffers(now, state, lang, chatLang = lang) {
  if (now?.era !== 'original' || !now.here || now.positionKey !== now.key) return [];
  const stage = SEVII_STAGES.indexOf(state?.seviiFirstTrip);         // -1: nothing recorded yet
  const met = {
    bill_invitation_accepted: stage >= 0,
    cinnabar_gym_cleared: !!state.badges?.includes('kanto-volcano'),
    sevii_first_trip_started: stage >= 1, tri_pass: stage >= 1,      // Celio hands over the Tri-Pass on arrival
    lostelle_rescued: stage >= 2, meteorite_delivered: stage >= 2,
    sevii_first_trip_completed: stage >= 3, rainbow_pass: stage >= 4,
  };
  const show = lang === 'ko' ? 'ko' : 'en', say = chatLang === 'ko' ? 'ko' : 'en';
  return availableTransportTrips(SEVII, [now.here.region, now.here.id], id => met[id] ?? null, 'sevii', 'frlg').map(trip => {
    if (FERRY_LINES.includes(trip.service)) {
      return { ...trip, service: 'seagallop', at: now.here.id, how: FERRY[show], text: ferryWords(now.here.id, trip.to, show)[0], line: ferryWords(now.here.id, trip.to, say)[1] };
    }
    const boat = BOATS[trip.service];
    return { ...trip, at: now.here.id, how: show === 'ko' ? '배' : 'Ship', text: boat[show][0], line: boat[say].join(' ') };
  });
}
