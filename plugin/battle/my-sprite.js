import { readZip, entryBytes } from '../../view/voice-pack.js';
import { failed } from '../../story/failure.mjs';

const BOX_KEY = 'pkb_my_sprite_box', PACK_KEY = 'pkb_my_sprite_pack';
export const packKey = id => `${PACK_KEY}:${id}`;
/** The list of packs: ten a page, up to ten pages */
export const SPRITE_PAGE = 10, SPRITE_MAX = 100;
const FORMAT = 'poketale-persona', VERSION = 1;
/** The limits of a pack (make_pack.py keeps the same) */
export const SPRITE_LIMITS = Object.freeze({ cell: Object.freeze([16, 160]), frames: 64, ms: Object.freeze([10, 10000]), bytes: 2 * 1024 * 1024, side: 4096 });

const inRange = (value, [low, high]) => Number.isInteger(value) && value >= low && value <= high;
const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
/** A PNG's size from its header | null */
export function pngSize(bytes) {
  if (bytes.length < 24 || !PNG.every((v, i) => bytes[i] === v)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function pngWhole(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = PNG.length, data = false;
  while (at + 12 <= bytes.length) {
    const size = view.getUint32(at), name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    at += size + 12;
    if (at > bytes.length) return false;
    if (name === 'IDAT') data = true;
    if (name === 'IEND') return data;
  }
  return false;
}

function sheetOf(part, bytes, back) {
  const size = pngSize(bytes), [w, h] = Array.isArray(part.cell) ? part.cell : [];
  if (!size || !pngWhole(bytes) || bytes.length > SPRITE_LIMITS.bytes || Math.max(size.width, size.height) > SPRITE_LIMITS.side) throw failed('spriteShape');
  if (!inRange(w, SPRITE_LIMITS.cell) || !inRange(h, SPRITE_LIMITS.cell) || size.width % w || size.height % h) throw failed('spriteShape');
  const cells = (size.width / w) * (size.height / h), { frames } = part;
  if (!Array.isArray(frames) || !frames.length || frames.length > SPRITE_LIMITS.frames
    || !frames.every(f => Array.isArray(f) && inRange(f[0], [0, cells - 1]) && inRange(f[1], SPRITE_LIMITS.ms))) throw failed('spriteShape');
  const release = back ? part.release ?? frames.length : null;
  if (back && !inRange(release, [1, frames.length])) throw failed('spriteShape');
  const hand = back ? part.hand ?? null : null;
  if (hand && !(Array.isArray(hand) && inRange(hand[0], [0, w - 1]) && inRange(hand[1], [0, h - 1]))) throw failed('spriteShape');
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { src: `data:image/png;base64,${btoa(text)}`, cell: [w, h], frames: frames.map(([cell, ms]) => [cell, ms]), ...(back ? { release, ...(hand ? { hand: [hand[0], hand[1]] } : {}) } : {}) };
}

const short = text => (typeof text === 'string' ? text.trim().slice(0, 60) : '');

export async function readSpriteZip(blob) {
  let entries, info, home;
  try {
    entries = await readZip(blob);
    const at = [...entries.keys()].filter(name => /(^|\/)persona\.json$/.test(name) && !/(^|\/)__MACOSX\//.test(name)).sort((a, b) => a.length - b.length)[0];
    home = at.slice(0, at.length - 'persona.json'.length);
    info = JSON.parse(new TextDecoder().decode(await entryBytes(blob, entries.get(at))).replace(/^\uFEFF/, ''));
  } catch { throw failed('spriteFile'); }
  if (info?.format !== FORMAT || info.version !== VERSION || !(info.front || info.back)) throw failed('spriteFile');
  const read = async (part, back) => {
    if (!part) return null;
    const entry = typeof part.file === 'string' ? entries.get(home + part.file) : null;
    if (!entry || entry.size > SPRITE_LIMITS.bytes) throw failed('spriteShape');
    return sheetOf(part, await entryBytes(blob, entry), back);
  };
  return { v: 1, name: short(info.name), author: short(info.author), front: await read(info.front, false), back: await read(info.back, true) };
}

const SIDES = ['front', 'back'];
async function readBox(storage) {
  const text = await storage?.getItem?.(BOX_KEY);
  let kept = null;
  try { kept = JSON.parse(text ?? 'null'); } catch { /* broken: none */ }
  const packs = (Array.isArray(kept?.packs) ? kept.packs : []).filter(p => typeof p?.id === 'string').map(({ id, name, thumb }) => ({ id, name: short(name), thumb: String(thumb ?? '') }));
  const known = id => (packs.some(p => p.id === id) ? id : null);
  return { packs, use: new Map((Array.isArray(kept?.use) ? kept.use : []).filter(u => Array.isArray(u) && u[1] && typeof u[1] === 'object')
    .map(([name, { front, back, off }]) => [name, { front: known(front), back: known(back), off: SIDES.filter(side => Array.isArray(off) && off.includes(side)) }])) };
}
const writeBox = (storage, { packs, use }) => storage.setItem(BOX_KEY, JSON.stringify({ v: 1, packs, use: [...use].filter(([, u]) => u.front || u.back) }));
async function readPack(storage, id) {
  const value = id ? await storage?.getItem?.(packKey(id)) : null;
  try {
    const pack = typeof value === 'string' ? JSON.parse(value) : null;
    return pack?.v === 1 && (pack.front || pack.back) ? pack : null;
  } catch { return null; }
}

async function sidesOf(storage, box, persona) {
  const use = box.use.get(persona), read = new Map();
  for (const id of new Set([use?.front, use?.back])) if (id) read.set(id, await readPack(storage, id));
  return Object.fromEntries(SIDES.map(side => {
    const id = use?.[side], sheet = read.get(id)?.[side];
    return [side, sheet ? { id, on: !use.off.includes(side), sheet } : null];
  }));
}

export async function loadSprite(storage, persona) {
  const sides = await sidesOf(storage, await readBox(storage), persona), [front, back] = SIDES.map(side => (sides[side]?.on ? sides[side].sheet : null));
  return front || back ? { front, back } : null;
}

export function spritesOf(storage, persona) {
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const shown = async box => {
    const sides = await sidesOf(storage, box, persona), worn = [...new Set(SIDES.filter(side => sides[side]?.on).map(side => sides[side].id))];
    return { packs: box.packs, ...sides, worn, used: worn.length === 1 ? worn[0] : null,
      others: new Map([...box.use].filter(([name]) => name !== persona).flatMap(([name, u]) => [[u.front, name], [u.back, name]]).filter(([id]) => id)) };
  };
  const change = async edit => { const box = await readBox(storage); await edit(box); await writeBox(storage, box); return box; };
  /** Writes a pack under a new id, then the list (put: where it goes) */
  const keep = async (pack, thumb, put) => {
    const id = newId();
    await storage.setItem(packKey(id), JSON.stringify(pack));
    try { return await change(box => put(box, { id, name: pack.name, thumb })); }
    catch (error) { await tidy(id); throw error; }
  };

  const tidy = async id => { try { await storage.removeItem(packKey(id)); } catch (error) { console.warn('[poke-battle] 안 쓰는 스프라이트를 치우지 못함', error); } };
  const listed = (packs, id) => { const at = packs.findIndex(p => p.id === id); if (at < 0) throw failed('spriteGone'); return at; }; // removed in another window

  const swap = (use, id, to = null, pack = null) => { for (const [name, u] of use) use.set(name, { ...u, ...Object.fromEntries(SIDES.filter(side => u[side] === id).map(side => [side, pack?.[side] ? to : null])) }); };
  const own = use => use.get(persona) ?? { front: null, back: null, off: [] };
  /** Every side a pack has, from that pack */
  const wear = (use, id, pack) => use.set(persona, { front: pack?.front ? id : null, back: pack?.back ? id : null, off: [] });
  return {
    read: async () => shown(await readBox(storage)),
    use: async id => { const pack = await readPack(storage, id); return shown(await change(({ packs, use }) => { if (id) { listed(packs, id); wear(use, id, pack); } else use.delete(persona); })); },
    /** One side from its pack (on), or something else there */
    show: async (side, on) => shown(await change(({ use }) => { const u = own(use); use.set(persona, { ...u, off: on ? u.off.filter(s => s !== side) : [...new Set([...u.off, side])] }); })),

    takeOff: async side => shown(await change(({ use }) => { const u = own(use); use.set(persona, { ...u, [side]: null, off: u.off.filter(s => s !== side) }); })),

    add: async (pack, thumb, only = null) => {
      if (only && !pack[only]) throw failed(only === 'back' ? 'spriteNoThrow' : 'spriteNoFront');
      return shown(await keep(pack, thumb, ({ packs, use }, { id, ...entry }) => {
        if (packs.length >= SPRITE_MAX) throw failed('spriteFull');
        packs.push({ id, ...entry });
        if (!only) { wear(use, id, pack); return; }
        const u = own(use), other = only === 'back' ? 'front' : 'back', free = !u[other] || u.off.includes(other);
        use.set(persona, { ...u, [only]: id, ...(free && pack[other] ? { [other]: id } : {}), off: free ? [other] : [] });
      }));
    },

    replace: async (id, pack, thumb) => {
      const box = await keep(pack, thumb, ({ packs, use }, entry) => {
        packs[listed(packs, id)] = entry;
        swap(use, id, entry.id, pack);
        wear(use, entry.id, pack);
      });
      await tidy(id);
      return shown(box);
    },
    remove: async id => {
      const box = await change(({ packs, use }) => {
        const at = packs.findIndex(p => p.id === id);
        if (at >= 0) packs.splice(at, 1);
        swap(use, id);
      });
      await tidy(id);
      return shown(box);
    },
  };
}

const loadImage = src => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img); img.onerror = () => reject(new Error('sprite sheet not read'));
  img.src = src;
});

export async function drawable(pack) {
  try { for (const sheet of [pack.front, pack.back]) if (sheet) await (await loadImage(sheet.src)).decode(); } catch { throw failed('spriteShape'); }
  return pack;
}

export async function playingCanvas(sheet, { still = false, once = false } = {}) {
  const img = await loadImage(sheet.src), [w, h] = sheet.cell, cols = Math.floor(img.naturalWidth / w);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const draw = i => { const cell = sheet.frames[i][0]; g.clearRect(0, 0, w, h); g.drawImage(img, (cell % cols) * w, Math.floor(cell / cols) * h, w, h, 0, 0, w, h); };
  draw(0);
  if (!still && sheet.frames.length > 1) {
    let seen = false, waits = 0;
    const go = i => setTimeout(() => {
      // until it is put on the page, and once it has left it: nothing more to draw
      if (!canvas.isConnected) { if (!seen && ++waits < 200) go(0); return; }
      const next = seen ? i + 1 : 0;
      seen = true;
      if (next >= sheet.frames.length && once) return;
      draw(next % sheet.frames.length);
      go(next % sheet.frames.length);
    }, seen ? sheet.frames[i][1] : 50);
    go(0);
  }
  return canvas;
}

const THUMB = 80;

export async function thumbOf(pack) {
  const full = await playingCanvas(pack.front ?? pack.back, { still: true }), scale = Math.min(1, THUMB / Math.max(full.width, full.height));
  const small = Object.assign(document.createElement('canvas'), { width: Math.round(full.width * scale), height: Math.round(full.height * scale) }), g = small.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL('image/png');
}
