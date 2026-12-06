import { panelSpriteUrl } from '../../story/panel-html.mjs';
import { POKEAPI_ROOT } from '../../view/sprites/sources.js';
import { imageKind } from '../../view/sprites/showdown.js';
import { timeLimit, LoadError } from '../../view/retry.js';
import { pictureWays, PICTURE_ROUTES, DEFAULT_PICTURE_ROUTE } from '../battle/picture-route.js';

export { PICTURE_ROUTES, DEFAULT_PICTURE_ROUTE };

export function panelPlan(route, url) {
  const ways = pictureWays(route, url, { read: false, page: true });
  const viaHost = ways.includes('host');
  const steps = ways.length === 1 && !viaHost ? [] : ways.map(way => (way === 'direct' ? 'probe' : 'host'));
  return { meanwhile: ways[0] === 'direct' ? 'direct' : null, steps: viaHost ? [...steps, 'pokerogue'] : steps, viaHost };
}

const KEEP = 400;

const STEP_TIMEOUT_MS = 10000;

export const isBadgePicture = url => url.startsWith(`${POKEAPI_ROOT}badges/`);

export function dataUrl(bytes) {
  const type = imageKind(bytes);
  if (!type) throw new LoadError('그림이 아님');
  const view = new Uint8Array(bytes);
  let text = '';
  for (let i = 0; i < view.length; i += 0x8000) text += String.fromCharCode(...view.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(text)}`;
}

export function createPanelPictures({ route, probe, fetchBytes, still, clean = null, boxZoom = null }) {
  const STEPS = {
    probe: (slot, url) => probe(url).then(() => url),
    host: (slot, url) => fetchBytes(url).then(dataUrl),
    pokerogue: slot => still(slot),
  };
  const kept = new Map();
  const pending = new Set();
  const listeners = new Set();
  const cleaned = new Map(); // badge address -> cleaned data: URL (any route - it is the same file)
  const cleaning = new Set(), unclean = new Set();
  const zooms = new Map(), zooming = new Set();
  const changed = () => { for (const listener of listeners) listener(); };

  function startClean(id, url, drawn) {
    const key = `${id} ${url}`;
    if (!clean || drawn === null || !isBadgePicture(url) || cleaned.has(url) || cleaning.has(url) || unclean.has(key)) return;
    cleaning.add(url);
    timeLimit(Promise.resolve().then(() => clean(drawn, panelPlan(id, url).viaHost)), STEP_TIMEOUT_MS, `clean ${STEP_TIMEOUT_MS / 1000}s: ${url}`).then(
      done => { cleaned.set(url, done); changed(); },
      () => unclean.add(key), // the original picture stays - no warning (the picture itself is there)
    ).finally(() => cleaning.delete(url));
  }

  async function answer(steps, slot, url) {
    const failures = [];
    for (const step of steps) {
      try { return await timeLimit(STEPS[step](slot, url), STEP_TIMEOUT_MS, `${step} ${STEP_TIMEOUT_MS / 1000}s: ${url}`); }
      catch (error) { failures.push(`${step}: ${error?.message ?? error}`); }
    }
    console.warn('[poke-battle] 패널 그림', url, failures);
    return null;
  }

  function src(slot) {
    const id = route(), url = slot.url ?? panelSpriteUrl(slot.spriteId, slot.shiny), key = `${id} ${url}`;
    const { meanwhile, steps } = panelPlan(id, url);
    const before = meanwhile === 'direct' ? url : null;
    if (cleaned.has(url)) return cleaned.get(url);
    if (kept.has(key)) {
      const hit = kept.get(key);
      kept.delete(key); kept.set(key, hit);
      startClean(id, url, hit);
      return hit;
    }
    if (!steps.length) startClean(id, url, before); // nothing to find (direct): the direct address is the answer
    if (steps.length && !pending.has(key)) {
      pending.add(key);
      answer(slot.url ? steps.filter(step => step !== 'pokerogue') : steps, slot, url).then(found => {
        pending.delete(key);
        if (found === null) return;
        kept.set(key, found);
        if (kept.size > KEEP) kept.delete(kept.keys().next().value);
        startClean(id, url, found);
        if (found !== before) changed();
      });
    }
    return before;
  }

  // Only box cells request this work. Cache by the image actually displayed,
  // including shiny artwork and route fallbacks, rather than by species.
  // undefined = the cell's default (the old 1.5x zoom): while measuring, and for unreadable pictures.
  function boxScale(slot, drawn = src(slot)) {
    if (!boxZoom || drawn === null) return undefined;
    const key = `${route()} ${drawn}`;
    if (zooms.has(key)) {
      const scale = zooms.get(key);
      zooms.delete(key); zooms.set(key, scale);
      return scale ?? undefined;
    }
    if (!zooming.has(key)) {
      zooming.add(key);
      timeLimit(Promise.resolve().then(() => boxZoom(drawn)), STEP_TIMEOUT_MS, 'box sprite fit').catch(() => null).then(value => {
        const scale = Number.isFinite(value) && value > 0 && value < 1.5 ? value : null;
        zooms.set(key, scale);
        if (zooms.size > KEEP) zooms.delete(zooms.keys().next().value);
        if (scale !== null) changed(); // only sprites too large for the old zoom redraw
      }).finally(() => zooming.delete(key));
    }
    return undefined;
  }

  return {
    route,
    src,
    boxScale,
    onChange(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
