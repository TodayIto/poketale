import FILES from '../../data/map-files.json' with { type: 'json' };
import { MAP_FORMAT, loadMaps } from '../../story/map-data.mjs';
import { sha256 } from './sha256.js';

const MAP_SET_KEY = 'pkb:maps';                        // the list of the set stored last
export const MAP_FILE_PREFIX = 'pkb:map:';                    // + a file's hash

const AGAIN_MS = [1000, 2000, 4000], PATIENCE_MS = 30000;

const hex = digest => [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
const filesOf = set => [set.data, ...Object.values(set.pictures)];
const isBytes = value => ArrayBuffer.isView(value) || Object.prototype.toString.call(value) === '[object ArrayBuffer]';

const trouble = (what, error) => console.warn(`[poke-battle] 지도: ${what}`, error);

export function createMapFiles({ files = FILES, open = async () => null, fetchBytes, use = loadMaps, now = Date.now, pause = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  const all = filesOf(files), total = all.reduce((sum, file) => sum + file.bytes, 0);
  const held = new Map();
  const have = new Set();                                     // the hashes of this set's files that are held or stored
  const listeners = new Set();
  // step: 'open' (looking in the store), 'wait' (downloading), 'fail', 'done'
  let state = { step: 'open', got: 0, all: total }, running = null, device;

  const got = () => all.reduce((sum, file) => sum + (have.has(file.sha256) ? file.bytes : 0), 0);
  function tell(step) {
    state = { step, got: got(), all: total };
    for (const listener of listeners) listener(state);
  }
  const store = () => (device ??= Promise.resolve().then(open).then(s => (s && ['getItem', 'setItem', 'removeItem', 'keys'].every(f => typeof s[f] === 'function') ? s : null))
    .catch(error => { console.warn('[poke-battle] 이 기기 저장 공간을 열지 못함 — 지도는 이 페이지에서만', error); return null; }));

  async function stored(s, file) {
    const value = await s?.getItem(MAP_FILE_PREFIX + file.sha256);
    return isBytes(value) && hex(await sha256(value)) === file.sha256 ? value : null;
  }

  async function pictureAddress(s, file) {
    let bytes = held.get(file.sha256) ?? await stored(s, file).catch(error => { trouble('저장된 그림을 읽지 못함', error); return null; });
    if (!bytes) {
      if (!files.base) throw new Error('no address to download the maps from (data/map-files.json)');
      bytes = await download(file);
      await s?.setItem(MAP_FILE_PREFIX + file.sha256, bytes).catch(error => trouble('그림을 저장하지 못함', error));
    }
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  }
  function take(s, set, data) {
    const made = new Map();                                   // name -> its address, once made
    const address = (name, file) => {
      if (!made.has(name)) {
        const making = pictureAddress(s, file);
        making.catch(() => made.delete(name));                // asked for again next time
        made.set(name, making);
      }
      return made.get(name);
    };
    use(JSON.parse(new TextDecoder().decode(data)), name => {
      const file = Object.hasOwn(set.pictures, name) ? set.pictures[name] : null;
      return file && (() => address(name, file));
    });
  }

  async function useOlder(s, keys) {
    const older = await s?.getItem(MAP_SET_KEY);
    if (older?.format !== MAP_FORMAT || !Object.values(older.pictures).every(file => keys.has(MAP_FILE_PREFIX + file.sha256))) return;
    const data = held.get(older.data.sha256) ?? await stored(s, older.data);
    if (data) take(s, older, data);
  }

  async function settle(s) {
    await s.setItem(MAP_SET_KEY, files);
    const mine = new Set(all.map(file => MAP_FILE_PREFIX + file.sha256));
    for (const key of await s.keys()) if (typeof key === 'string' && key.startsWith(MAP_FILE_PREFIX) && !mine.has(key)) await s.removeItem(key);
  }

  async function download(file) {
    const began = now();
    for (let tries = 0; ; tries++) {
      try { return await fetchBytes(files.base + file.file, { sha256: file.sha256 }); }
      catch (error) {
        if (tries >= AGAIN_MS.length || now() - began >= PATIENCE_MS) throw error;
        trouble('받기가 실패해 다시 받음', error);
        await pause(AGAIN_MS[tries]);
      }
    }
  }

  async function run(fetchMissing) {
    const s = await store();
    const keys = new Set(await s?.keys().catch(error => { trouble('저장된 목록을 읽지 못함', error); return []; }));
    for (const file of all) if (!have.has(file.sha256)) {
      if (file !== files.data) { if (keys.has(MAP_FILE_PREFIX + file.sha256)) have.add(file.sha256); continue; }
      const bytes = await stored(s, file).catch(error => { trouble('저장된 것을 읽지 못함', error); return null; });
      if (bytes) { held.set(file.sha256, bytes); have.add(file.sha256); }
    }
    const missing = all.filter(file => !have.has(file.sha256));
    let kept = !!s;
    if (missing.length) {
      if (state.step === 'open') await useOlder(s, keys).catch(error => trouble('전에 받은 지도를 열지 못함', error));
      if (!fetchMissing) return;
      if (!files.base) throw new Error('no address to download the maps from (data/map-files.json)');
      tell('wait');
      for (const file of missing) {
        const bytes = await download(file);
        held.set(file.sha256, bytes);
        have.add(file.sha256);
        tell('wait');
        if (kept) await s.setItem(MAP_FILE_PREFIX + file.sha256, bytes).catch(error => { kept = false; trouble('저장하지 못함 — 이 페이지에서만', error); });
        if (kept && file !== files.data) held.delete(file.sha256);
      }
    }
    take(s, files, held.get(files.data.sha256));
    held.delete(files.data.sha256);
    tell('done');
    if (kept && (missing.length || (await s.getItem(MAP_SET_KEY))?.data?.sha256 !== files.data.sha256)) await settle(s).catch(error => trouble('저장된 목록을 고치지 못함', error));
  }
  const runOnce = fetchMissing => (running ??= run(fetchMissing).catch(error => {
    console.warn('[poke-battle] 지도를 받지 못함', error);
    if (state.step !== 'done') tell('fail');
  }).finally(() => { running = null; }));

  return {
    restore: () => runOnce(false),
    async start() {
      if (running) await running;
      if (state.step !== 'done') return runOnce(true);
    },
    get state() { return state; },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
