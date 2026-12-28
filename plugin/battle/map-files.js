// The maps (pictures, places, roads, conditions) are not in the plugin: they are the map author's own work under their
// own terms (THIRD-PARTY-NOTICES.md, section 2). They are downloaded once, as one set, and kept in this device's
// store, where the voice packs are too; after that they open from there.
//
// data/map-files.json lists the set this plugin version was made with: names, sizes and hashes. A file that is not
// exactly the listed one is never used, stored or downloaded. When a newer plugin lists other maps, only the files that
// changed are fetched, and the older set stays in use until the new one is complete. A set that cannot be stored is
// used on this page only.
import FILES from '../../data/map-files.json' with { type: 'json' };
import { MAP_FORMAT, loadMaps } from '../../story/map-data.mjs';
import { base64, sha256 } from './sha256.js';

export const MAP_SET_KEY = 'pkb:maps';                        // the list of the set stored last
export const MAP_FILE_PREFIX = 'pkb:map:';                    // + a file's hash

// One failed request does not stop the download: it is made again after each of these waits (ms), and only then is the
// player told. Requests that get no answer take 20 seconds each, so a file that has cost PATIENCE_MS is given up too.
const AGAIN_MS = [1000, 2000, 4000], PATIENCE_MS = 30000;

const hex = digest => [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
const filesOf = set => [set.data, ...Object.values(set.pictures)];
const isBytes = value => ArrayBuffer.isView(value) || Object.prototype.toString.call(value) === '[object ArrayBuffer]';

const trouble = (what, error) => console.warn(`[poke-battle] 지도: ${what}`, error);

export function createMapFiles({ files = FILES, open = async () => null, fetchBytes, use = loadMaps, now = Date.now, pause = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  const all = filesOf(files), total = all.reduce((sum, file) => sum + file.bytes, 0);
  const have = new Map();                                     // hash -> bytes: this set's files, until it is in use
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
  function take(set, bytes) {
    const made = new Map();                                   // a picture becomes an address when it is first shown
    use(JSON.parse(new TextDecoder().decode(bytes.get(set.data.sha256))), name => {
      const file = set.pictures[name];
      if (file && !made.has(name)) made.set(name, `data:image/png;base64,${base64(new Uint8Array(bytes.get(file.sha256)))}`);
      return made.get(name) ?? null;
    });
  }
  // the set an earlier version of the plugin stored, while this version's is on its way
  async function useOlder(s) {
    const older = await s?.getItem(MAP_SET_KEY);
    if (older?.format !== MAP_FORMAT) return;
    const bytes = new Map();
    for (const file of filesOf(older)) {
      const found = have.get(file.sha256) ?? await stored(s, file);
      if (!found) return;
      bytes.set(file.sha256, found);
    }
    take(older, bytes);
  }
  // Remembers this set as the stored one, then drops the files only an older one had.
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

  async function run() {
    const s = await store();
    for (const file of all) if (!have.has(file.sha256)) {
      const bytes = await stored(s, file).catch(error => { trouble('저장된 것을 읽지 못함', error); return null; });
      if (bytes) have.set(file.sha256, bytes);
    }
    const missing = all.filter(file => !have.has(file.sha256));
    let kept = !!s;
    if (missing.length) {
      if (state.step === 'open') await useOlder(s).catch(error => trouble('전에 받은 지도를 열지 못함', error));
      if (!files.base) throw new Error('no address to download the maps from (data/map-files.json)');
      tell('wait');
      for (const file of missing) {
        const bytes = await download(file);
        have.set(file.sha256, bytes);
        tell('wait');
        if (kept) await s.setItem(MAP_FILE_PREFIX + file.sha256, bytes).catch(error => { kept = false; trouble('저장하지 못함 — 이 페이지에서만', error); });
      }
    }
    take(files, have);
    tell('done');
    if (kept && (missing.length || (await s.getItem(MAP_SET_KEY))?.data?.sha256 !== files.data.sha256)) await settle(s).catch(error => trouble('저장된 목록을 고치지 못함', error));
  }
  const start = () => (running ??= run().catch(error => {
    console.warn('[poke-battle] 지도를 받지 못함', error);
    if (state.step !== 'done') tell('fail');
  }).finally(() => { running = null; }));

  return {
    start,                                                    // also tries again what failed: files already here are not fetched twice
    get state() { return state; },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
