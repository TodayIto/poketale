import { MAP_INDEX, onMaps, placesOfWorld, transportOf, worldVariant } from './map-data.mjs';
import { storyJudge } from './map-conditions.mjs';
import { availableTransportTrips, stopsOf } from './transport-services.mjs';
import { rideLine } from './map-trip.mjs';

const WORLDS = ['hoenn', 'unova', 'kalos', 'alola', 'paldea', 'kitakami', 'blueberry'];
let PLACES = {};
onMaps(() => { PLACES = Object.assign({}, ...WORLDS.map(placesOfWorld)); });
const linesOf = key => WORLDS.filter(id => MAP_INDEX.worlds[id]).map(id => transportOf(id, worldVariant(id, key)));

export const rideStops = key => stopsOf({ transport_services: linesOf(key).flatMap(line => line.transport_services) });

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

const FRIGATE = /^unova_plasma_frigate/;

const lineOf = service => (/^ferry_/.test(service.id) ? 'alola_ferry' : service.id);

function words(service, [region, from], [there, to], lang) {
  const a = PLACES[from].names[lang], b = PLACES[to].names[lang], ride = NAMES[service.id] ?? BY_MODE[service.mode];
  const country = MAP_INDEX.regions[there][lang], goal = region === there || country === b ? b : lang === 'ko' ? `${country} ${b}` : `${b}, ${country}`;
  if (FRIGATE.test(to)) return lang === 'ko' ? ['플라스마프리깃', '배에 타기', `${a}에서 플라스마프리깃에 오릅니다.`]
    : ['Plasma Frigate', 'Go aboard', `Go aboard the Plasma Frigate at ${a}.`];
  if (FRIGATE.test(from)) return lang === 'ko' ? ['플라스마프리깃', `${b}에서 내리기`, `플라스마프리깃에서 내려 ${b}에 갑니다.`]
    : ['Plasma Frigate', `Go ashore at ${b}`, `Leave the Plasma Frigate for ${b}.`];
  return [ride[lang], lang === 'ko' ? `${goal}행` : `${ride.departs} to ${goal}.`, rideLine(a, b, ride, lang)];
}

const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
function pointsOf(service, trip, [region, from], [there, to]) {
  if (region !== there) return null;
  const a = PLACES[from].at[region], b = PLACES[to].at[region], drawn = service.animation?.parts?.flatMap(part => part.points);
  const middle = trip.via ?? service.animation?.via ?? (!drawn ? [] : gap(drawn[0], a) <= gap(drawn.at(-1), a) ? drawn : drawn.toReversed());
  return [a, ...middle, b].filter((p, i, all) => !i || gap(p, all[i - 1]) > 0);
}

function filmOf({ animation, routes }, [region, from], [there, to]) {
  if (region !== there) return null;
  const { parts, berths, style, vessel, via, sprite } = animation ?? {}, ride = { world: region, from, to };
  if (vessel) return { ...ride, vessel, via };
  const way = routes?.find(route => route.from[1] === from && route.to[1] === to)?.parts
    ?? (parts && gap(parts[0].points[0], PLACES[from].at[region]) > gap(parts.at(-1).points.at(-1), PLACES[from].at[region])
      ? parts.toReversed().map(part => ({ ...part, points: part.points.toReversed() })) : parts);
  return way ? { ...ride, style, parts: way, berths, sprite } : null;
}

export function shipAt(key, region, id) {
  for (const line of linesOf(key)) for (const { animation } of line.region === region ? line.transport_services : []) {
    const all = Object.values(animation?.berths ?? {}), berth = animation?.berths?.[id];
    if (berth && !all.some(x => x.baked)) return { [`${region}:${berth.group}`]: [{ src: berth.sprite, left: berth.left, top: berth.top }] };
  }
  return null;
}

export function rideOffers(now, state, lang, chatLang = lang, blocked = false) {
  if (!now?.here || !Number.isInteger(now.key) || (!now.other && now.key < 0) || now.positionKey !== now.key) return [];
  const from = [now.here.region, now.here.id], shown = lang === 'ko' ? 'ko' : 'en', said = chatLang === 'ko' ? 'ko' : 'en', offers = new Map();
  for (const line of linesOf(now.mapEra)) {
    for (const trip of availableTransportTrips(line, from, storyJudge(now, state), line.region, line.era, blocked)) {
      const service = line.transport_services.find(x => x.id === trip.service), key = trip.to.join(':');
      if (!PLACES[trip.to[1]] || (offers.has(key) && service.phase !== 'regular')) continue;
      const [how, text] = words(service, from, trip.to, shown), points = pointsOf(service, trip, from, trip.to);
      offers.set(key, { ...trip, service: lineOf(service), ride: true, at: from[1], how, text, line: words(service, from, trip.to, said)[2], points, film: filmOf(service, from, trip.to),
        length: points?.reduce((sum, p, i) => sum + (i ? gap(p, points[i - 1]) : 0), 0) ?? 0 });
    }
  }
  return [...offers.values()];
}

export const confirmRide = (now, state, lang, { service, from, to }) => rideOffers(now, state, lang)
  .find(trip => trip.service === service && trip.at === from && trip.to[0] === to?.[0] && trip.to[1] === to?.[1]);

export function rideToward(now, state, to, { walk, far, lang, chatLang }) {
  const here = [now.here.region, now.here.id], stops = rideStops(now.mapEra), seen = new Set();
  const from = ([, id]) => { seen.add(id); const near = walk(id); return stops.filter(stop => near.has(stop[1])).flatMap(([r, at]) => rideOffers({ ...now, here: { region: r, id: at } }, state, lang, chatLang)); };
  let legs = from(here).map(offer => ({ first: offer, at: offer.to }));
  while (legs.length) {
    const good = [...new Set(legs.filter(({ at }) => walk(at[1]).has(to)).map(leg => leg.first))].sort((a, b) => far(a.at) - far(b.at));
    if (good.length) return good[0];
    legs = legs.filter(({ at }) => !seen.has(at[1])).flatMap(({ first, at }) => (seen.has(at[1]) ? [] : from(at).map(offer => ({ first, at: offer.to }))));
  }
  return null;
}
