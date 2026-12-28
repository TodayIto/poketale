import { MAP_ART } from '../../story/map-data.mjs';

// The pictures (Lapras in eight directions, two frames each, its wake and splash) come with the maps; how they are placed
// and timed is here. Sizes and distances are map pixels.
const directions = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'], hysteresis = 6;
const wide = [28, 22], narrow = [26, 22];
const sizes = { e: wide, se: wide, s: narrow, sw: wide, w: wide, nw: wide, n: narrow, ne: wide, splash: [32, 20], wake: [16, 10] };
const ANCHOR_Y = 0.72, BOB = 0.6, BOB_MS = 1100, FRAME_MS = 260, SPLASH_MS = 270, WAKE_BEHIND = [12, 20];

export function pickSurfDirection(dx, dy, previous) {
  if (!dx && !dy) return previous ?? 'e';
  const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
  const i = directions.indexOf(previous);
  if (i >= 0 && Math.abs((angle - i * 45 + 540) % 360 - 180) <= 22.5 + hysteresis) return previous;
  return directions[Math.floor((angle + 22.5) / 45) % directions.length];
}

// Map-local sprite coordinates; no travel timing, camera or routing policy here.
export function createMapSurf(world, pin, win, reducedMotion) {
  let layers, direction, entryDistance, wasWater = false, splashFrame;
  const getLayers = () => layers ??= ['wake-1', 'wake-2', 'splash', 'lapras'].map(name => {
    const image = world.ownerDocument.createElement('img');
    image.alt = '';
    image.dataset.mapSurf = name;
    image.hidden = true;
    Object.assign(image.style, { position: 'absolute', pointerEvents: 'none', imageRendering: 'pixelated' });
    world.append(image);
    return image;
  });
  function place(image, frame, [x, y], [w, h], anchor, opacity = 1) {
    if (image.dataset.frame !== frame) {
      image.dataset.frame = frame;
      image.src = MAP_ART.surf[frame] ?? '';
    }
    Object.assign(image.style, {
      width: `${w}px`, height: `${h}px`, opacity: String(opacity),
      left: `${Math.round(x - w / 2)}px`, top: `${Math.round(y - h * anchor)}px`,
    });
    image.hidden = false;
  }
  function hideSwimmer() {
    if (layers) {
      layers[0].hidden = layers[1].hidden = layers[3].hidden = true;
      delete layers[3].dataset.surfDir;
    }
    pin.classList.remove('map-surf-pin-hidden');
  }
  function clearSplash() {
    if (splashFrame !== undefined) win.cancelAnimationFrame(splashFrame);
    splashFrame = undefined;
    if (layers) layers[2].hidden = true;
  }
  function splash([x, y], now) {
    clearSplash();
    const image = getLayers()[2], duration = SPLASH_MS;
    function paint(t) {
      if (t - now >= duration || reducedMotion.matches || !world.isConnected) return clearSplash();
      place(image, `splash_${1 + Math.floor(Math.max(0, t - now) / (duration / 3))}`, [x, y + 2], sizes.splash, 0.55, 0.95);
      splashFrame = win.requestAnimationFrame(paint);
    }
    paint(now);
  }
  function reset() {
    hideSwimmer();
    clearSplash();
    wasWater = false;
    direction = undefined;
  }
  function finish(at, now) {
    if (wasWater && !reducedMotion.matches) splash(at, now);
    hideSwimmer();
    wasWater = false;
    direction = undefined;
  }
  function frame(kind, at, a, b, distance, startDistance, now) {
    if (reducedMotion.matches || kind === 'ship' || kind === 'fly' || kind === 'rail' || kind === 'train' || kind === 'marsh') return reset();
    if (kind !== 'water') {
      if (wasWater) finish(a, now);
      return;
    }
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (!len) return;
    if (!wasWater) {
      entryDistance = startDistance;
      splash(a, now);
    }
    wasWater = true;
    direction = pickSurfDirection(dx, dy, direction);
    const [wake1, wake2, , lapras] = getLayers();
    pin.classList.add('map-surf-pin-hidden');
    lapras.dataset.surfDir = direction;
    const [x, y] = at;
    const cycle = Math.floor(now / FRAME_MS) % 2;
    const bob = Math.sin(now * 2 * Math.PI / BOB_MS) * BOB;
    place(lapras, `${direction}_${cycle ? 'b' : 'a'}`, [x, y + bob], sizes[direction], ANCHOR_Y);
    const wakeFrame = Math.floor(now / 220) % 2;
    for (const [i, wake] of [wake1, wake2].entries()) {
      if (distance - entryDistance < (i ? 15 : 7)) { wake.hidden = true; continue; }
      const offset = WAKE_BEHIND[i];
      place(wake, `wake_${1 + ((wakeFrame + i) % 2)}`, [x - dx / len * offset, y - dy / len * offset + 2],
        sizes.wake, 0.5, i ? 0.56 : 0.92);
    }
  }
  return { frame, finish, reset };
}
