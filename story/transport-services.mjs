const samePlace = (a, b) => a[0] === b[0] && a[1] === b[1];

// `judge` answers a condition with true, false, or null when nothing keeps track of it (story/map-access.mjs). Only one
// known not to be met closes a service, and only one known to be met counts as done.
const unlocked = (rule, judge) => [...(rule.requires ?? []), ...(rule.requires_all ?? [])].every(id => judge(id) !== false)
  && (!rule.requires_any || rule.requires_any.some(id => judge(id) !== false))
  && !(rule.requires_none ?? []).some(id => judge(id) === true);

// Every place the services of a map stop at, as [region, place].
export const stopsOf = meta => [...new Map((meta.transport_services ?? [])
  .flatMap(s => (s.stops ? s.stops.map(stop => stop.place) : [s.from, s.to])).map(p => [p.join(':'), p])).values()];

// The caller supplies confirmed progress. This function only reads it.
export function availableTransportTrips(meta, at, judge, region, era) {
  if (meta.region !== region || meta.era !== era) return [];
  const trips = [];
  for (const service of meta.transport_services ?? []) {
    if (!unlocked(service, judge)) continue;
    const offer = to => {
      const trip = { service: service.id, mode: service.mode, to: [...to] };
      if (service.routes) {
        const route = service.routes.find(r => samePlace(r.from, at) && samePlace(r.to, to));
        if (!route || !Number.isFinite(route.length) || route.length <= 0 || !Array.isArray(route.via) ||
          !route.via.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return;
        trip.via = route.via.map(point => [...point]);
        trip.length = route.length;
      }
      trips.push(trip);
    };
    if (service.stops) {
      const origin = service.stops.find(stop => samePlace(stop.place, at));
      if (!origin || !unlocked(origin, judge)) continue;
      const back = service.oneway ? service.stops.indexOf(origin) : -1;           // a one-way service only goes down its list
      for (const [i, stop] of service.stops.entries()) {
        if (stop !== origin && i > back && unlocked(stop, judge)) offer(stop.place);
      }
    } else if (samePlace(service.from, at)) {
      offer(service.to);
    }
  }
  return trips;
}
