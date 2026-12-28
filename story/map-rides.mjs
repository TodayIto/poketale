// Boats, trains, planes, buses and cable cars you board at a place of the map: Hoenn's, and those of Unova, Kalos, Alola
// and between Paldea, Kitakami and Blueberry Academy. Where they stop, the line they take and what they ask for come from
// the map data (`transport_services`); the words are here. Two worlds have modules of their own: the Sevii Islands, whose
// boats follow the story (map-sevii.mjs), and Sinnoh, whose ferries are part of its roads.
import { MAP_INDEX, onMaps, placesOfWorld, transportOf, worldVariant } from './map-data.mjs';
import { availableTransportTrips, stopsOf } from './transport-services.mjs';
import { ro } from './map.mjs';

const WORLDS = ['hoenn', 'unova', 'kalos', 'alola', 'paldea', 'kitakami', 'blueberry'];
let PLACES = {};
onMaps(() => { PLACES = Object.assign({}, ...WORLDS.map(placesOfWorld)); });
const linesOf = key => WORLDS.filter(id => MAP_INDEX.worlds[id]).map(id => transportOf(id, worldVariant(id, key)));
const keyOf = now => now.mapEra ?? now.era;

// every place a ride of this chat's maps leaves from or lands at, as [region, place]
export const rideStops = key => stopsOf({ transport_services: linesOf(key).flatMap(line => line.transport_services) });

// What a service is called: in the menu, in an English sentence, and the word an English menu departs with.
const SHIP = { ko: '연락선', en: 'Ferry', aboard: 'the ferry', departs: 'Sail' };
const CARGO = { ko: '화물기', en: 'Cargo plane', aboard: 'the cargo plane', departs: 'Fly' };
const NAMES = {
  briney_boat: { ko: '브라이니의 배', en: "Mr. Briney's Boat", aboard: "Mr. Briney's boat", departs: 'Sail' },
  mt_chimney_cable_car: { ko: '굴뚝산 케이블카', en: 'Mt. Chimney Cable Car', aboard: 'the Mt. Chimney cable car', departs: 'Ride' },
  ss_tidal: { ko: '타이드립호', en: 'S.S. Tidal', aboard: 'the S.S. Tidal', departs: 'Sail' },               // the only way to the Battle Resort
  anville_train: { ko: '기어스테이션 열차', en: 'Gear Station train', aboard: 'the Gear Station train', departs: 'Ride' },
  mistralton_lentimas_flight: CARGO, lentimas_mistralton_flight: CARGO,
  kalos_tmv: { ko: 'TMV', en: 'TMV', aboard: 'the TMV', departs: 'Ride' },
  kitakami_school_trip: { ko: '비행기와 버스', en: 'Plane and bus', aboard: 'a plane and then the bus', departs: 'Travel' },
  blueberry_exchange: { ko: '비행기', en: 'Plane', aboard: 'a plane', departs: 'Fly' },
};
const BY_MODE = { ferry: SHIP, ship: SHIP, boat: { ko: '배', en: 'Boat', aboard: 'the boat', departs: 'Sail' }, bus: { ko: '버스', en: 'Bus', aboard: 'the bus', departs: 'Ride' } };
// The Plasma Frigate lies at a berth: you go aboard and ashore, it takes you nowhere.
const FRIGATE = /^unova_plasma_frigate/;
// The ferries between Alola's islands are one row of the menu with their destinations behind it, as the Seagallop Ferry is.
const lineOf = service => (/^ferry_/.test(service.id) ? 'alola_ferry' : service.id);

// Story records a ride asks for. Every other condition is one nobody keeps track of, and closes nothing.
const RECORDS = { hoenn_peeko_rescued: state => state?.hoennPeekoRescued === true, hoenn_route112_magma_gone: state => state?.hoennRoute112MagmaGone === true };

// 을 or 를, by the last syllable read
function eul(word) {
  const code = word.replace(/[)）\s]+$/, '').slice(-1).charCodeAt(0) - 0xac00;
  return `${word}${code >= 0 && code <= 11171 && code % 28 ? '을' : '를'}`;
}
// The academy is Blueberry's own map here, but the Status Window's region of it is Paldea.
const written = (region, lang) => MAP_INDEX.regions[region === 'blueberry' ? 'paldea' : region][lang];

// what the menu calls the ride, where it says it goes, and the line for the bot
function words(service, [region, from], [there, to], lang) {
  const a = PLACES[from].names[lang], b = PLACES[to].names[lang], ride = NAMES[service.id] ?? BY_MODE[service.mode];
  const country = MAP_INDEX.regions[there][lang], goal = region === there || country === b ? b : lang === 'ko' ? `${country} ${b}` : `${b}, ${country}`;
  if (lang === 'ko') {
    const arrived = `상태창에 Region: ${written(there, lang)}, Location: ${eul(b)} 기록합니다.`;
    if (FRIGATE.test(to)) return ['플라스마프리깃', '배에 오릅니다', `${a}에서 플라스마프리깃에 오릅니다. 실제로 배에 오르면 ${arrived}`];
    if (FRIGATE.test(from)) return ['플라스마프리깃', `${ro(b)} 내립니다`, `플라스마프리깃에서 내려 ${b}에 갑니다. 실제로 내리면 ${arrived}`];
    return [ride.ko, `${goal}행`, `${a}에서 ${eul(ride.ko)} 타고 ${goal}에 갑니다. 실제로 도착하면 ${arrived}`];
  }
  const arrived = `write Region: ${written(there, lang)} and Location: ${b} in the Status Window.`;
  if (FRIGATE.test(to)) return ['Plasma Frigate', 'Go aboard.', `Go aboard the Plasma Frigate at ${a}. Once aboard ${arrived}`];
  if (FRIGATE.test(from)) return ['Plasma Frigate', `Go ashore at ${b}.`, `Leave the Plasma Frigate for ${b}. Once ashore ${arrived}`];
  return [ride.en, `${ride.departs} to ${goal}.`, `Take ${ride.aboard} from ${a} to ${goal}. On arrival ${arrived}`];
}

// The line a ride takes on the map, from one stop to the other; null between two maps. The data draws a route per
// direction (Hoenn), the points between the stops (Alola) or one line for both ways (Unova, Kalos).
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
function pointsOf(service, trip, [region, from], [there, to]) {
  if (region !== there) return null;
  const a = PLACES[from].at[region], b = PLACES[to].at[region], drawn = service.animation?.parts?.flatMap(part => part.points);
  const middle = trip.via ?? service.animation?.via ?? (!drawn ? [] : gap(drawn[0], a) <= gap(drawn.at(-1), a) ? drawn : drawn.toReversed());
  return [a, ...middle, b].filter((p, i, all) => !i || gap(p, all[i - 1]) > 0);
}

// What the ride looks like from one stop to the other, for plugin/panel/map-vehicles.mjs: a vehicle and its berths, or a
// way in parts with the ships drawn beside it. null: nothing was made for it, and the marker follows the line alone.
function filmOf({ animation, routes }, [region, from], [there, to]) {
  if (region !== there) return null;
  const { parts, berths, style, vessel, via, sprite } = animation ?? {}, ride = { world: region, from, to };
  if (vessel) return { ...ride, vessel, via };
  const way = routes?.find(route => route.from[1] === from && route.to[1] === to)?.parts
    ?? (parts && gap(parts[0].points[0], PLACES[from].at[region]) > gap(parts.at(-1).points.at(-1), PLACES[from].at[region])
      ? parts.toReversed().map(part => ({ ...part, points: part.points.toReversed() })) : parts);
  return way ? { ...ride, style, parts: way, berths, sprite } : null;
}
// A ship that is a place of its own and is not drawn on the map (the Plasma Frigate): where its picture goes while the
// player is aboard.
export function shipAt(key, region, id) {
  for (const line of linesOf(key)) for (const { animation } of line.region === region ? line.transport_services : []) {
    const all = Object.values(animation?.berths ?? {}), berth = animation?.berths?.[id];
    if (berth && !all.some(x => x.baked)) return { [`${region}:${berth.group}`]: [{ src: berth.sprite, left: berth.left, top: berth.top }] };
  }
  return null;
}

// The rides from where you stand. Only the current, recognized Status Window and recorded story progress can authorize
// boarding. Several services of one trip (the first voyage, the regular ferry) are one offer, the regular one.
export function rideOffers(now, state, lang, chatLang = lang) {
  if (!now?.here || !Number.isInteger(now.key) || now.key < 0 || now.positionKey !== now.key) return [];
  const from = [now.here.region, now.here.id], shown = lang === 'ko' ? 'ko' : 'en', said = chatLang === 'ko' ? 'ko' : 'en', offers = new Map();
  for (const line of linesOf(keyOf(now))) {
    for (const trip of availableTransportTrips(line, from, id => RECORDS[id]?.(state) ?? null, line.region, line.era)) {
      const service = line.transport_services.find(x => x.id === trip.service), key = trip.to.join(':');
      if (!PLACES[trip.to[1]] || (offers.has(key) && service.phase !== 'regular')) continue;
      const [how, text] = words(service, from, trip.to, shown), points = pointsOf(service, trip, from, trip.to);
      offers.set(key, { ...trip, service: lineOf(service), ride: true, at: from[1], how, text, line: words(service, from, trip.to, said)[2], points, film: filmOf(service, from, trip.to),
        length: points?.reduce((sum, p, i) => sum + (i ? gap(p, points[i - 1]) : 0), 0) ?? 0 });
    }
  }
  return [...offers.values()];
}

// the ride chosen in the menu, looked up again before its line goes into the chat
export const confirmRide = (now, state, lang, { service, from, to }) => rideOffers(now, state, lang)
  .find(trip => trip.service === service && trip.at === from && trip.to[0] === to?.[0] && trip.to[1] === to?.[1]);

// The first ride on the way to a place no road leads to: the way with the fewest rides, and of those the one whose stop is
// the shortest walk from here. `walk` gives the places joined on foot to one ([region, id] -> Set of ids), `far` how long
// the way to one is. The offer's `at` is the stop to go to.
export function rideToward(now, state, to, { walk, far, lang, chatLang }) {
  const here = [now.here.region, now.here.id], stops = rideStops(keyOf(now)), seen = new Set();
  const from = ([region, id]) => { seen.add(id); const near = walk(id); return stops.filter(stop => near.has(stop[1])).flatMap(([r, at]) => rideOffers({ ...now, here: { region: r, id: at } }, state, lang, chatLang)); };
  let legs = from(here).map(offer => ({ first: offer, at: offer.to }));
  while (legs.length) {
    const good = [...new Set(legs.filter(({ at }) => walk(at[1]).has(to)).map(leg => leg.first))].sort((a, b) => far(a.at) - far(b.at));
    if (good.length) return good[0];
    legs = legs.filter(({ at }) => !seen.has(at[1])).flatMap(({ first, at }) => (seen.has(at[1]) ? [] : from(at).map(offer => ({ first, at: offer.to }))));
  }
  return null;
}