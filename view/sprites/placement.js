// All coordinates are in the 320 x 180 field, before its 6x render scale.
import { teamOf, infoLayout, fieldPositions } from '../positions.js';
import { spriteHover } from './hover.js';

export const MESSAGE_TOP = 132;
export const INFO_RECTS = Object.freeze({
  enemy: { left: 10, top: 23.5, right: 140, bottom: 54.5 },
  player: { left: 180, top: 87, right: 310, bottom: 129 },
});

export function infoRect(double, position, compact = null) {
  if (compact) return { left: compact.x, top: compact.y, right: compact.x + compact.width, bottom: compact.y + compact.height };
  const r = INFO_RECTS[teamOf(position)], { dx, dy } = infoLayout(double, position);
  return { left: r.left + dx, top: r.top + dy, right: r.right + dx, bottom: r.bottom + dy };
}

export function onInfoBox(scene, x, y) {
  return fieldPositions(scene.double).some(position => {
    const info = scene.info?.[position];
    if (!info?.container?.visible) return false;
    const r = infoRect(scene.double, position, info.compactBox);
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}
export const SPRITE_SLOTS = Object.freeze({
  player: { x: 106, bottom: 148, region: { left: 4, top: 58, right: 176, bottom: 130 } },
  enemy: { x: 236, bottom: 84, region: { left: 144, top: 4, right: 316, bottom: 84 } },
});

// Half-open bounds: right/bottom are one pixel beyond the last opaque pixel.
export function rgbaBounds(data, width, height) {
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!data[(y * width + x) * 4 + 3]) continue;
    left = Math.min(left, x); top = Math.min(top, y);
    right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
  }
  return right > left ? { left, top, right, bottom } : null;
}

export function unionBounds(bounds) {
  const visible = bounds.filter(Boolean);
  if (!visible.length) throw new Error('Sprite has no opaque pixels');
  return {
    left: Math.min(...visible.map(b => b.left)), top: Math.min(...visible.map(b => b.top)),
    right: Math.max(...visible.map(b => b.right)), bottom: Math.max(...visible.map(b => b.bottom)),
  };
}

export function pokerogueBox(reference, side, hover = 0) {
  const slot = SPRITE_SLOTS[side];
  if (!slot) throw new Error(`Invalid side: ${side}`);
  if (!reference) return null;
  const [srcW, , x, , w, h] = reference.values;
  // Reference canvases (especially Gen 9's 96px tiles) contain storage padding,
  // not a height above the battlefield. Align the visible box to the slot's feet.
  const left = slot.x - srcW / 2 + x, top = slot.bottom - hover - h;
  return { left, top, right: left + w, bottom: top + h };
}

export function placeSprite(asset, side, mon) {
  const { bounds, width, height } = asset;
  const slot = SPRITE_SLOTS[side];
  if (!slot) throw new Error(`Invalid side: ${side}`);
  const { left, top, right, bottom } = bounds;
  if (!(width > 0 && height > 0 && left >= 0 && top >= 0 && right <= width && bottom <= height && right > left && bottom > top)) {
    throw new Error('Invalid sprite bounds');
  }
  const w = right - left, h = bottom - top;
  const hover = spriteHover(asset, mon), feet = slot.bottom - hover;
  const ground = [slot.x, slot.bottom];
  if (asset.source === 'pokerogue') {
    // Use one opaque-bottom origin for the whole animation, preserving relative
    // motion between frames. Move the effect anchor with the artwork as well.
    return { x: slot.x, y: feet, ground, hover, scale: 1, originX: 0.5, originY: bottom / height, mode: 'pokerogue', anchor: [0, height / 2 - bottom],
      box: { left: slot.x - width / 2 + left, top: feet - h,
        right: slot.x - width / 2 + right, bottom: feet } };
  }
  const targetBox = pokerogueBox(asset.pokerogue, side, hover);
  if (targetBox) {
    const targetArea = asset.pokerogue.values[6], sourceArea = asset.medianOpaquePixels;
    if (!(Number.isFinite(targetArea) && targetArea > 0 && Number.isFinite(sourceArea) && sourceArea > 0)) {
      throw new Error('Invalid sprite median body area');
    }
    const preferred = Math.sqrt(targetArea / sourceArea);

    const scale = Math.max(1, Math.round(preferred * 12)) / 12;
    const x = (targetBox.left + targetBox.right) / 2, y = targetBox.bottom;
    const [, refH, , refY, , refBodyH] = asset.pokerogue.values;

    return { x, y, ground: [x, slot.bottom], hover, scale, preferred, originX: (left + right) / (2 * width), originY: bottom / height,
      mode: 'pokerogue-box', targetBox, referenceKey: asset.pokerogue.key, anchor: [slot.x - x, refH / 2 - refY - refBodyH],
      box: { left: x - w * scale / 2, top: y - h * scale, right: x + w * scale / 2, bottom: y } };
  }

  // Missing references still use the same feet as the normal and raid layouts.
  // Transparent canvas margins cannot tell us whether a Pokémon should hover.
  const preferred = side === 'player' || (w <= 32 && h <= 24) ? 1.5 : 1;
  const capacity = Math.min(2 * Math.min(slot.x - slot.region.left, slot.region.right - slot.x) / w,
    (feet - slot.region.top) / h);

  const scale = Math.floor(Math.min(preferred, capacity) * 6 + 1e-9) / 6;
  if (scale <= 0) throw new Error('Sprite cannot fit at the minimum 1/6 scale');
  const x = slot.x, y = feet;
  return {
    x, y, ground, hover, scale, preferred, originX: (left + right) / (2 * width), originY: bottom / height,
    region: slot.region, mode: 't07', anchor: [0, -h * scale / 2],
    box: { left: x - w * scale / 2, top: y - h * scale, right: x + w * scale / 2, bottom: y },
  };
}
