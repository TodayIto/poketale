import { MAP_INDEX, WORLD_MAPS, WORLD_ORDER, CROSSINGS, eraOf, mapKey, mapsLoaded, onMaps, placesOfWorld, shownOn, worldGraph, worldOfMap, worldVariant } from './map-data.mjs';
import { storyRegion } from './map-conditions.mjs';
import { rideOffers } from './map-rides.mjs';
import { FIELD_MOVES, fieldMoves, seenConditions, travelJudge } from './map-access.mjs';
import { ENTRY_PROGRESS, LEFT_FREELY, STARTS } from './map-exceptions.mjs';
import { makeLocator, fold } from './map-locate.mjs';
import { roadNeighbours } from './map-keys.mjs';
import { ro, eul, followTrip, tripIn } from './map-trip.mjs';
import { sceneAt } from './scene.mjs';
import { isReply } from './reply.mjs';
import { mapHistory, mapSession, recordMap } from './map-history.mjs';
import { otherBotChat, statusIn } from './compat.mjs';
import { hasCampingGear } from './custom-items.mjs';
import { seviiMapAvailable, seviiBoatOffers } from './map-sevii.mjs';
import { SINNOH_FERRY_NAMES, sinnohCondition, sinnohFlags } from './map-sinnoh.mjs';

export let MAPS = {};
export let PLACES = {};
export let MAP_REGIONS = Object.freeze([]);
let REGION_NAMES = {};

const PARTS = {
  sevii: { under: ['kanto'], called: [] },
  kitakami: { under: ['paldea'], called: ['북신', 'Kitakami', 'Land of Kitakami', 'キタカミ'] },
  blueberry: { under: ['paldea', 'unova'], called: ['블루베리', 'Blueberry', 'ブルーベリー', '테라리움', 'Terarium', 'テラリウム'] },
};
let partNames = {};

const ANY_MAP = ['kanto', 'johto', 'sevii', 'hoenn'], NEAR_KANTO = [...ANY_MAP, 'sinnoh', 'galar'];

const TOGETHER = [['kanto-johto', 'galar'], ['paldea', 'kitakami', 'blueberry']];
const graphs = new Map();                                     // era -> its travel graph (graphOf)
onMaps(() => {
  MAPS = WORLD_MAPS;
  PLACES = Object.assign({}, ...WORLD_ORDER.map(placesOfWorld));
  MAP_REGIONS = Object.freeze(Object.keys(MAPS));
  REGION_NAMES = MAP_INDEX.regions;
  partNames = Object.fromEntries(Object.keys(PARTS).map(region => [region,
    new Set(Object.values(PLACES).filter(p => p.home === region).flatMap(p => [...Object.values(p.names), ...(p.aliases ?? [])]).map(fold))]));
  graphs.clear();
});

const SHOW = { 'sevii-first-trip': seviiMapAvailable };
export function mapShown(region, now, state) {
  const rule = MAP_INDEX.worlds[worldOfMap(region)]?.show;
  return !rule || SHOW[rule]?.(now, state) === true;
}
const WAY_MOVE = { fly: 'fly', teleport: 'teleport', dig: 'dig' };
const isMove = id => Object.hasOwn(FIELD_MOVES, id);
const ROTOM_BIKE = 'rotom_bike_water';                       // a river crossed on the Rotom Bike: the kind of road, and its condition
const MOUNTS = [ROTOM_BIKE, 'rhyhorn_ride', 'mamoswine_ride', 'sharpedo_jet'];   // the kinds of road nobody walks (TEXT.mount)
const C_GEAR = 'c_gear';                                     // the way to the Entralink and back out of it

const TEXT = {
  ko: {
    kind: { town: '마을', route: '도로', dungeon: '던전', landmark: '명소' },
    here: '지금 있는 곳', seen: '가 본 곳', fresh: '아직 안 가 본 곳', move: '이동하기', close: '닫기', back: '뒤로',
    moveTo: x => `${ro(x)} 이동`, way: { walk: '걸어서', fly: '공중날기', teleport: '순간이동', dig: '구멍파기', [C_GEAR]: 'C기어' },
    mount: { [ROTOM_BIKE]: ['로토무자전거', '물 위는 로토무자전거로'], rhyhorn_ride: ['뿔카노', '바위 길은 뿔카노를 타고'], mamoswine_ride: ['맘모꾸리', '눈길은 맘모꾸리를 타고'], sharpedo_jet: ['샤크니아 제트', '물 위는 샤크니아 제트로'] },
    passed: { route: '도로', town: '마을', dungeon: '던전', landmark: '명소' }, stretches: (name, n) => `${name} ${n}구간`,
    info: { fly: (who, town, center) => `${who} · ${center ? `${town ? '그 마을 ' : ''}포켓몬센터` : '그곳'} 앞으로`, teleport: who => `${who} · 마지막에 들른 마을로`, dig: who => `${who} · 이 던전의 입구로`, [C_GEAR]: back => (back ? '들어온 자리로' : '나올 때는 지금 있는 곳으로') },
    line: {
      walk: (from, via, to, surfer, mounts = []) => `${from}에서 ${via.length ? `${via.join('·')} 경유, ` : ''}${ro(to)} 걸어서 이동${aside(surfer && `${surfer}의 파도타기`, ...mounts)}`,
      fly: (from, who, to) => `${from}에서 ${who}의 공중날기로 ${ro(to)} 이동`, teleport: (from, who, to) => `${from}에서 ${who}의 순간이동으로 ${to} 포켓몬센터로 귀환`,
      dig: (who, cur, to) => `${who}의 구멍파기로 ${cur}에서 빠져나와 ${ro(to)} 이동`,
      [C_GEAR]: (from, to, back) => (back ? `${from}에서 나와 ${ro(to)} 돌아감` : `${from}에서 C기어로 ${to}에 들어감`),
    },
    why: { here: '지금 있는 곳입니다', none: '지금은 갈 방법이 없습니다', need: m => `${m} 포켓몬이 필요합니다`, unknown: '현재 위치를 아직 모릅니다' },
    moveName: { surf: '파도타기', dive: '다이빙', strength: '괴력', rock_smash: '바위깨기', waterfall: '폭포오르기', whirlpool: '바다회오리', cut: '풀베기', rock_climb: '록클라임' },
    train: { label: '열차로', line: (from, to) => `${from}에서 열차를 타고 ${ro(to)} 이동` },
    progressNeed: { 'kanto-route12': '잠만보가 12번도로를 막고 있습니다', 'kanto-route16': '잠만보가 16번도로를 막고 있습니다', 'kalos-route7': '잠만보가 7번도로 다리를 막고 있습니다', 'johto-route36': '꼬지모가 36번도로를 막고 있습니다',
      rocket_warehouse_passwords: '로켓단창고 암호 두 개가 필요합니다',
      camping_gear: '캠프세트가 필요합니다', fire_badge: '불꽃배지가 필요합니다', spikemuth_cleared: '악배지가 필요합니다',
      dragon_badge: '드래곤배지가 필요합니다', dark_badge: '악배지가 필요합니다', bike: '자전거가 필요합니다',
      silver_badges: '관동·성도 체육관 배지 16개가 모두 필요합니다',
      motostoke_station_open: '엔진시티에 먼저 가 봐야 합니다', wyndon_visited: '슛시티에 먼저 가 봐야 합니다', armor_station_visited: '갑옷섬역에 먼저 가 봐야 합니다',
      hoenn_rusturf_tunnel_open: '금잔터널이 아직 뚫리지 않았습니다', 'kanto-seafoam-current-stopped': '쌍둥이섬의 물살을 먼저 멈춰야 합니다',
      'kanto-victory-road-cleared': '챔피언로드를 먼저 통과해야 합니다' },
    legend: ['현재 위치', '가 본 곳', '안 가 본 곳'], erupted: '(분화 후)', nowhere: '상태창에서 위치를 아직 읽지 못했습니다',
    zoomIn: '확대', zoomOut: '축소', home: '내 위치',
  },
  en: {
    kind: { town: 'Town', route: 'Route', dungeon: 'Dungeon', landmark: 'Landmark' },
    here: 'You are here', seen: 'Visited', fresh: 'Not visited yet', move: 'Travel', close: 'Close', back: 'Back',
    moveTo: x => `Travel to ${x}`, way: { walk: 'On foot', fly: 'Fly', teleport: 'Teleport', dig: 'Dig', [C_GEAR]: 'C-Gear' },
    mount: { [ROTOM_BIKE]: ['Rotom Bike', 'crossing the water on the Rotom Bike'], rhyhorn_ride: ['Rhyhorn', 'riding a Rhyhorn over the rocks'], mamoswine_ride: ['Mamoswine', 'riding a Mamoswine through the snow'], sharpedo_jet: ['Sharpedo Jet', 'crossing the water on the Sharpedo Jet'] },
    passed: { route: 'Routes', town: 'Towns', dungeon: 'Dungeons', landmark: 'Landmarks' }, stretches: (name, n) => `${name} ×${n}`,
    info: { fly: (who, town, center) => `${who} · lands ${!center ? 'right there' : town ? `at that town's Pokémon Center` : 'at the Pokémon Center there'}`, teleport: who => `${who} · back to the last town you visited`, dig: who => `${who} · out to this dungeon's entrance`, [C_GEAR]: back => (back ? 'back to where you came in' : 'you come back out right here') },
    line: {
      walk: (from, via, to, surfer, mounts = []) => `Walk from ${from}${via.length ? ` via ${via.join(', ')}` : ''} to ${to}${aside(surfer && `surfing on ${surfer}`, ...mounts)}`,
      fly: (from, who, to) => `Fly from ${from} to ${to} on ${who}`, teleport: (from, who, to) => `Teleport from ${from} back to the ${to} Pokémon Center with ${who}`,
      dig: (who, cur, to) => `Dig out of ${cur} to ${to} with ${who}`,
      [C_GEAR]: (from, to, back) => (back ? `Leave ${from} and return to ${to}` : `Enter the ${to} from ${from} with the C-Gear`),
    },
    why: { here: 'You are already here', none: 'No way to get there right now', need: m => `You need a Pokémon that knows ${m}`, unknown: 'Your position is not known yet' },
    moveName: { surf: 'Surf', dive: 'Dive', strength: 'Strength', rock_smash: 'Rock Smash', waterfall: 'Waterfall', whirlpool: 'Whirlpool', cut: 'Cut', rock_climb: 'Rock Climb' },
    train: { label: 'By train', line: (from, to) => `Take the train from ${from} to ${to}` },
    progressNeed: { 'kanto-route12': 'Snorlax is blocking the bridge on Route 12', 'kanto-route16': 'Snorlax is blocking Route 16', 'kalos-route7': 'Snorlax is blocking the bridge on Route 7', 'johto-route36': 'Sudowoodo is blocking the turn to Route 37',
      rocket_warehouse_passwords: 'You need both Rocket Warehouse passwords',
      camping_gear: 'You need Camping Gear', fire_badge: 'You need the Fire Badge', spikemuth_cleared: 'You need the Dark Badge',
      dragon_badge: 'You need the Dragon Badge', dark_badge: 'You need the Dark Badge', bike: 'You need a Bicycle',
      silver_badges: 'You need all 16 Kanto and Johto Gym Badges',
      motostoke_station_open: 'You have to reach Motostoke first', wyndon_visited: 'You have to reach Wyndon first', armor_station_visited: 'You have to reach Armor Station first',
      hoenn_rusturf_tunnel_open: 'Rusturf Tunnel is still blocked', 'kanto-seafoam-current-stopped': 'The current in the Seafoam Islands has to be stopped first',
      'kanto-victory-road-cleared': 'You have to get through Victory Road first' },
    legend: ['You', 'Visited', 'Not visited'], erupted: ' (after the eruption)', nowhere: 'No position read from the Status Window yet',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', home: 'My position',
  },
};
export const mapText = lang => TEXT[lang] ?? TEXT.en;

const walkInfo = (t, ids, surf, mounts) => [
  ...Object.entries(t.passed).map(([kind, word]) => [word, ids.filter(id => kindOf(id) === kind).length]).filter(([, n]) => n).map(([word, n]) => `${word} ${n}${t === TEXT.ko ? '곳' : ''}`),
  ...[[t.moveName.surf, surf], ...mounts.map(([kind, n]) => [t.mount[kind][0], n])].filter(([, n]) => n).map(([name, n]) => t.stretches(name, n)),
].join(' · ');
const nameLang = lang => (lang === 'ko' || lang === 'ja' ? lang : 'en');

// " (a, b)" of what applies, nothing when none does
function aside(...notes) {
  const said = notes.filter(Boolean);
  return said.length ? ` (${said.join(', ')})` : '';
}

function graphOf(era) {
  if (graphs.has(era)) return graphs.get(era);
  const g = worldGraph(era);

  const on = Object.fromEntries(MAP_REGIONS.map(m => [m, new Set(g.on[m] ?? [])]));
  const at = (id, m) => PLACES[id].at[m];
  const adj = {};
  const edges = g.edges.map(([a, b, kind, req, via, oneway, extra]) => {
    const m = Object.keys(via)[0], pts = extra?.parts
      ? extra.parts.flatMap((p, i) => i ? p.points.slice(1) : p.points)
      : [at(a, m), ...via[m], at(b, m)];
    const len = pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    return { a, b, kind, req, via, oneway: !!oneway, len, ...extra };
  });
  const addStep = (from, to, e, fwd) => {
    const entry = ENTRY_PROGRESS[to], req = LEFT_FREELY.has(from) ? e.req.filter(isMove) : e.req;
    (adj[from] ??= []).push({ to, e, fwd, req: entry ? [...req, entry] : req });
  };
  for (const e of edges) {
    addStep(e.a, e.b, e, true);
    if (!e.oneway) addStep(e.b, e.a, e, false);
  }
  const all = new Set(Object.values(on).flatMap(ids => [...ids]));
  const onFoot = Object.fromEntries(Object.entries(adj).map(([id, steps]) => [id, steps.filter(({ e }) => !e.service && !e.event && e.kind !== 'rail')]));
  const made = { on, all, adj, joined: roadNeighbours(onFoot), near: roadNeighbours(onFoot, id => !pinned(id)), doors: new Map([...otherEntrances(all, adj), ...Object.entries(g.shores).map(([pin, shore]) => [pin, [shore]])]), shores: g.shores,
    centers: new Set(g.centers), entrances: g.entrances, exits: g.exits, areas: g.areas, anywhere: g.anywhere, locators: new Map() };
  graphs.set(era, made);
  return made;
}

function otherEntrances(ids, adj) {
  const doors = new Map(), called = p => Object.values(p.base ?? p.names);
  for (const id of ids) {
    const p = PLACES[id];
    if (pinned(id) || p.kind !== 'dungeon') continue;
    const mine = new Set([...called(p), ...(p.aliases ?? [])].map(fold));
    for (const { to, e } of adj[id] ?? []) if (e.kind === 'cave' && pinned(to) && called(PLACES[to]).some(name => mine.has(fold(name))))
      doors.set(to, [...new Set([...(doors.get(to) ?? []), id])]);
  }
  return doors;
}

function digPin(g, cave) {
  const exit = g.entrances[cave];
  if (!exit || pinned(exit)) return exit;
  const [map] = Object.keys(PLACES[exit].at), [x, y] = PLACES[exit].at[map], called = id => (PLACES[id].base ?? PLACES[id].names).ko;
  const pins = [...g.on[map]].filter(id => pinned(id) && id !== cave), twins = pins.filter(id => called(id) === called(exit)), next = new Set(g.near(exit));
  const far = id => Math.hypot(PLACES[id].at[map][0] - x, PLACES[id].at[map][1] - y);
  const beside = pins.filter(id => next.has(id)), open = beside.filter(id => kindOf(id) !== 'dungeon');
  return [twins, open, beside].find(some => some.length || some === beside).reduce((best, id) => (best && far(best) <= far(id) ? best : id), null);
}

// the variant of a map's world, for the key of the chat (map-data.mjs mapKey)
export const variantOn = (region, era) => worldVariant(worldOfMap(region), era);
const namesOf = (id, era) => PLACES[id].eraNames?.[variantOn(PLACES[id].home, era)] ?? PLACES[id].names;
export const placeName = (id, lang, era) => namesOf(id, era)[nameLang(lang)] + (id === 'cinnabar' && variantOn('kanto', era) === 'johto' ? mapText(lang).erupted : '');
export const regionName = (region, lang) => REGION_NAMES[region][nameLang(lang)];

export const namesDrawn = region => !!worldOfMap(region);
export const pictureKey = (region, era) => (MAPS[region] && MAP_INDEX.maps[region].variants[variantOn(region, era)]?.picture) ?? null;

export const roadblocksOn = region => shownOn(region, 'roadblocks').map(({ id, variant, box }) => ({ id, variant, at: box.slice(0, 2), size: box.slice(2) }));

export const areasOn = region => shownOn(region, 'areas').map(({ id, variant, labels }) => ({ id, variant, labels }));

export const labelName = (id, lang, era) => namesOf(id, era)[nameLang(lang)];

export const labelSide = (id, region, lang) => PLACES[id].labels?.[region]?.[nameLang(lang)]?.side ?? PLACES[id].labels?.[region]?.ko?.side ?? null;
export const kindOf = id => PLACES[id].kind;

export const pinned = id => PLACES[id].map_pin !== false;
export const mapsOf = (id, g) => MAP_REGIONS.filter(m => g.on[m].has(id));
export const homeMap = (id, g, prefer) => { const ms = mapsOf(id, g); return ms.includes(prefer) ? prefer : ms[0]; };

const gymNames = name => { const core = /^(.{2,}?)(?:\s+(?:City|Town|Village|Island)|시티|마을|타운|도시|섬)$/.exec(name)?.[1]; return core ? [/[가-힣]/.test(core) ? `${core}체육관` : `${core} Gym`] : []; };
function locator(era, region) {
  const g = graphOf(era);
  if (!g.locators.has(region)) {

    const ids = [...new Set((region === 'all' ? MAP_REGIONS : region === 'near' ? NEAR_KANTO : [region]).flatMap(map => [...g.on[map] ?? []]))].sort((a, b) => pinned(b) - pinned(a));
    const wide = new Set(g.areas.flatMap(area => Object.values(area.labels).map(label => fold(label.text))));
    g.locators.set(region, makeLocator(ids.map(id => {
      const p = PLACES[id], m = homeMap(id, g, 'kanto'), [x, y] = p.at[m], own = Object.values(p.base ?? namesOf(id, era));
      const names = [...own, ...(p.aliases ?? []), ...(p.ko ? [p.ko] : [])];

      const sides = p.base ? Object.keys(p.base).filter(lang => p.names[lang].startsWith(p.base[lang])).map(lang => p.names[lang].slice(p.base[lang].length)) : [];
      return { id, kind: p.src, number: p.route, wide: own.some(name => wide.has(fold(name))), x: x + MAPS[m].off[0], y: y + MAPS[m].off[1],
        names: [...names, ...(p.base ? [] : Object.values(p.names)), ...(p.kind === 'town' ? own.flatMap(gymNames) : [])], sides: names.flatMap(name => sides.map(side => name + side)), exact: p.exact ?? [] };
    }), g.joined, g.near));
  }
  return g.locators.get(region);
}

function regionIn(text) {
  if (MAP_REGIONS.includes(text)) return text;                // compat.mjs has read it already
  const f = fold(text);
  for (const region of MAP_REGIONS) for (const name of Object.values(REGION_NAMES[region])) {
    const full = fold(name), core = fold(name.replace(/지방|地方| Region/g, ''));
    if (f.includes(full) || (core.length >= 2 && f.includes(core))) return region;
  }
  return null;
}

const partsOf = region => Object.keys(PARTS).filter(part => PARTS[part].under.includes(region));

function mapsToRead(region, from, location, strange) {
  if (!region) return !from || ANY_MAP.includes(from) ? ['near', 'all'] : [from, ...partsOf(from), ...(PARTS[from]?.under ?? []), ...(strange ? ['all'] : [])];
  const f = fold(location), parts = partsOf(region), meant = parts.find(part => partNames[part].has(f) || PARTS[part].called.some(word => f.startsWith(fold(word))));
  return meant ? [meant, region] : [region, ...parts];
}

export function mapNow(chat) {
  const other = otherBotChat(chat);
  if (!mapsLoaded) {
    const status = !other && statusIn((chat?.message ?? []).findLast(message => statusIn(message)?.location));
    return { maps: 0, other, era: null, mapEra: null, here: null, unmapped: status?.region ?? null, said: status?.location ?? null,
      before: null, visited: [], lastTown: null, key: -1, positionKey: -1, opened: [] };
  }
  const history = mapHistory(chat), entered = {};
  const session = other && mapSession(history);
  const era = session?.start?.era ?? eraOf(chat), mapEraKey = mapKey(chat, era), g = graphOf(mapEraKey);
  if (other && !session?.start) return { maps: mapsLoaded, other, setup: true, era, mapEra: mapEraKey, here: null,
    key: -1, positionKey: -1, visited: [], opened: [], entered, tracked: [] };
  const scenes = other && sceneAt(chat);
  const edits = new Map();
  if (other) {
    edits.set(session.at, session.start);
    for (const row of history.slice(history.indexOf(session) + 1)) if (row.position) edits.set(row.at, row.position);
  }
  const tracked = history.flatMap(row => row.tracked ?? []);
  const visited = [], crossed = new Set(history.flatMap(row => row.open ?? []));
  let here = null, before = null, unmapped = null, lastTown = null, key = -1, positionKey = -1, trip = null, told = null;
  function arrive(id, region, index, via = []) {
    key = positionKey = index;
    unmapped = told = null;
    if (here && here.id !== id) before = here.id;
    here = { id, region: region && mapsOf(id, g).includes(region) ? region : homeMap(id, g, PLACES[id].home) };
    entered[here.region] ??= index;
    for (const place of [...via, id]) {
      if (!visited.includes(place)) visited.push(place);
      if (kindOf(place) === 'town') lastTown = place;
    }
    if (trip) {
      const went = followTrip(trip, id, via);
      trip = other ? null : went.trip;
      went.opened.forEach(x => crossed.add(x));
    }
  }
  // The place a text names, on the maps its region leads to
  function find(status, region, said, trip) {
    const hints = { prev: here?.id, before, ahead: trip ? [...trip.path.slice(-1), ...trip.path.slice(trip.at)] : [] };
    for (const map of mapsToRead(region, here?.region, status.location, !!said)) {
      if (!['near', 'all'].includes(map) && !g.on[map]?.size) continue;
      const found = locator(mapEraKey, map)(status, hints);
      if (!found) continue;

      if (said && !region && PLACES[found.id].route && !mapsOf(found.id, g).includes(here?.region)) return null;
      return { ...found, region: region && map };
    }
    return null;
  }

  function locateNamed(message, index) {
    if (!isReply(message)) return;
    for (const { region: said, location, told: words } of scenes.named(index).toReversed()) {
      const region = said ? regionIn(said) : here?.region;
      const found = region ? find({ location, site: null }, region, said, trip) : null;
      if (found) { arrive(found.id, found.region, index, found.via); return; }
      if (words) { key = index; unmapped = region ? true : location; trip = null; told = { region: words.region ?? (region ? regionName(region, 'en').replace(/ Region$/, '') : said ?? ''), location }; return; }
    }
    const id = trip?.path.at(-1);
    if (id && g.all.has(id)) arrive(id, trip.arrival, index);
  }
  function locate(message, index) {
    if (other) {
      const edit = edits.get(index);
      if (edit) {
        trip = null;
        if (g.on[edit.region]?.has(edit.id)) arrive(edit.id, edit.region, index);
        return;
      }
      const fields = scenes.written(index);
      if (index <= session.at) {
        if (fields?.region) entered[fields.region] ??= index;
        return;
      }
      trip = tripIn(message) ?? trip;
      if (message?.role === 'char') locateNamed(message, index);
      return;
    }
    trip = tripIn(message) ?? trip;
    const status = statusIn(message);
    if (!status?.location) return;
    key = index;

    const said = status.region ?? /\bRegion\s*[:：]\s*([^|｜\]]+)/i.exec(String(message.data ?? ''))?.[1];
    const region = said ? regionIn(said) : null;
    unmapped = region ? null : status.region;
    if (unmapped) { here = before = lastTown = trip = null; return; }
    const found = find(status, region, said, trip);
    if (found) arrive(found.id, found.region, index, found.via);
  }
  if (other && session.at === -1) locate(null, -1);
  (chat?.message ?? []).forEach(locate);
  return { maps: mapsLoaded, other, told, startedAt: session?.at, entered, tracked, era, mapEra: mapEraKey, here, before, unmapped, visited, lastTown, key, positionKey, opened: [...new Set([...seenConditions(visited), ...crossed])] };
}

const WEDGEHURST_STATION = 'galar_wedgehurst_station';
const WILD_AREA_STATION = 'galar_wild_area_station';

export function campingOptions(now, state, to) {
  if (now.positionKey !== now.key || hasCampingGear(state)) return [];
  const from = now.here?.id;
  if (from === WEDGEHURST_STATION && to === WILD_AREA_STATION) return ['collect', 'restore'];
  if (from === WILD_AREA_STATION && to === WEDGEHURST_STATION) return ['restore'];
  return [];
}

export const campingTravelLine = lang => lang === 'ko'
  ? '브래시마을역에서 캠프세트를 받고, 열차를 타고 와일드에리어역으로 이동'
  : 'Receive Camping Gear at Wedgehurst Station, then take the train to Wild Area Station';

const BIKE_UNSURE = 200;

export function route(era, from, to, judge, weigh = null, out = new Set()) {
  if (from === to) return null;
  const { adj } = graphOf(era);
  const dist = { [from]: 0 }, prev = {}, missing = { [from]: [] }, done = new Set(), queue = [from];
  while (queue.length) {
    queue.sort((a, b) => dist[a] - dist[b]);
    const u = queue.shift();
    if (done.has(u)) continue;
    done.add(u);
    if (u === to) break;
    for (const candidate of adj[u] ?? []) {
      const { rule, local, event } = candidate.e;
      if (event && (u !== from || candidate.to !== to)) continue;
      if (local && !event && u !== from && candidate.to !== to && u !== '_turnback_mouth') continue;
      if (candidate.to === 'turnback_cave' && (candidate.to !== to || u !== from)) continue;
      const choice = rule && (judge(rule.flag) === true ? rule.set : rule.unset);
      const step = choice ? { ...candidate, req: [...candidate.req, ...choice.requires],
        e: { ...candidate.e, kind: choice.kind } } : candidate;
      const asked = out.has(candidate.e) ? step.req.filter(isMove) : step.req;
      const closed = [...new Set(asked)].filter(id => judge(id) === false && !missing[u].includes(id));
      if (closed.length && !weigh) continue;
      const d = dist[u] + step.e.len + (step.e.kind === ROTOM_BIKE && judge(ROTOM_BIKE) === null ? BIKE_UNSURE : 0)
        + closed.reduce((sum, id) => sum + weigh(id), 0);
      if (d < (dist[step.to] ?? Infinity)) {
        dist[step.to] = d; prev[step.to] = { from: u, step }; missing[step.to] = [...missing[u], ...closed];
        queue.push(step.to);
      }
    }
  }
  if (!(to in prev)) return null;
  const steps = [];
  for (let n = to; n !== from; n = prev[n].from) steps.unshift({ from: prev[n].from, ...prev[n].step });
  return { ids: steps.map(s => s.to), steps, len: steps.reduce((sum, s) => sum + s.e.len, 0), cost: dist[to], missing: missing[to],
    surf: steps.filter(s => s.e.kind === 'water' || s.e.parts?.some(p => p.kind === 'water')).length,
    mounts: mountsOf(steps) };
}
// the stretches of a way ridden instead of walked: [kind, how many]
const mountsOf = steps => MOUNTS.map(kind => [kind, steps.filter(s => s.e.kind === kind).length]).filter(([, n]) => n);

function wayOut(era, at, judge) {
  const start = STARTS[PLACES[at].home], dreaming = at === 'newmoon_island' && judge('sinnoh_journey_dream') === true;
  return new Set(start && !dreaming && route(era, start, at, id => isMove(id) || judge(id), () => 1e6)?.steps.map(step => step.e) || []);
}

export const eraGraph = era => graphOf(era);
function ordinaryStepPts(s, m) {
  const v = s.e.via[m];
  return v ? [PLACES[s.from].at[m], ...(s.fwd ? v : [...v].reverse()), PLACES[s.to].at[m]] : null;
}
export function stepParts(s, m) {
  if (s.e.parts && m === 'sinnoh') return s.fwd ? s.e.parts : s.e.parts.toReversed()
    .map(p => ({ ...p, points: p.points.toReversed() }));
  const points = ordinaryStepPts(s, m);
  return points ? [{ points, kind: s.e.kind }] : [];
}
// the places you can walk (or surf, or ride) to from one, and that one
export function joinedTo(now, from, judge) {
  const { adj, shores } = graphOf(now.mapEra), seen = new Set([from, shores[from] ?? from]);
  for (const at of seen) {
    for (const { to, req, e } of adj[at] ?? []) if (!e.event && req.every(id => judge(id) !== false)) seen.add(to);
    for (const [pin, shore] of Object.entries(shores)) if (shore === at) seen.add(pin);
  }
  return seen;
}

export function pathTo(now, from, to, state, judge = travelJudge(now, state), weigh = null) {
  if (from === to) return null;
  const era = now.mapEra, { doors, shores } = graphOf(era), start = shores[from] ?? from, out = wayOut(era, start, judge);
  return [to, ...(doors.get(to) ?? [])].filter(id => id !== start)
    .map(id => route(era, start, id, judge, weigh, out)).filter(Boolean).sort((a, b) => a.cost - b.cost)[0] ?? null;
}

export function exitsNow(now, state) {
  const judge = travelJudge(now, state);
  return graphOf(now.mapEra).exits.filter(x => (x.requires ?? []).every(id => judge(id) !== false));
}

function trainWay(path, text, name, surfer) {
  const itinerary = [], stations = [];
  let walk = [];
  const addWalk = () => {
    if (!walk.length) return;
    itinerary.push(text.line.walk(name(walk[0].from), walk.slice(0, -1).map(step => step.to).filter(pinned).map(name),
      name(walk.at(-1).to), walk.some(step => step.e.kind === 'water') ? surfer : null, mountsOf(walk).map(([kind]) => text.mount[kind][1])));
    walk = [];
  };
  for (const step of path.steps) {
    if (step.e.kind !== 'rail') { walk.push(step); continue; }
    addWalk();
    itinerary.push(text.train.line(name(step.from), name(step.to)));
    stations.push(`${name(step.from)} → ${name(step.to)}`);
  }
  addWalk();
  return { id: 'train', label: text.train.label, info: stations.join(' · '), line: itinerary.join('. '), path };
}

const sameFlyMap = (a, b) => !PLACES[a]?.fly_map || !PLACES[b]?.fly_map || PLACES[a].fly_map === PLACES[b].fly_map;
function sameReach(a, b) {
  const [x, y] = [a, b].map(id => worldOfMap(PLACES[id].home));
  return x === y || TOGETHER.some(worlds => worlds.includes(x) && worlds.includes(y));
}

function overTheAir(now, to, g) {
  const cur = now.here.id, near = id => !!id && PLACES[id].home === PLACES[cur].home, outdoor = id => near(id) && kindOf(id) !== 'dungeon' && !PLACES[id].surf;
  for (const { mode, place: [, id] } of g.anywhere) {
    if (to === id && outdoor(cur)) return { id: mode, back: false };
    if (cur === id && (near(now.before) ? to === now.before : outdoor(to))) return { id: mode, back: true };
  }
  return null;
}

// ways to reach `to` from where you stand: only what works right now
export function waysTo({ now, state, lang, to, monName }) {
  const t = mapText(lang), era = now.mapEra, g = graphOf(era), cur = now.here?.id;
  if (!cur || to === cur) return [];
  if (!sameReach(cur, to)) return [];
  const flags = sinnohFlags(state);
  if (cur === 'newmoon_island' && flags.has('sinnoh_journey_dream') && !flags.has('sinnoh_journey_returned') && to !== 'canalave') return [];
  const known = fieldMoves(state), who = move => (known.has(move) ? monName(known.get(move)) : null);
  const name = id => placeName(id, lang, era);
  const out = [];
  const path = pathTo(now, cur, to, state, travelJudge(now, state, known));
  const goal = path?.ids.at(-1) ?? to;                       // the entrance the way leads to, when the place has two
  const ships = path?.steps.filter(step => step.e.service) ?? [];
  const event = path?.steps.length === 1 && path.steps[0].e.event;
  if (event) {
    const dream = event.id === 'newmoon_dream';
    const line = dream ? (lang === 'ko' ? '운하시티 항구 숙소에서 잠들었다가 신월섬에서 눈을 뜬다.'
      : 'Fall asleep at the Harbor Inn in Canalave City and wake up on Newmoon Island.')
      : (lang === 'ko' ? '악몽에서 깨어나 운하시티 항구 숙소로 돌아온다.'
        : 'Wake from the nightmare and return to the Harbor Inn in Canalave City.');
    return [{ id: event.id, label: lang === 'ko' ? event.label : dream ? 'Enter the Harbor Inn' : 'Wake up',
      info: dream ? (lang === 'ko' ? '신월섬 첫 방문 · 배를 타지 않음' : 'First visit to Newmoon Island · No boat') : lang === 'ko' ? event.info : name(to), event: dream ? 'dream' : 'wake', line }];
  } else if (ships.length) {
    const ferry = s => SINNOH_FERRY_NAMES[s.e.service][lang === 'ko' ? 0 : 1];
    const stops = ships.map(s => `${name(s.from)} → ${name(s.to)}`).join(' · ');
    const legs = [];                                         // one sentence each: a boat, or a walk from one pin to the next
    for (const s of path.steps) {
      const last = legs.at(-1), surf = s.e.kind === 'water' || s.e.parts?.some(p => p.kind === 'water');
      if (last && !last.e.service && !s.e.service && !pinned(last.to)) Object.assign(last, { to: s.to, surf: last.surf || surf });
      else legs.push({ from: s.from, to: s.to, e: s.e, surf });
    }
    const instruction = legs.map(s => s.e.service ? (lang === 'ko'
      ? `${name(s.from)}에서 배를 타고 ${ro(name(s.to))} 이동`
      : `Take the ferry from ${name(s.from)} to ${name(s.to)}`) : t.line.walk(name(s.from), [], name(s.to), s.surf ? who('surf') : null));
    out.push({ id: 'sinnoh-ferry', label: ships.map(ferry).join(' · '), info: stops, line: instruction.join('. '), path });
  } else if (path?.steps.some(step => step.e.kind === 'rail')) {
    out.push(trainWay(path, t, name, who('surf')));
  } else if (path) {
    const passed = path.ids.slice(0, -1).filter(pinned);
    const caveExit = cur === 'turnback_cave';
    const caveEntry = to === 'turnback_cave';
    const east = path.steps.length === 1 && path.steps[0].e.parts?.some(p => p.kind === 'route224_cave');
    const label = caveExit ? (lang === 'ko' ? '동굴에서 나와 이동' : 'Leave the cave and travel')
      : caveEntry ? (lang === 'ko' ? `${name(to)}에 들어가기` : 'Enter Turnback Cave')
      : east ? (lang === 'ko' ? (to === 'route_224' ? '동쪽 출구를 거쳐 224번도로로 이동' : '동쪽 입구로 챔피언로드에 돌아가기')
        : 'Travel via the east cave entrance') : t.way.walk;
    const line = t.line.walk(name(cur), passed.map(name), name(goal), path.surf ? who('surf') : null, path.mounts.map(([kind]) => t.mount[kind][1]));
    out.push({ id: 'walk', label, info: walkInfo(t, [...passed, goal], path.surf, path.mounts), line, path });
  }
  const air = overTheAir(now, to, g);
  if (air) out.push({ id: air.id, label: t.way[air.id], info: t.info[air.id](air.back), line: t.line[air.id](name(cur), name(to), air.back) });
  if (goal !== to) for (const way of out) way.goal = goal;
  const town = kindOf(to) === 'town', exit = g.entrances[cur];
  if ((PLACES[to].fly ?? town) && now.visited.includes(to) && sameFlyMap(cur, to) && who(WAY_MOVE.fly))
    out.push({ id: 'fly', label: t.way.fly, info: t.info.fly(who('fly'), town, town || g.centers.has(to)), line: t.line.fly(name(cur), who('fly'), name(to)) });
  if (to === now.lastTown && g.centers.has(to) && who(WAY_MOVE.teleport))
    out.push({ id: 'teleport', label: t.way.teleport, info: t.info.teleport(who('teleport')), line: t.line.teleport(name(cur), who('teleport'), name(to)) });
  if (kindOf(cur) === 'dungeon' && exit && digPin(g, cur) === to && who(WAY_MOVE.dig))
    out.push({ id: 'dig', label: t.way.dig, info: t.info.dig(who('dig')), line: t.line.dig(who('dig'), name(cur), name(exit)), ...(exit === to ? {} : { goal: exit }) });
  return out;
}

export function blockedRides(now, state, lang) {
  const open = [...rideOffers(now, state, lang), ...seviiBoatOffers(now, state, lang)];
  return [...rideOffers(now, state, lang, lang, true), ...seviiBoatOffers(now, state, lang, lang, true)]
    .filter(x => x.missing.some(storyRegion) && !open.some(y => y.to[1] === x.to[1] && y.service === x.service));
}

const missingWeight = id => (id.startsWith('sinnoh_journey_') ? 1e9 : CROSSINGS.has(id) ? 4e6 : 1e6);

export function blockage({ now, state, lang, to, service = null }) {
  const ride = blockedRides(now, state, lang).find(x => x.to[1] === to && (!service || x.service === service));
  const missing = ride?.missing ?? (service || !now.here ? [] :
    pathTo(now, now.here.id, to, state, undefined, missingWeight)?.missing ?? []);
  return { open: missing.filter(storyRegion), why: whyNot({ now, lang, to, missing, ride }) };
}
function whyNot({ now, lang, to, missing, ride }) {
  const t = mapText(lang), cur = now.here?.id;
  if (!cur) return t.why.unknown;
  if (to === cur) return t.why.here;
  const said = missing.map(id => t.progressNeed[id] ?? sinnohCondition(id, lang)).filter(Boolean);
  if (ride) said.push(lang === 'ko' ? `아직 ${eul(ride.how)} 탈 수 없습니다` : ride.how + ' is not available yet');
  const moves = missing.map(id => t.moveName[id]).filter(Boolean);
  if (moves.length) said.push(t.why.need(moves.join(lang === 'ko' ? '·' : ', ')));
  return said.join(' · ') || t.why.none;
}

export const onPicture = (at, half, size, edge) => (size - 2 * edge <= 2 * half ? size / 2 : Math.min(size - edge - half, Math.max(edge + half, at)));

export function setMapLocation(chat, now, { action, region, id, era }) {
  if (!now.other || !now.maps) return false;
  if (action === 'off' && !now.setup) {
    recordMap(chat, { start: null });
    return true;
  }
  if (action === 'start' && now.setup) {
    if (!['original', 'johto'].includes(era) || !graphOf(mapKey(chat, era)).on[region]?.has(id)) return false;
    recordMap(chat, { start: { region, id, era } });
    return true;
  }
  if (action !== 'position' || now.setup || !graphOf(now.mapEra).on[region]?.has(id)) return false;
  recordMap(chat, { position: { region, id } });
  return true;
}

export function destinationTag(now, lang, trip, statusWindow) {
  const to = trip?.path?.split(',').at(-1);
  if (!to || !PLACES[to]) return trip;
  const region = trip.arrival ?? PLACES[to].home;
  const written = id => id === 'blueberry' ? 'paldea' : id;
  const change = statusWindow && written(region) !== written(now.here?.region);
  return { ...trip, arrival: region, ...(change ? {
    region: regionName(written(region), lang), place: labelName(to, lang, now.mapEra),
  } : {}) };
}
