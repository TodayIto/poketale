// Ships, planes, trains and buses on the map. Their pictures, ways and berths come with the maps (MAP_ART.rides and each
// service's `animation`); how they move is here: Galar's trains, the ships and planes of Hoenn, Unova and Kalos, Alola's
// boats and buses. Every ship gathers way, slows down at the pier and lies still for a moment before you step ashore.
//
// A film is a ride made ready to play: `at(ms)` says everything that is seen at that moment, so it never depends on how
// often the page draws. Its `start` and `end` are what lies on the map before and after ({ pictures, docked }): a ship
// that has sailed is painted out of the map at its old berth and lies at the new one, for as long as the player stays there.
import { MAP_ART, pictureUrl } from '../../story/map-data.mjs';

// map pixels per second; a stop is a wait
const PACE = {
  hoenn: { road: 153, board: 153, boat: 297, ship: 342 },
  unova: { road: 110, ship: 165, plane: 340, rail: 300 },
  kalos: { rail: 540 },
};
const FERRY_PACE = { north: 178, west: 206 }, HULL = 14;      // Sinnoh: see ferryFilm()
const LEAVE_MS = 800, DOCK_MS = 1200, STOP_MS = 306;          // a ship: see voyage(); how long it lies before you step ashore
const FLIGHT = 34;                                            // how high a plane climbs
const WAKE_MARKS = 26, WAKE_STEP = 1 / 60, WAKE_LIFE = 0.45;  // Alola: a mark every 1/60 second, seen for 0.45 seconds
const SAILS = ['ship', 'plane'], AFLOAT = ['ship', 'boat'];
const art = () => MAP_ART.rides;
const same = (p, q) => p[0] === q[0] && p[1] === q[1];
const smooth = k => k * k * (3 - 2 * k);
const NOTHING = { pictures: {}, docked: {} };
const pictureOf = name => art()?.pictures[name] ?? name;          // Sinnoh's ferries come with their berths, as pictures

// a line with the point so many pixels along it, which way it heads there, and how far that is (0 to 1)
function track(points) {
  const legs = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    legs.push({ a, b, len, from: length });
    length += len;
  }
  return { length, at(distance) {
    const d = Math.max(0, Math.min(length, distance)), i = Math.max(0, legs.findIndex(leg => leg.from + leg.len >= d)), { a, b, len, from } = legs[i], k = len ? (d - from) / len : 0;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: b[0] - a[0], leg: i, done: length ? d / length : 1 };
  } };
}

// How a ship sails a way so many pixels long: it gathers way, keeps its pace (pixels per second) and slows down at the pier.
// A crossing too short for that stays below its pace, with the same gathering and slowing. `sailed`: how far it has come
// after so many ms; `stir`: how much it stirs the water then (0 to 1).
function voyage(length, pace) {
  const k = Math.min(1, Math.sqrt(length / (pace / 1000 * (LEAVE_MS + DOCK_MS) / 2))), top = pace / 1000 * k, leave = LEAVE_MS * k, dock = DOCK_MS * k, ms = length / top + (leave + dock) / 2;
  return { ms, stir: t => Math.max(0, Math.min(1, t / leave, (ms - t) / dock)),
    sailed: t => (t <= 0 ? 0 : t >= ms ? length : t < leave ? top * t * t / (2 * leave) : t > ms - dock ? length - top * (ms - t) ** 2 / (2 * dock) : top * (t - leave / 2)) };
}

// ---------------------------------------------------------------- a train of Galar: one picture every 40 ms
export function trainFilm(name, back) {
  const train = art()?.trains[name], frames = back ? train?.reverse : train?.forward;
  if (!frames || !pictureUrl(name)) return null;
  return { ms: (frames.length - 1) * train.frame_ms, train: name, at(ms) {
    const [number, x, y] = frames[Math.min(frames.length - 1, Math.floor(ms / train.frame_ms))];
    return { pin: null, eye: [x, y], train: { number, x, y } };
  } };
}

// the empty water over every ship of a group that is drawn on the map, but for the one at `except`
const coversOf = (group, except) => group.filter(berth => berth.baked && berth !== except).map(({ cover, left, top }) => ({ src: cover, left, top }));

// ---------------------------------------------------------------- Hoenn, Unova and Kalos: a way in parts
// The marker walks the `road` parts; on the others the ship, plane or light carries it.
function partsFilm({ world, style, parts, berths = {}, sprite }, lying) {
  const pace = PACE[world], sail = parts.findIndex(part => SAILS.includes(part.kind));
  const berthAt = point => Object.keys(berths).find(id => same(berths[id].anchor, point));
  const ends = sail < 0 ? [parts[0].points[0], parts.at(-1).points.at(-1)] : [parts[sail].points[0], parts[sail].points.at(-1)];
  // a ship that goes nowhere (the Plasma Frigate) lies at its one berth all the time
  const [from, to] = sail < 0 ? Array(2).fill(berthAt(ends[0]) ?? berthAt(ends[1])) : ends.map(berthAt);
  const own = berths[from ?? to], key = own && `${world}:${own.group}`, group = own ? Object.values(berths).filter(berth => berth.group === own.group) : [];
  const moving = sprite ?? group.find(berth => !berth.baked)?.sprite ?? own?.sprite;
  // what lies on the map with the ship at one of its berths; at a place without one it lies where its way ends
  const covers = except => coversOf(group, except);
  function docked(id, end) {
    if (!key) return [];
    const berth = berths[id];
    if (berth) return [...covers(berth), ...(berth.baked ? [] : [{ src: berth.sprite, left: berth.left, top: berth.top }])];
    const [a, b] = end ? parts[sail].points.slice(-2) : parts[sail].points;
    return [...covers(), { src: moving, at: ends[end], flip: b[0] < a[0] }];
  }
  const lie = pictures => ({ pictures: { ...lying.pictures, ...(key ? { [key]: pictures } : {}) }, docked: lying.docked });
  // Mr. Briney's boat has no berth and no picture on the map: it lies where you left it, or where it is about to leave from
  const boats = parts.filter(part => part.kind === 'boat'), quay = `${world}:boat`, moor = pictures => ({ pictures: { ...lying.pictures, [quay]: pictures }, docked: lying.docked });
  const waits = (points, a, b) => [{ src: moving, at: points.at(a), flip: points.at(b)[0] < points.at(b - 1)[0] - 0.5 }];
  const start = boats.length ? moor(lying.pictures[quay] ?? waits(boats[0].points, 0, 1)) : lie(from || !key ? docked(from, 0) : lying.pictures[key] ?? docked(from, 0));
  const under = boats.length ? moor([]) : lie(covers()), landed = boats.map(({ points }) => moor(waits(points, -1, -1))), end = landed.at(-1) ?? lie(docked(to, 1));

  let ms = 0;
  const scenes = parts.map((part, i) => {
    const way = track(part.points), trip = AFLOAT.includes(part.kind) ? voyage(way.length, pace[part.kind]) : null, sailings = parts.slice(0, i).filter(p => p.kind === 'boat').length;
    const scene = { part, i, way, trip, since: ms, lie: boats.length ? landed[sailings - 1] ?? start : sail < 0 || i < sail ? start : i > sail ? end : under };
    ms += trip ? trip.ms + STOP_MS : part.kind === 'stop' ? STOP_MS : way.length / pace[part.kind] * 1000;
    return scene;
  });
  return { ms, start, end, sprite: moving, lies: [start, under, ...landed, end], at(t) {
    const { part, i, way, trip, since, lie } = scenes.findLast(scene => scene.since <= t) ?? scenes[0], { kind, points } = part, sea = t - since;
    if (trip && sea >= trip.ms) {                                                  // at the pier: still for a moment, then you step ashore
      const k = smooth(Math.min(1, (sea - trip.ms) / STOP_MS)), [x, y] = points.at(-1), [qx, qy] = parts[i + 1]?.points[0] ?? points.at(-1);
      return { pin: null, eye: [x + (qx - x) * k, y + (qy - y) * k], lie: scenes[i + 1]?.lie ?? end, ship: [x, y] };
    }
    const { x, y, dx, done } = way.at(trip ? trip.sailed(sea) : sea / 1000 * (pace[kind] ?? 0)), at = [x, y];
    const ship = more => ({ kind: 'ship', world, sprite: moving, x, y, flip: dx < -0.5, ms: t, ...more });
    if (kind === 'rail') return { pin: null, eye: at, lie, pulse: { style, points, x, y, done, ms: t } };
    if (kind === 'plane') return { pin: null, eye: at, lie, vehicle: ship({ kind, done }) };
    if (trip) return { pin: null, eye: at, lie: under, ship: at, vehicle: ship({ stir: trip.stir(sea) }) };
    return { pin: at, eye: at, lie, ship: Object.values(lie.pictures).flat().find(picture => picture.at)?.at };
  } };
}

// ---------------------------------------------------------------- Sinnoh: a road that leads over the water
// The ship sails from the berth it lies at to the other one. The two ends of its line are where you step aboard and ashore,
// not places for a ship. `step`: how long a map pixel takes on foot.
export function ferryFilm({ world, parts, berths, from, to, step }, lying = NOTHING) {
  const sail = parts.findIndex(part => part.kind === 'ship'), a = berths[from], b = berths[to], group = Object.values(berths).filter(berth => berth.group === a.group);
  const lie = pictures => ({ pictures: { ...lying.pictures, [`${world}:${a.group}`]: pictures }, docked: lying.docked });
  const docked = berth => lie([...coversOf(group, berth), ...(berth.baked ? [] : [{ src: berth.sprite, left: berth.left, top: berth.top }])]);
  const middle = ({ left, top, width }) => [left + width / 2, top + HULL / 2];
  const [out, back] = [parts.slice(0, sail), parts.slice(sail + 1)].map(roads => track(roads.flatMap(road => road.points)));
  const way = track([middle(a), ...parts[sail].points.slice(1, -1), middle(b)]), trip = voyage(way.length, FERRY_PACE[a.group]);
  const aboard = out.length * step, moored = aboard + trip.ms, ashore = moored + STOP_MS;
  const start = docked(a), under = lie(coversOf(group)), end = docked(b), quay = parts[sail].points.at(-1);
  const onFoot = (road, t, lie, ship) => { const { x, y } = road.at(t / step), at = [x, y]; return { pin: at, eye: at, lie, ship }; };
  return { ms: ashore + back.length * step, start, end, sprite: a.sprite, lies: [start, under, end], at(t) {
    if (t < aboard) return onFoot(out, t, start, middle(a));
    if (t >= ashore) return onFoot(back, t - ashore, end, middle(b));
    if (t >= moored) { const k = smooth((t - moored) / STOP_MS), [x, y] = middle(b); return { pin: null, eye: [x + (quay[0] - x) * k, y + (quay[1] - y) * k], lie: end, ship: [x, y] }; }
    const { x, y } = way.at(trip.sailed(t - aboard));
    return { pin: null, eye: [x, y], lie: under, ship: [x, y], vehicle: { kind: 'ship', world, sprite: a.sprite, x, y, ms: t, stir: trip.stir(t - aboard) } };
  } };
}

// ---------------------------------------------------------------- Alola: one vehicle from berth to berth
// A vehicle keeps the slot it lies in; one that comes in takes the first free slot, and where another lies it goes round
// by the harbour's gate.
function berthFilm({ world, from, to, vessel, via }, lying) {
  const { slots, gates, vessels } = art().fleets[world], { sprite, kind, speed } = vessels[vessel];
  const others = Object.entries(lying.docked).filter(([id]) => id !== vessel).map(([, dock]) => dock);
  const stop = (berth, mine) => {
    const taken = others.filter(dock => dock.berth === berth).map(dock => dock.slot);
    const slot = mine?.berth === berth ? mine.slot : slots[berth].findIndex((_, i) => !taken.includes(i));
    return { berth, slot, at: slots[berth][slot], gate: slot > 0 || taken.length ? gates[berth] : null };
  };
  const a = stop(from, lying.docked[vessel]), b = stop(to);
  if (!a.at || !b.at || a.gate === undefined || b.gate === undefined) return null;
  const points = [a.at, ...(a.gate ? [a.gate] : []), ...via, ...(b.gate ? [b.gate] : []), b.at], way = track(points), key = `${world}:${vessel}`;
  const heading = leg => { let flip = points[1][0] < points[0][0]; for (let i = 0; i <= leg; i++) if (points[i + 1][0] !== points[i][0]) flip = points[i + 1][0] < points[i][0]; return flip; };
  const lies = ({ berth, slot, at }, flip) => ({ pictures: { ...lying.pictures, [key]: [{ src: sprite, at, flip }] }, docked: { ...lying.docked, [vessel]: { berth, slot } } });
  const under = { pictures: { ...lying.pictures, [key]: [] }, docked: lying.docked };
  const start = lies(a, heading(0)), end = lies(b, b.at[0] < points.at(-2)[0]), water = kind !== 'bus', trip = water ? voyage(way.length, speed) : { ms: way.length / speed * 1000, sailed: t => t / 1000 * speed, stir: () => 1 };
  return { ms: trip.ms + (water ? STOP_MS : 0), start, end, sprite, lies: [start, under, end], at(t) {
    if (t >= trip.ms) return { pin: null, eye: b.at, lie: end, ship: water ? b.at : undefined };
    const { x, y, leg } = way.at(trip.sailed(t)), seconds = t / 1000, stir = trip.stir(t), wake = [];
    if (water) for (let i = Math.min(WAKE_MARKS, Math.floor(seconds / WAKE_STEP + 1e-6)) - 1; i >= 0; i--) {
      const mark = way.at(trip.sailed(t - i * WAKE_STEP * 1000));
      wake.push({ x: mark.x, y: mark.y + 5, life: WAKE_LIFE - (i + 1) * WAKE_STEP });
    }
    return { pin: null, eye: [x, y], lie: under, ship: water ? [x, y] : undefined, vehicle: { kind, world, sprite, x, y: y + (water ? Math.sin(seconds * 9) * 1.2 * stir : 0), flip: heading(leg), wake, stir } };
  } };
}

// The film of a ride (`film` of an offer, story/map-rides.mjs); null: these maps have no pictures of it, and the marker
// goes alone. `lying` is the `end` of the ride that brought the player here.
export function rideFilm(ride, lying = NOTHING) {
  if (!ride || !art()) return null;
  return ride.vessel ? berthFilm(ride, lying) : partsFilm(ride, lying);
}

// ---------------------------------------------------------------- on the page
const REACH = 100;                                            // the moving picture's canvas reaches this far around the vehicle
const PULSE = {
  subway_pulse: { drift: 45, under: 'rgba(24,16,10,.72)', line: 'rgba(214,146,76,.85)', on: 'rgba(255,214,110,.95)', off: 'rgba(196,132,72,.65)',
    glow: 11, light: ['rgba(255,245,190,.98)', 'rgba(255,186,82,.8)', 'rgba(180,104,40,0)'], core: ['#fff8dc', '#5c3412', 4.2] },
  rail_pulse: { drift: 40, under: 'rgba(12,22,42,.72)', line: 'rgba(94,178,255,.9)', on: 'rgba(170,225,255,.95)', off: 'rgba(94,178,255,.65)',
    glow: 12, light: ['rgba(240,250,255,.98)', 'rgba(94,178,255,.82)', 'rgba(44,112,214,0)'], core: ['#f2f8ff', '#1b4585', 4.4] },
};
const SVG = 'http://www.w3.org/2000/svg';
let pulses = 0;

export function createMapVehicles(world, svg, win) {
  const doc = win.document, images = new Map(), laid = new Map();
  let yard = null, canvas = null, train = null, pulse = null;
  const absolute = (tag, before, style = {}) => {
    const el = doc.createElement(tag);
    Object.assign(el.style, { position: 'absolute', pointerEvents: 'none', imageRendering: 'pixelated', ...style });
    world.insertBefore(el, before);
    return el;
  };
  function image(name) {
    if (!images.has(name)) { const el = new win.Image(); el.src = pictureOf(name); images.set(name, el); }
    return images.get(name);
  }

  // pictures that lie still: ships at their berths, and the empty water that hides a ship drawn on the map
  const nameOf = ({ src, left, top, at, flip }) => `${src} ${at ?? [left, top]} ${!!flip}`;
  function lay(picture) {
    const name = nameOf(picture);
    if (laid.has(name)) return laid.get(name);
    yard ??= absolute('div', svg, { left: '0', top: '0' });
    const { src, left, top, at, flip } = picture, el = doc.createElement('img');
    el.alt = ''; el.hidden = true; el.dataset.ride = src.startsWith('data:') ? '' : src; el.src = pictureOf(src);
    Object.assign(el.style, { position: 'absolute', maxWidth: 'none', left: `${at ? at[0] : left}px`, top: `${at ? at[1] : top}px`, transform: `${at ? 'translate(-50%,-50%)' : ''}${flip ? ' scaleX(-1)' : ''}` || 'none' });
    yard.append(el);
    laid.set(name, el);
    return el;
  }
  function rest(lie) {
    const now = new Set(Object.values(lie?.pictures ?? {}).flat().map(picture => { lay(picture); return nameOf(picture); }));
    for (const [name, el] of laid) el.hidden = !now.has(name);
  }

  function drawVehicle({ kind, world: where, sprite, x, y, flip, ms, done, wake, stir = 1 }) {
    canvas ??= absolute('canvas', null, { left: '0', top: '0', willChange: 'transform' });
    if (!canvas.width || canvas.width !== 2 * REACH) canvas.width = canvas.height = 2 * REACH;
    const picture = image(sprite), { naturalWidth: w, naturalHeight: h } = picture, left = Math.round(x) - REACH, top = Math.round(y) - REACH, c = canvas.getContext('2d');
    canvas.style.transform = `translate(${left}px,${top}px)`;
    canvas.hidden = false;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.imageSmoothingEnabled = false;
    c.translate(-left, -top);
    const ring = (cy, rx) => { c.strokeStyle = `rgba(180,238,255,${0.75 * stir})`; c.lineWidth = 2; c.beginPath(); c.ellipse(x, cy, rx, 4, 0, 0, Math.PI * 2); c.stroke(); };
    let up = 0, scale = 1;
    if (kind === 'plane') {
      up = Math.sin(done * Math.PI) * FLIGHT; scale = 1 + Math.sin(done * Math.PI) * 0.25;
      c.fillStyle = 'rgba(10,16,28,.38)';
      c.beginPath(); c.ellipse(x, y + 8, 16 * (1 - up / 110), 6 * (1 - up / 110), 0, 0, Math.PI * 2); c.fill();
    } else if (wake) for (const mark of wake) { c.fillStyle = `rgba(220,245,255,${mark.life * 1.4 * stir})`; c.fillRect(Math.round(mark.x) - 2, Math.round(mark.y), 4, 2); }
    else if (where === 'hoenn') ring(y + h * 0.35, w * 0.45 + 4 + Math.sin(ms / 125) * 2);
    else ring(y + 7, 17 + Math.sin(ms / 120) * 2);
    c.translate(Math.round(x), Math.round(y - up));
    c.scale(flip ? -scale : scale, scale);
    if (w) c.drawImage(picture, -Math.round(w / 2), -Math.round(h / 2));
  }

  function stage(name) {
    if (train?.name === name) return train;
    train?.track.remove(); train?.cell.remove();
    const { track: line, left, top, cell: size } = art().trains[name];
    const rail = absolute('img', svg, { left: `${left}px`, top: `${top}px`, maxWidth: 'none' }), cell = absolute('div', null, { left: '0', top: '0', width: `${size}px`, height: `${size}px`, overflow: 'hidden', willChange: 'transform' });
    const sheet = doc.createElement('img');
    rail.alt = sheet.alt = ''; rail.hidden = cell.hidden = true; rail.src = line; sheet.src = pictureUrl(name);
    Object.assign(sheet.style, { position: 'absolute', left: '0', top: '0', maxWidth: 'none' });
    cell.append(sheet);
    return (train = { name, track: rail, cell, sheet });
  }
  function drawTrain(name, { number, x, y }) {
    const { track: rail, cell, sheet } = stage(name), { cell: size, columns } = art().trains[name];
    rail.hidden = cell.hidden = false;
    cell.style.transform = `translate(${x - size / 2}px,${y - size / 2}px)`;
    sheet.style.transform = `translate(${-size * (number % columns)}px,${-size * Math.floor(number / columns)}px)`;
  }

  // a line under the ground: a dashed way, a ring at either end, and a light that runs along it
  function drawPulse({ style, points, x, y, done, ms }) {
    const look = PULSE[style], beat = 0.5 + 0.5 * Math.sin(ms / 110), id = pulse?.id ?? `pkm-pulse-${++pulses}`;
    if (!pulse) {
      const el = doc.createElementNS(SVG, 'svg');
      el.setAttribute('viewBox', svg.getAttribute('viewBox'));
      world.append(el);
      pulse = { el, id };
    }
    const line = (color, width) => `<polyline points="${points.map(p => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="7 6" stroke-dashoffset="${-(ms / look.drift) % 13}"/>`;
    const ring = ([cx, cy], on) => `<circle cx="${cx}" cy="${cy}" r="${on ? 10 + beat * 3 : 8}" fill="none" stroke="${on ? look.on : look.off}" stroke-width="${on ? 2.5 : 1.5}"/>`;
    const [middle, half, rim] = look.light, [core, edge, r] = look.core;
    pulse.el.innerHTML = `<defs><radialGradient id="${id}"><stop offset=".07" stop-color="${middle}"/><stop offset=".49" stop-color="${half}"/><stop offset="1" stop-color="${rim}"/></radialGradient></defs>`
      + line(look.under, 6) + line(look.line, 3) + ring(points[0], done < 0.12) + ring(points.at(-1), done > 0.88)
      + `<circle cx="${x}" cy="${y}" r="${look.glow + beat * 4}" fill="url(#${id})"/><circle cx="${x}" cy="${y}" r="${r}" fill="${core}" stroke="${edge}" stroke-width="1.5"/>`;
  }

  return {
    rest,
    // resolves when everything the film shows can be drawn at once; a picture that will not load does not hold the ride up
    ready(film) {
      const all = [...(film.lies ?? []).flatMap(lie => Object.values(lie.pictures).flat()).map(lay), ...(film.sprite ? [image(film.sprite)] : []),
        ...(film.train ? [stage(film.train).track, stage(film.train).sheet] : [])];
      return Promise.race([Promise.allSettled(all.map(el => el.decode())), new Promise(done => win.setTimeout(done, 2000))]);
    },
    show(film, { lie, vehicle, train: carriage, pulse: light }) {
      rest(lie);
      if (vehicle) drawVehicle(vehicle); else if (canvas) canvas.hidden = true;
      if (carriage) drawTrain(film.train, carriage);
      if (light) drawPulse(light); else if (pulse) pulse.el.innerHTML = '';
    },
    // the ride is over or was given up: nothing of it stays; what lies at a berth is laid out again by rest()
    reset() {
      rest(null);
      if (canvas) canvas.hidden = true;
      if (train) { train.track.remove(); train.cell.remove(); train = null; }
      if (pulse) { pulse.el.remove(); pulse = null; }
    },
  };
}
