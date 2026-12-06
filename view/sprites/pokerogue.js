import { canvasBounds } from './showdown.js';
import { unionBounds } from './placement.js';
import STILL from './pokerogue-still.json' with { type: 'json' };

export const pokerogueSheetPath = (mon, back, reference) => `images/pokemon/${back ? 'back/' : ''}${mon.shiny ? 'shiny/' : ''}${reference.key}.png`;

export function pokerogueStillCanvas(img, mon, back, reference) {
  const direction = back ? 'b' : 'f', frames = STILL[reference.key];
  const [x, y, w, h, sx, sy] = (mon.shiny && frames[`s${direction}`]) || frames[direction];
  const [width, height] = reference.values;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  canvas.getContext('2d').drawImage(img, x, y, w, h, sx, sy, w, h);
  return canvas;
}

export async function loadPokerogueStill(assets, mon, back, key, reference) {
  const url = assets.url(pokerogueSheetPath(mon, back, reference));
  const img = await assets.loadImage(url);
  assets.life.check();
  const [width, height] = reference.values;
  const canvas = pokerogueStillCanvas(img, mon, back, reference);
  // Measure the displayed frame. Airborne stills retain their animation phase
  // via the reference bounds in spriteHover; grounded stills use their feet.
  const bounds = canvasBounds(canvas);
  if (!bounds) throw new Error('PokeRogue still has no opaque pixels');
  assets.scene.textures.addCanvas(key, canvas).add(0, 0, 0, 0, width, height);
  assets.scene.anims.create({ key, frames: [{ key, frame: 0 }], repeat: -1 });
  const result = { key, frame: 0, width, height, bounds, url, source: 'pokerogue', still: true, spriteId: mon.spriteId, pokerogue: reference };
  assets.diagnostics.push({ sprite: mon.spriteId, back, url, still: true, width, height, bounds });
  return result;
}

// Reconstruct trimmed frames in sourceSize coordinates before measuring them.
export function pokerogueGeometry(image, atlas) {
  const frames = atlas.textures.flatMap(texture => texture.frames);
  const width = frames[0].sourceSize.w, height = frames[0].sourceSize.h;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const bounds = unionBounds(frames.map(f => {
    if (f.rotated || f.sourceSize.w !== width || f.sourceSize.h !== height) throw new Error('Unsupported PokeRogue atlas geometry');
    context.clearRect(0, 0, width, height);
    context.drawImage(image, f.frame.x, f.frame.y, f.frame.w, f.frame.h,
      f.spriteSourceSize.x, f.spriteSourceSize.y, f.frame.w, f.frame.h);
    return canvasBounds(canvas);
  }));
  return { width, height, bounds };
}
