const samePlace = (a, b) => a[0] === b[0] && a[1] === b[1];

function missing(rule, judge) {
  if (rule.requires_none?.some(id => judge(id) === true)) return null;
  const ids = [...rule.requires ?? [], ...rule.requires_all ?? []].filter(id => judge(id) === false);
  const any = rule.requires_any;
  if (any && !any.some(id => judge(id) !== false)) {
    if (!any.length) return null;
    ids.push(any[0]);
  }
  return ids;
}

// Every place the services of a map stop at, as [region, place].
export const stopsOf = meta => [...new Map((meta.transport_services ?? [])
  .flatMap(s => (s.stops ? s.stops.map(stop => stop.place) : [s.from, s.to])).map(p => [p.join(':'), p])).values()];

// The caller supplies confirmed progress. This function only reads it.
export function availableTransportTrips(meta, at, judge, region, era, blocked = false) {
  if (meta.region !== region || meta.era !== era) return [];
  const trips = [];
  for (const service of meta.transport_services ?? []) {
    const needed = missing(service, judge);
    if (!needed) continue;
    const offer = (to, ...stops) => {
      const needs = stops.map(stop => missing(stop, judge));
      if (needs.includes(null)) return;
      const absent = [...new Set([...needed, ...needs.flat()])];
      if (!!absent.length !== blocked) return;
      const trip = { service: service.id, mode: service.mode, to: [...to] };
      if (blocked) trip.missing = absent;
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
      if (!origin) continue;
      const back = service.oneway ? service.stops.indexOf(origin) : -1;           // a one-way service only goes down its list
      for (const [i, stop] of service.stops.entries()) {
        if (stop !== origin && i > back) offer(stop.place, origin, stop);
      }
    } else if (samePlace(service.from, at)) {
      offer(service.to);
    }
  }
  return trips;
}
