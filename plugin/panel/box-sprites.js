import { rgbaBounds } from '../../view/sprites/placement.js';
import { pictureWays } from '../battle/picture-route.js';

// Match the old thumbnail zoom/origin, but leave room inside the rounded cell.
const ZOOM = 1.5, X = 0.5, Y = 0.62, INSET = 0.04;

export function boxSpriteScale(width, height, bounds) {
  if (!bounds || !(width > 0 && height > 0)) return null; // nothing to fit: keep the old zoom
  // object-fit:contain centers the source canvas in the square box cell.
  const size = Math.max(width, height), dx = (size - width) / 2, dy = (size - height) / 2;
  const left = (dx + bounds.left) / size, right = (dx + bounds.right) / size;
  const top = (dy + bounds.top) / size, bottom = (dy + bounds.bottom) / size;
  let scale = ZOOM;
  if (left < X) scale = Math.min(scale, (X - INSET) / (X - left));
  if (right > X) scale = Math.min(scale, (1 - INSET - X) / (right - X));
  if (top < Y) scale = Math.min(scale, (Y - INSET) / (Y - top));
  if (bottom > Y) scale = Math.min(scale, (1 - INSET - Y) / (bottom - Y));
  return Math.floor(scale * 10000) / 10000; // round down so the fit never overflows
}

function measure(address) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => reject(new Error('Cannot measure box sprite'));
    image.onload = () => {
      try {
        const width = image.naturalWidth, height = image.naturalHeight;
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, width, height).data;
        resolve(boxSpriteScale(width, height, rgbaBounds(pixels, width, height)));
      } catch (error) { reject(error); }
    };
    image.src = address;
  });
}

export async function measureBoxSprite(address, fetchBytes, route) {
  // Follow the existing read route: Showdown pixels are read through Risu's
  // host API, since displaying a direct image does not grant canvas access.
  for (const way of pictureWays(route, address, { read: true, page: true })) {
    try {
      if (way === 'direct') return await measure(address);
      const blob = URL.createObjectURL(new Blob([await fetchBytes(address)]));
      try { return await measure(blob); } finally { URL.revokeObjectURL(blob); }
    } catch { /* Try the next allowed route; unreadable pictures keep the old zoom. */ }
  }
  return null;
}
