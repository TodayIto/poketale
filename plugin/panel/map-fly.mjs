import { MAP_ART } from '../../story/map-data.mjs';

const DIRECTIONS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];

const ROWS = ['e', 'se', 's', 'ne', 'n'], MIRRORED = { w: 'e', sw: 'se', nw: 'ne' }, COLUMNS = ['up', 'glide', 'down'];
const BEAT = ['up', 'glide', 'down', 'glide'];
const BIRD = [54, 45], SHADOW = [44, 22], GUST = [56, 34];    // CSS pixels
const RISE = 48, FADE_MS = 180, PIN_MS = 220, GUST_MS = 300;

const flyDirection = (dx, dy) => DIRECTIONS[Math.round((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360 / 45) % 8];
export const flyDuration = distance => Math.round(Math.max(1500, Math.min(2400, 1100 + distance)));   // map pixels -> ms
function flyFrame(direction, wings) {
  const mirrored = direction in MIRRORED;
  return { x: -BIRD[0] * COLUMNS.indexOf(wings), y: -BIRD[1] * ROWS.indexOf(MIRRORED[direction] ?? direction), mirrored };
}

function flightAt(t, duration, entering = false) {
  const k = Math.min(1, t / duration), along = k * k * (3 - 2 * k), left = duration - t, part = x => Math.max(0, Math.min(1, x));
  return {
    along, high: entering && along < 0.5 ? 1 : 4 * along * (1 - along),
    seen: part(Math.min(entering ? 1 : t / FADE_MS, left / FADE_MS)),
    pin: part(Math.max(entering ? 0 : 1 - t / PIN_MS, 1 - left / PIN_MS)),
  };
}

export const flyer = map => MAP_ART.fly?.birds[MAP_ART.fly.flyers[map]] ?? null;

export function createMapFly(map, layer, pin, win) {
  let parts = null, trip = null, now = null, gust = null, gustFrame;
  const part = (name, [w, h], picture, under) => {
    const el = win.document.createElement('div');
    el.dataset.mapFly = name; el.hidden = true;
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, pointerEvents: 'none', imageRendering: 'pixelated',
      backgroundImage: `url("${picture}")`, willChange: 'transform', zIndex: under ? '0' : '4' });
    if (under) layer.prepend(el); else layer.append(el);
    return el;
  };
  function start({ from, to, entering = false, duration }) {
    reset();
    const { shadow, gust: ring } = MAP_ART.fly;
    parts ??= { gust: part('gust', GUST, ring, true), shadow: part('shadow', SHADOW, shadow, true), bird: part('bird', BIRD, flyer(map), false) };
    const dx = to[0] - from[0], dy = to[1] - from[1];
    trip = { from, to, entering, duration, direction: flyDirection(dx, dy), distance: Math.hypot(dx, dy), beat: 0, last: 0, landing: false };
    if (!entering) blow(from);
  }

  function step(t) {
    const { from, to, duration, entering } = trip;
    now = flightAt(t, duration, entering);
    trip.beat += (t - trip.last) / (72 + 48 * now.high); trip.last = t;        // quick beats near the ground, slow ones higher up
    now.wings = now.high > 0.9 ? 'glide' : BEAT[Math.floor(trip.beat) % 4];
    now.at = [from[0] + (to[0] - from[0]) * now.along, from[1] + (to[1] - from[1]) * now.along];
    if (duration - t < GUST_MS / 2 && !trip.landing) { trip.landing = true; blow(to); }
    return now.at;
  }

  function blow(at) {
    gust = { at, since: win.performance.now() };
    if (gustFrame === undefined) fade();
  }
  function fade() {
    gustFrame = undefined;
    const i = Math.floor((win.performance.now() - gust.since) / (GUST_MS / 3));
    if (i > 2 || !layer.isConnected) { gust = null; parts.gust.hidden = true; return; }
    parts.gust.style.backgroundPosition = `0 ${-GUST[1] * i}px`;
    gustFrame = win.requestAnimationFrame(fade);
  }

  function put(el, [w, h], x, y, tx, ty, more = '') {
    el.style.transform = `translate3d(${Math.round(x - w / 2 + tx) - tx}px,${Math.round(y - h / 2 + ty) - ty}px,0)${more}`;
    el.hidden = false;
  }
  // called from the map's own frame with its zoom and camera
  function place(z, tx, ty) {
    if (gust) put(parts.gust, GUST, gust.at[0] * z, gust.at[1] * z, tx, ty);
    if (!trip || !now) return;
    const { bird, shadow } = parts, x = now.at[0] * z, y = now.at[1] * z;

    const arc = now.high * Math.min(RISE, trip.distance * z * 0.24), room = Math.max(2, y + ty - BIRD[1] * 0.6 - 4);
    const up = arc / (1 + (arc / room) ** 4) ** 0.25, picture = flyFrame(trip.direction, now.wings);
    bird.dataset.wings = now.wings; bird.dataset.direction = trip.direction;
    bird.style.backgroundPosition = `${picture.x}px ${picture.y}px`;
    bird.style.opacity = String(now.seen);
    put(bird, BIRD, x, y - up - BIRD[1] * 0.1, tx, ty, picture.mirrored ? ' scaleX(-1)' : '');
    // the shadow keeps to the ground, smaller and paler the higher it flies
    shadow.style.opacity = String((1 - 0.2 * now.high) * now.seen);
    shadow.style.transform = `translate3d(${x - SHADOW[0] / 2}px,${y - SHADOW[1] / 2}px,0) scale(${1 - 0.34 * now.high})`;
    shadow.hidden = false;
    pin.style.opacity = String(now.pin);
  }
  // the trip is over: the pin is back
  function land() {
    if (parts) parts.bird.hidden = parts.shadow.hidden = true;
    pin.style.opacity = ''; trip = null; now = null;
  }
  function reset() {
    if (gustFrame !== undefined) win.cancelAnimationFrame(gustFrame);
    gustFrame = undefined; gust = null;
    if (parts) parts.gust.hidden = true;
    land();
  }
  return { start, step, place, land, reset };
}
