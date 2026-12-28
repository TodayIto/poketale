// The region map, drawn in the plugin's own frame and laid over the map slot of the panel.
//
// Why here and not in the panel: the panel is in the host page, where we only replace HTML and get click
// coordinates; presses there also reach every other plugin. In our frame the DOM is ours: the map is dragged,
// zoomed with the wheel, driven by keys and animated, and presses stay inside.
//
// What is in it: place card with the journey, map
// window with pins / you / goal flag / route preview, place menu over the map (place -> Travel -> ways that work
// now), region menu, ways to another region, key hints. Logic (position, routes, ways) is story/map.mjs.
//
// Cost: the map's DOM is built once per region and kept; a frame only writes two transforms and the marker;
// pin and name positions change only with zoom, classes only with state; pointer moves are batched per animation frame.
//
// Town names: the map pictures come without names, so each town gets a name tag (the place-tip look, pixel font) at a
// fixed screen size beside its pin. It goes on the side the map data gives it, else the next free side;
// a tag that would cover another or leave the map is moved, and dropped if no side fits. Placed per zoom, so the tags
// stay put while the map is dragged.
//
// The maps are downloaded once (plugin/battle/map-files.js). Until they are in, a small window in the empty map frame
// shows how far that is, or that it failed and a button to try again. A position
// read with other maps than the ones now in (`now.maps`) is not drawn either.
import { MAPS, PLACES, MAP_REGIONS, mapText, placeName, regionName, kindOf, pinned, waysTo, whyNot, pathTo, joinedTo, exitsNow, eraGraph, stepParts, mapsOf, homeMap, campingOptions, mapShown,
  pictureKey, onPicture, namesDrawn, labelName, labelSide, roadblocksOn, areasOn, variantOn, ro } from '../../story/map.mjs';
import { travelJudge } from '../../story/map-access.mjs';
import { tripTag } from '../../story/map-trip.mjs';
import { MAP_ART, mapsLoaded, onMaps, pictureUrl } from '../../story/map-data.mjs';
import { SHEET_FONT } from '../../story/style.mjs';
import { SEVII_PIERS, seviiBoatOffers } from '../../story/map-sevii.mjs';
import { rideOffers, rideStops, rideToward, shipAt } from '../../story/map-rides.mjs';
import { pickArrow, roadNeighbours } from '../../story/map-keys.mjs';
import { placeTags } from './map-tags.mjs';
import { MAP_ROADBLOCKS } from '../../story/map-roadblocks.mjs';
import { FONT } from '../../story/card.mjs';
import { say } from '../../story/screen-text.mjs';
import { createMapSurf } from './map-surf.mjs';
import { createMapFly, flyDuration, flyer } from './map-fly.mjs';
import { createMapVehicles, ferryFilm, rideFilm, trainFilm } from './map-vehicles.mjs';
import { walkDuration, walkPace } from './map-walk.mjs';
import { SINNOH_BERTHS, sinnohFlags, sinnohOverlays } from '../../story/map-sinnoh.mjs';

const ZOOMS = [0, 0.42, 0.58, 0.8, 1.05];                 // 0 = the whole map fitted
// A ride is shown at the size its pictures were drawn in: the map comes closer for it and goes back to the zoom you had.
const RIDE_ZOOM = 1, RIDE_ZOOM_MS = 420;
// The town name tags use the pixel font under their own family name: loading it here does not change the rest of the
// map window's text, which shows the pixel font only once another window of the plugin has loaded it.
const NAME_FONT = 'PkbMapName';
const AREA_MAX_ZOOM = 0.58;                               // area names (Galar's Wild Area…) show at this zoom and below
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// every region the card has; only those with a map can be opened
const REGIONS = [
  { id: 'kanto', ko: '관동지방', en: 'Kanto Region' }, { id: 'johto', ko: '성도지방', en: 'Johto Region' },
  { id: 'sevii', ko: '일곱섬', en: 'Sevii Islands' },
  { id: 'hoenn', ko: '호연지방', en: 'Hoenn Region' }, { id: 'sinnoh', ko: '신오지방', en: 'Sinnoh Region' },
  { id: 'unova', ko: '하나지방', en: 'Unova Region' }, { id: 'kalos', ko: '칼로스지방', en: 'Kalos Region' },
  { id: 'alola', ko: '알로라지방', en: 'Alola Region' }, { id: 'galar', ko: '가라르지방', en: 'Galar Region' },
  { id: 'paldea', ko: '팔데아지방', en: 'Paldea Region' }, { id: 'kitakami', ko: '북신의고장', en: 'Land of Kitakami' },
  { id: 'blueberry', ko: '블루베리아카데미', en: 'Blueberry Academy' },
];
// the region the map opens on: where you are, also when there is no map of it yet
const startRegion = now => now?.here?.region ?? REGIONS.find(r => r.id === now?.unmapped)?.id ?? 'kanto';
const WORDS = {
  ko: { last: x => `마지막 마을 ${x}`, journey: '여정', goal: '목표', mapOk: '지도 있음', mapSoon: '지도 준비 중', youAreHere: ' · 지금 있는 곳',
    soon: r => `${r} 지도는 아직 준비 중입니다`, waysTo: r => `${ro(r)} 가는 방법`, firstGo: x => ` · 먼저 ${ro(x)} 가야 함`, noJourney: '여정 안내 없음',
    boatMany: n => `목적지 ${n}곳`, boatPick: '어디로 갈까요?',
    how: { land: '육로', train: '자기부상열차', ship: '배', ship_or_plane: '배·비행기' },
    load: { where: '지도를 받은 뒤 이동할 수 있습니다', wait: '지도를 받는 중입니다', once: ['처음 한 번만 받습니다.', '다음부터는 저장된 지도를 엽니다.'], size: (a, b) => `${a} / ${b}MB`,
      fail: '지도를 받지 못했습니다', check: '인터넷 연결을 확인해 주세요.', again: '다시 시도' },
    camping: { collect: ['캠프세트 받고 타기', '브래시마을역에서 받아 열차에 타요'], restore: ['이미 받았어요', '포켓테일 가방에 캠프세트를 기록해요'] },
    kbd: '<kbd>←↑→↓</kbd>장소 고르기 <kbd>Enter</kbd>메뉴 <kbd>Shift</kbd>+<kbd>←↑→↓</kbd>지도 이동 <kbd>+</kbd><kbd>−</kbd>확대 <kbd>0</kbd>내 위치 <kbd>Esc</kbd>뒤로' },
  en: { last: x => `Last town: ${x}`, journey: 'Journey', goal: 'Goal', mapOk: 'Map ready', mapSoon: 'Map coming', youAreHere: ' · You are here',
    soon: r => `The ${r} map is not ready yet`, waysTo: r => `Ways to the ${r}`, firstGo: x => ` · go to ${x} first`, noJourney: 'No journey guide',
    boatMany: n => `${n} destinations`, boatPick: 'Where to?',
    how: { land: 'By land', train: 'Magnet Train', ship: 'Ship', ship_or_plane: 'Ship or plane' },
    load: { where: 'You can travel once the maps are here', wait: 'Downloading the maps', once: ['This happens only once.', 'After that the saved maps open.'], size: (a, b) => `${a} / ${b} MB`,
      fail: 'The maps could not be downloaded', check: 'Check your internet connection.', again: 'Try again' },
    camping: { collect: ['Get gear and ride', 'Pick up Camping Gear at Wedgehurst Station'], restore: ['I already received it', 'Record Camping Gear in the PokéTale bag'] },
    kbd: '<kbd>←↑→↓</kbd>Pick a place <kbd>Enter</kbd>Menu <kbd>Shift</kbd>+<kbd>←↑→↓</kbd>Scroll <kbd>+</kbd><kbd>−</kbd>Zoom <kbd>0</kbd>Me <kbd>Esc</kbd>Back' },
};
const EXIT_LINE = {
  'kanto>johto:land': { ko: '22번도로 서쪽 포켓몬리그 접수처를 지나 26·27번도로를 따라 성도 연두마을로 향한다', en: 'Head west from Route 22 through the Pokémon League Reception Gate, then along Routes 26 and 27 to New Bark Town in Johto' },
  'kanto>johto:train': { ko: '노랑시티역에서 자기부상열차를 타고 금빛시티로 향한다', en: 'Take the Magnet Train from Saffron Station to Goldenrod City' },
  'kanto>johto:ship': { ko: '갈색시티 항구에서 아쿠아호를 타고 담청시티로 향한다', en: 'Board the S.S. Aqua at Vermilion Harbor for Olivine City' },
  'johto>kanto:land': { ko: '연두마을 동쪽 27·26번도로를 따라 포켓몬리그 접수처를 지나 관동 22번도로로 향한다', en: 'Head east from New Bark Town along Routes 27 and 26, through the Pokémon League Reception Gate to Route 22 in Kanto' },
  'johto>kanto:train': { ko: '금빛시티역에서 자기부상열차를 타고 노랑시티로 향한다', en: 'Take the Magnet Train from Goldenrod Station to Saffron City' },
  'johto>kanto:ship': { ko: '담청시티 항구에서 아쿠아호를 타고 갈색시티로 향한다', en: 'Board the S.S. Aqua at Olivine Harbor for Vermilion City' },
  '*': { ko: r => `갈색시티 항구에서 ${r}행 배편이나 항공편을 알아본다`, en: r => `Look for a ship or flight to the ${r} at Vermilion Harbor` },
};
const LAND = { johto: { at: 'route_22', to: 'new_bark' }, kanto: { at: 'new_bark', to: 'route_22' } };
const OTHER_BORDER_MAP = { kanto: 'johto', johto: 'kanto' };
const BORDER_PINS = {
  kanto: { route_27: 'tohjo_falls', route_28: 'mt_silver' },
  johto: { tohjo_falls: 'route_27', mt_silver: 'route_28' },
};
// a boat or plane without a picture of its own: the marker along its line
const lineDuration = len => Math.min(3200, Math.max(900, len * 2.2));

const lineLength = parts => parts.reduce((sum, { points }) => sum + points.slice(1).reduce((n, [x, y], i) => n + Math.hypot(x - points[i][0], y - points[i][1]), 0), 0);

// The draft plays one contiguous run at a time in that map's local coordinates. A train of Galar and a ferry of Sinnoh are
// runs of their own. `feet`: how much of a run is walked.
function walkRuns(path, region) {
  const runs = [];
  for (const step of path.steps) {
    const { via, len } = step.e, home = PLACES[step.to].home;
    if (via[home]) region = home;
    else if (!via[region]) region = Object.keys(via)[0];
    const parts = stepParts(step, region);
    const pts = parts.flatMap((p, i) => i ? p.points.slice(1) : p.points);
    const kinds = parts.flatMap(p => p.points.slice(1).map(() => p.kind));
    const ferry = parts.some(p => p.kind === 'ship') ? { world: region, parts, berths: SINNOH_BERTHS, from: step.from, to: step.to } : null;
    const film = step.e.animation?.train ? trainFilm(step.e.animation.train, !step.fwd) : null;
    const last = runs.at(-1);
    if (!film && !ferry && last?.region === region && !last.film && !last.ferry) {
      last.pts.push(...pts.slice(1)); last.kinds.push(...kinds); last.feet += len;
    } else runs.push({ region, pts, kinds, film, ferry, feet: film ? 0 : ferry ? lineLength(parts.filter(p => p.kind !== 'ship')) : len });
  }
  return runs;
}

const ICON = {
  pin: '<svg viewBox="0 0 24 24"><path d="M12 2.5c3.9 0 6.8 2.9 6.8 6.6 0 4.8-6.8 12.4-6.8 12.4S5.2 13.9 5.2 9.1c0-3.7 2.9-6.6 6.8-6.6z" fill="#d8434d" stroke="#23435f" stroke-width="2"/><circle cx="12" cy="9.2" r="2.6" fill="#fff"/></svg>',
  x: '<svg viewBox="0 0 16 16"><path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 16 16"><path d="M10.5 3l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flag: '<svg viewBox="0 0 20 24"><path d="M4 2.5v20" stroke="#23435f" stroke-width="2.4" stroke-linecap="round"/><path d="M5 3.5h11l-3 4 3 4H5z" fill="#ffd84a" stroke="#23435f" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  me: '<svg viewBox="0 0 26 32"><path d="M13 1.5c6.1 0 10.5 4.4 10.5 10.1C23.5 19 13 30.5 13 30.5S2.5 19 2.5 11.6C2.5 5.9 6.9 1.5 13 1.5z" fill="#d8434d" stroke="#23435f" stroke-width="2.2"/><path d="M6.5 11.6a6.500 6.500 0 0 1 13 0z" fill="#fff" stroke="#23435f" stroke-width="1.6"/><circle cx="13" cy="11.6" r="2.2" fill="#fff" stroke="#23435f" stroke-width="1.6"/></svg>',
};

const CSS = `
.pkm{position:fixed;inset:0;z-index:5;box-sizing:border-box;padding:0;overflow-y:auto;overscroll-behavior:contain;background:linear-gradient(160deg,#fff,#eef5fa);
  font-family:${FONT};font-size:15px;line-height:1.35;color:#23435f;user-select:none;-webkit-user-select:none;display:flex;flex-direction:column;gap:8px;}
.pkm *{box-sizing:border-box;}
.pkm button{font:inherit;}
.pkm-sec{position:relative;padding:7px 10px 8px;border:2px solid #a9c2d4;border-radius:10px;background:#fff;box-shadow:0 2px 0 #c3d4e1;}
.pkm-locrow{display:flex;align-items:center;gap:8px;}
.pkm-locrow>svg{width:18px;height:18px;flex:none;}
.pkm-locname{font-size:15px;color:#14304a;}
.pkm-locsub{font-size:11.5px;color:#5d7486;}
.pkm-regbtn{margin-left:auto;display:flex;align-items:center;gap:4px;height:22px;padding:0 8px;border:1.5px solid #789db7;border-radius:6px;background:#fff;color:#14304a;font-size:12.5px;box-shadow:0 1.5px 0 #466c87;cursor:pointer;}
.pkm-regmenu{position:absolute;right:6px;top:4px;z-index:20;width:min(300px,calc(100% - 12px));max-height:300px;overflow-y:auto;padding:4px;border:2.5px solid #23435f;border-radius:9px;background:#fff;box-shadow:0 3px 0 #1a3247;}
.pkm-regrow{display:block;width:100%;padding:5px 8px 5px 18px;border:0;border-radius:6px;background:transparent;text-align:left;color:#14304a;cursor:pointer;position:relative;font-size:13px;}
.pkm-regrow small{float:right;font-size:10.5px;padding:0 5px;border-radius:5px;background:#eef4f9;color:#5d7486;}
.pkm-regrow small.ok{background:#d9f5ea;color:#1f6e4e;}
.pkm-regrow:hover,.pkm-regrow:focus-visible{background:#eef4f9;outline:none;}
.pkm-jrow{display:flex;align-items:center;gap:7px;margin-top:6px;padding-top:5px;border-top:1.5px dashed #dbe5ec;}
.pkm-jlab{flex:none;padding:0 5px;border-radius:5px;background:#e3f3ec;color:#2f7d5c;font-size:10.5px;line-height:1.7;}
.pkm-jtxt{flex:1;min-width:0;font-size:12.5px;color:#14304a;line-height:1.4;word-break:keep-all;overflow-wrap:anywhere;}
.pkm-jtxt small{display:block;font-size:11px;color:#5d7486;}
.pkm-goalbtn{flex:none;display:flex;align-items:center;gap:3px;height:24px;padding:0 7px;border:1.5px solid #c09a2c;border-radius:6px;background:#fffbe0;color:#14304a;font-size:12px;box-shadow:0 1.5px 0 #8a6d12;cursor:pointer;}
.pkm-goalbtn svg{width:12px;height:14px;}
.pkm-wrap{position:relative;flex:none;}
.pkm-wrap .pkm-leaving{position:absolute;inset:0;z-index:6;pointer-events:none;box-shadow:none;transition:opacity .35s ease;}
.pkm-leaving .pkm-me,.pkm-leaving .pkm-tip,.pkm-leaving .pkm-gflag{visibility:hidden;}
.pkm-mv{position:relative;height:300px;border:2.5px solid #23435f;border-radius:9px;overflow:hidden;background:#3868c8;box-shadow:0 3px 0 #1a3247;touch-action:none;cursor:grab;}
.pkm-mv:active{cursor:grabbing;}
.pkm-mv:focus-visible{outline:3px solid #ffcf4a;outline-offset:-3px;}
.pkm-mv.pkm-fit{background:#edf3f8;border-color:#6b859a;box-shadow:none;}
.pkm-mv.pkm-fit:focus-visible{outline:2px solid #23435f;outline-offset:1px;}
.pkm-world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;background-image:var(--pkm-picture);background-size:100% 100%;image-rendering:pixelated;}
.pkm-roadblock{position:absolute;pointer-events:none;image-rendering:pixelated;}
.pkm-world svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;}
.pkm-me:is(.map-surf-pin-hidden,.pkm-travel-pin-hidden){visibility:hidden;}
.pkm-sinnoh-overlay{position:absolute;image-rendering:pixelated;pointer-events:none;}
.pkm-layer{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;will-change:transform;}
.pkm-pin{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;border:0;padding:0;background:none;cursor:pointer;width:26px;height:26px;}
.pkm-pin i{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:50%;width:12px;height:12px;border:2px dashed rgba(255,255,255,.9);background:rgba(35,67,95,.55);box-shadow:0 0 0 1.5px #23435f;}
.pkm-pin.vis i{width:10px;height:10px;border:2px solid #fff;background:#2f9a6e;}
.pkm-pin.minor{width:20px;height:20px;}
.pkm-pin.minor i{width:8px;height:8px;border-width:1.5px;}
.pkm-pin.rt i{border-radius:2px;}
.pkm-pin.dg i{border-radius:2px;transform:translate(-50%,-50%) rotate(45deg);}
.pkm-pin.sel i{width:16px;height:16px;border:2.5px solid #fff;background:#ffd84a;box-shadow:0 0 0 2.5px #d8434d,0 0 12px 4px rgba(216,67,77,.75);animation:pkm-glow .8s ease-in-out infinite alternate;}
@keyframes pkm-glow{to{box-shadow:0 0 0 2.5px #d8434d,0 0 4px 1px rgba(216,67,77,.45);}}
.pkm-me{position:absolute;left:0;top:0;width:26px;height:32px;pointer-events:none;z-index:3;}
.pkm-me[type=button]{background:none;border:0;padding:0;}
.pkm-me[type=button]:enabled{pointer-events:auto;cursor:pointer;}
.pkm-me[type=button]:focus-visible{outline:2px solid #ffcf4a;outline-offset:1px;}
.pkm-me svg{width:26px;height:32px;display:block;filter:drop-shadow(0 2px 0 rgba(0,0,0,.35));}
.pkm-me::after{content:"";position:absolute;left:50%;top:88%;width:26px;height:10px;margin-left:-13px;margin-top:-5px;border-radius:50%;border:2px solid #fff;animation:pkm-ping 1.4s ease-out infinite;z-index:-1;}
@keyframes pkm-ping{from{transform:scale(.4);opacity:1;}to{transform:scale(1.6);opacity:0;}}
.pkm-me.out svg{transform-origin:50% 100%;animation:pkm-out .32s ease-in forwards;}
.pkm-me.in svg{transform-origin:50% 100%;animation:pkm-in .38s ease-out;}
@keyframes pkm-out{60%{transform:scale(.35,1.8);opacity:.9;filter:brightness(2);}100%{transform:scale(0,2.4);opacity:0;}}
@keyframes pkm-in{0%{transform:scale(0,2.4);opacity:0;filter:brightness(2);}55%{transform:scale(1.2,.8);opacity:1;}100%{transform:none;}}
.pkm-gflag{position:absolute;left:0;top:0;width:20px;height:24px;transform:translate(-3px,-100%);pointer-events:none;z-index:2;filter:drop-shadow(0 2px 0 rgba(0,0,0,.35));}
.pkm-gflag svg{width:20px;height:24px;display:block;}
.pkm-tip{position:absolute;transform:translate(calc(-50% + var(--dx,0px)),calc(-100% - 14px));padding:2px 7px 3px;border:2px solid #23435f;border-radius:6px;background:#fff;color:#14304a;font-size:12px;white-space:nowrap;pointer-events:none;z-index:4;box-shadow:0 2px 0 #1a3247;}
.pkm-tip.below{transform:translate(calc(-50% + var(--dx,0px)),14px);}
.pkm-area{position:absolute;left:0;top:0;color:#fff;font-family:"${NAME_FONT}",${FONT};line-height:1;white-space:nowrap;pointer-events:none;z-index:1;text-shadow:1px 0 #1a2b40,-1px 0 #1a2b40,0 1px #1a2b40,0 -1px #1a2b40,1px 1px #1a2b40,-1px -1px #1a2b40,1px -1px #1a2b40,-1px 1px #1a2b40,0 2px #1a2b40;}
.pkm-lbl{position:absolute;left:0;top:0;padding:2px 6px;border:2px solid #23435f;border-radius:6px;background:#fff;color:#14304a;font:12px/1 "${NAME_FONT}",${FONT};white-space:nowrap;pointer-events:none;z-index:2;box-shadow:0 2px 0 #1a3247;transition:opacity .25s;}
.pkm-lbl.pkm-astern{opacity:.12;}
.pkm-ctl{position:absolute;right:6px;top:6px;display:flex;flex-direction:column;gap:4px;z-index:5;}
.pkm-ibtn{display:flex;align-items:center;justify-content:center;flex:none;width:26px;height:24px;padding:0;border:1.5px solid #789db7;border-radius:6px;background:#fff;color:#23435f;box-shadow:0 1.5px 0 #466c87;cursor:pointer;font-size:15px;line-height:1;}
.pkm-ibtn svg{width:14px;height:14px;}
.pkm-ibtn:disabled{cursor:default;opacity:.5;}
.pkm-legend{position:absolute;left:6px;bottom:6px;display:flex;gap:6px;padding:3px 7px;border-radius:6px;background:rgba(255,255,255,.92);border:1.5px solid #789db7;font-size:10.5px;color:#14304a;z-index:5;}
.pkm-legend span{display:inline-flex;align-items:center;gap:3px;}
.pkm-legend i{display:inline-block;width:8px;height:8px;border-radius:50%;}
.pkm-wrap.open .pkm-ctl{visibility:hidden;}
.pkm-menu{position:absolute;top:8px;right:8px;width:min(48%,196px);max-height:calc(100% - 16px);z-index:10;display:flex;}
.pkm-menu.left{right:auto;left:8px;}
.pkm-win{display:flex;flex-direction:column;min-height:0;width:100%;padding:6px 7px 5px;border:2.5px solid #23435f;border-radius:9px;background:#fff;box-shadow:0 4px 0 #1a3247,0 8px 18px rgba(20,40,70,.35);}
.pkm-whead{display:flex;align-items:center;gap:4px;}
.pkm-whead .pkm-ibtn{width:22px;height:20px;}
.pkm-wt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px;color:#14304a;}
.pkm-wsub{font-size:11.5px;color:#5d7486;}
.pkm-opts{display:flex;flex-direction:column;margin-top:5px;padding-top:4px;border-top:1.5px solid #dbe5ec;min-height:0;overflow-y:auto;}
.pkm-opt{position:relative;display:block;width:100%;padding:4px 6px 4px 15px;border:0;border-radius:6px;background:transparent;color:#14304a;font-size:13px;text-align:left;cursor:pointer;}
.pkm-opt small{display:block;font-size:11px;color:#5d7486;line-height:1.4;word-break:keep-all;overflow-wrap:anywhere;}
.pkm-opt:hover,.pkm-opt:focus{background:#eef4f9;outline:none;}
.pkm-opt:focus::before{content:"";position:absolute;left:5px;top:9px;border:4px solid transparent;border-left:6px solid #d8434d;}
.pkm-optnote{padding:4px 6px;font-size:12px;color:#a32634;}
.pkm-else{height:300px;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:14px;border:2.5px dashed #789db7;border-radius:9px;background:#f4f9fc;color:#14304a;font-size:13px;text-align:center;}
.pkm-loadf{height:300px;display:flex;align-items:center;justify-content:center;padding:14px;border:2.5px solid #6b859a;border-radius:9px;background:#edf3f8;}
.pkm-loadf .pkm-win{width:min(100%,270px);align-items:center;gap:6px;padding:14px 14px 12px;text-align:center;}
.pkm-loadt{font-size:15px;color:#14304a;}
.pkm-loadn{font-size:12px;color:#14304a;}
.pkm-loads{max-width:250px;font-size:12px;line-height:1.5;color:#4b6274;word-break:keep-all;}
.pkm-bar{width:min(100%,220px);height:14px;margin:2px 0;border:2px solid #23435f;border-radius:7px;background:#fff;overflow:hidden;}
.pkm-bar i{display:block;height:100%;background:#2f7d5c;}
.pkm-loadb{min-width:96px;height:30px;margin-top:4px;padding:0 14px;border:1.5px solid #466c87;border-radius:6px;background:#fff;color:#14304a;font-size:13px;box-shadow:0 1.5px 0 #466c87;cursor:pointer;}
.pkm-loadb:focus-visible{outline:2px solid #23435f;outline-offset:2px;}
.pkm-ways{padding:7px 10px 6px;border:2.5px solid #23435f;border-radius:9px;background:#fff;box-shadow:0 3px 0 #1a3247;}
.pkm-kbd{display:flex;flex-wrap:wrap;align-items:center;gap:3px 6px;font-size:10.5px;color:#5d7486;line-height:1.6;}
.pkm-kbd kbd{display:inline-block;min-width:16px;padding:0 4px;border:1.5px solid #789db7;border-bottom-width:2.5px;border-radius:4px;background:#fff;color:#23435f;font:10.5px/1.35 ${FONT};text-align:center;}
.pkm-ibtn:focus-visible,.pkm-regbtn:focus-visible,.pkm-goalbtn:focus-visible{outline:2px solid #ffcf4a;outline-offset:1px;}
@media (pointer:coarse){.pkm-kbd{display:none;}}
@media (prefers-reduced-motion:reduce){.pkm-pin.sel i,.pkm-me::after,.pkm-me.out svg,.pkm-me.in svg{animation:none;}}
`;

const MAPS_IN = { state: { step: 'done', got: 0, all: 0 }, start: () => {}, onChange: () => () => {} };

// maps: the download (createMapFiles of plugin/battle/map-files.js)
export function createMapWindow({ document = globalThis.document, maps = MAPS_IN, show = async () => {}, hide = async () => {}, move = () => {}, slide = async () => {}, leave = async () => {}, leaveMs = 200, saveZoom = async () => {} } = {}) {
  const win = document.defaultView;
  const REDUCE = win.matchMedia('(prefers-reduced-motion: reduce)');
  let root = null, body = null, data = null, shownNow = false, slot = null, covered = false;
  const S = { view: null, sel: null, menu: null, menuSide: 'right', regMenu: false, trip: null, departure: null, lying: null, busy: false, run: 0, focusMap: false, zi: 2 };
  // the arrow keys' remembered hops hold only while the selection keeps moving by arrows: every other change of the
  // selection or of where you stand drops them (pin click, menu closed, goal, exits, the pier first, a new position)
  const resetHops = () => { S.hops = null; };
  const views = {};
  let viewsOf = 0;                                    // the maps those views were built from
  // A map's picture is an address of some 0.3 MB of text, and the browser goes through that text again in every frame
  // the map moves. A short address of the same picture takes its place as soon as that is decoded; until then, and
  // should it fail, the long one stays.
  const shortened = new Map();                        // long address -> promise of { url, image }; the image keeps it decoded
  async function shorten(long) {
    const url = win.URL.createObjectURL(new win.Blob([Uint8Array.from(win.atob(long.slice(long.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: 'image/png' }));
    const image = new win.Image();
    image.src = url;
    try { await image.decode(); } catch (error) { win.URL.revokeObjectURL(url); throw error; }
    return { url, image };
  }
  function shortAddress(long) {
    if (!shortened.has(long)) shortened.set(long, shorten(long));
    return shortened.get(long);
  }
  function dropShortened() {
    for (const made of shortened.values()) made.then(({ url }) => win.URL.revokeObjectURL(url), () => {});
    shortened.clear();
  }
  // the town name tags are measured, so they are laid out again once their font is in
  const fontsIn = () => { for (const v of Object.values(views)) v.relayout(); };
  import('embedded:fonts')
    .then(({ FONTS }) => {
      const face = new win.FontFace(NAME_FONT, Uint8Array.from(win.atob(FONTS[SHEET_FONT]), c => c.charCodeAt(0)));
      document.fonts.add(face);
      return face.load();
    })
    .then(fontsIn, error => console.warn('[poke-battle] 지도 이름표 글꼴을 올리지 못함 — 대체 글꼴로', error));

  // ---------------------------------------------------------------- what the data says
  const mapsHere = () => mapsLoaded > 0 && data.now.maps === mapsLoaded;
  const lang = () => (data.lang === 'ko' ? 'ko' : 'en');
  const chatLang = () => (data.chatLang === 'ko' ? 'ko' : 'en');
  const t = () => mapText(lang()), w = () => WORDS[lang()];
  const era = () => data.now.mapEra ?? data.now.era, G = () => eraGraph(era());
  const roadCache = new Map();                         // era -> the places joined by a road, for the arrow keys
  // The ships and boats a ride moved: they lie where it left them while the player stays where it ended
  const lying = () => { if (S.lying && S.lying.at !== here() && !S.busy) S.lying = null; return S.lying?.at === here() ? S.lying : undefined; };
  const roadsOf = () => roadCache.get(era()) ?? roadCache.set(era(), roadNeighbours(G().adj, id => !pinned(id))).get(era());
  const trip = () => (S.trip && S.trip.key === data.now.key && G().all.has(S.trip.to) ? S.trip : null);
  const here = () => trip()?.to ?? data.now.here?.id ?? null;
  const hereRegion = () => (trip() ? homeMap(trip().to, G(), S.view ?? data.now.here?.region) : data.now.here?.region ?? null);
  const visited = () => { const v = new Set(data.now.visited); if (trip() && hereRegion() !== 'sinnoh') v.add(trip().to); return v; };
  const nowFor = () => (trip() ? { ...data.now, here: { id: here(), region: hereRegion() }, before: data.now.here?.id ?? null, visited: [...visited()] } : data.now);
  const nameOf = (id, lg = lang()) => placeName(id, lg, era());
  const regName = (id, lg = lang()) => REGIONS.find(r => r.id === id)[lg === 'ko' ? 'ko' : 'en'];
  const at = (id, m) => PLACES[id].at[m];
  const regionChoices = () => REGIONS.filter(r => mapShown(r.id, data.now, data.state));
  const shownRegion = () => (regionChoices().some(r => r.id === S.view) ? S.view : hereRegion() ?? startRegion(data.now));
  const seviiFerries = () => data.locked || S.busy ? []
    : seviiBoatOffers(data.now, data.state, lang(), chatLang()).filter(x => x.at === here());
  const localRides = () => [...seviiFerries(), ...(data.locked || S.busy || !data.sendRide ? []
    : rideOffers(data.now, data.state, lang(), chatLang()).filter(x => x.at === here()))];
  const hasMap = region => MAP_REGIONS.includes(region);
  const campingFor = to => !data.locked && !trip() && data.sendCamping ? campingOptions(data.now, data.state, to) : [];
  const tripPathTo = to => (here() ? pathTo(data.now, here(), to, data.state) : null);
  function waysFor(to) {
    const args = { now: nowFor(), state: data.state, to, monName: data.monName };
    const shown = waysTo({ ...args, lang: lang() }), said = waysTo({ ...args, lang: chatLang() });
    // a ride from where you stand that lands at the chosen place
    const rides = localRides().filter(x => x.to[1] === to).map(x => ({ ...x, id: x.mode === 'cable_car' ? 'cable_car' : 'boat', label: x.how, info: x.text }));
    // or one from a stop further on, when no way leads there on foot
    const first = rides.length || shown.some(way => way.path) ? [] : pierToward(to);
    return [...shown.map((way, i) => ({ ...way, line: said[i]?.line ?? way.line })), ...rides, ...first];
  }
  // what the menu of the place you stand at offers besides its rides: Sinnoh's cave and inn, and the way out of the Entralink
  function localWays() {
    const cur = here();
    if (data.locked || !cur) return [];
    if (hereRegion() === 'unova') {
      const back = nowFor().before, way = cur === 'unova_entralink' && back && waysFor(back).find(x => x.id === 'c_gear');
      return way ? [{ ...way, to: back, label: lang() === 'ko' ? `${ro(nameOf(back))} 돌아가기` : `Return to ${nameOf(back)}` }] : [];
    }
    if (hereRegion() !== 'sinnoh') return [];
    const cave = nameOf('turnback_cave'), targets = {
      sendoff_spring: [['_turnback_mouth', `${cave} 문 앞으로 이동`, 'Approach Turnback Cave']],
      _turnback_mouth: [['turnback_cave', `${cave} 입장 요청`, 'Enter Turnback Cave'],
        ['sendoff_spring', '샘 남쪽으로 돌아가기', 'Return to Sendoff Spring']],
      turnback_cave: [['_turnback_mouth', '동굴에서 나가기', 'Leave the cave']],
      canalave: [['newmoon_island', '항구 숙소에 들어가기', 'Enter the Harbor Inn']],
      newmoon_island: [['canalave', '항구 숙소에서 깨어나기', 'Wake up at the Harbor Inn']],
    };
    return (targets[cur] ?? []).flatMap(([to, ko, en]) => {
      const way = waysFor(to).find(w => cur === 'canalave' || cur === 'newmoon_island'
        ? ['newmoon_dream', 'newmoon_wake'].includes(w.id) : w.id === 'walk');
      return way ? [{ ...way, to, label: lang() === 'ko' ? ko : en }] : [];
    });
  }
  // no boat from here, but one from a pier you can walk to: name that pier, and choosing it heads there first; arriving
  // there opens its boarding menu (S.departure), the way the border-map exits already work
  function pierToward(to) {
    const cur = here(), rides = !['kanto', 'johto', 'sevii'].includes(hereRegion());
    const [piers, offers] = rides ? [rideStops(era()).filter(([region]) => region === hereRegion()), rideOffers] : [SEVII_PIERS, seviiBoatOffers];
    if (!cur || cur === to || trip() || data.locked || S.busy) return [];
    let best = null;
    for (const [region, at] of piers) {
      if (at === cur || !G().all.has(at)) continue;
      const path = pathTo(data.now, cur, at, data.state);
      if (!path || (best && path.len >= best.len)) continue;
      const offer = offers({ ...data.now, here: { id: at, region } }, data.state, lang(), chatLang()).find(x => x.to[1] === to);
      if (offer) best = { at, len: path.len, offer };
    }
    const goFirst = ({ at, offer }) => [{ id: 'boat-first', firstGo: at, label: offer.how, info: `${offer.text}${w().firstGo(nameOf(at))}` }];
    if (best || !rides) return best ? goFirst(best) : [];
    // no ride stops at that place and no road leads there, whatever the party can do (another island of Alola): the first
    // ride on the way, from here or from the stop it leaves at
    if (joinedTo(data.now, cur, () => true).has(to)) return [];
    const judge = travelJudge(data.now, data.state), near = new Map(), walk = id => near.get(id) ?? near.set(id, joinedTo(data.now, id, judge)).get(id);
    const offer = rideToward(data.now, data.state, to, { walk, far: id => pathTo(data.now, cur, id, data.state)?.len ?? 0, lang: lang(), chatLang: chatLang() });
    return !offer ? [] : offer.at === cur ? [{ ...offer, id: 'boat', label: offer.how, info: offer.text }] : goFirst({ at: offer.at, offer });
  }
  // the journey guide is chat text: the place it names (longest name found, in any language) gets the flag
  function goalOf() {
    const text = data.guide?.text;
    if (!text) return null;
    let best = null, len = 0;
    for (const id of G().all) if (pinned(id)) for (const nm of Object.values(PLACES[id].base ?? PLACES[id].names)) {
      const core = nm.replace(/[（(].+[)）]$/, '').trim();
      if (core.length > len && text.includes(core)) { best = id; len = core.length; }
    }
    return best;
  }
  function exitsTo(target) {
    const out = [], cur = hereRegion();
    if (!cur || cur === target || cur === 'sinnoh' || target === 'sinnoh') return out;
    if (cur === 'sevii' || target === 'sevii') return seviiFerries().filter(x => x.to[0] === target);
    // Paldea, Kitakami and Blueberry Academy: the planes, listed from everywhere, boarded where they stop
    const planes = trip() || data.locked || S.busy ? [] : rideStops(era()).filter(([region]) => region === cur)
      .flatMap(([region, id]) => rideOffers({ ...data.now, here: { id, region } }, data.state, lang(), chatLang()).filter(x => x.to[0] === target));
    if (planes.length) return planes;
    const land = LAND[target], exits = exitsNow(data.now, data.state);
    const path = land && pathTo(data.now, land.at, land.to, data.state);
    if (path) out.push({ at: land.at, to: land.to, path, how: w().how.land, line: EXIT_LINE[`${cur}>${target}:land`]?.[chatLang()] });
    for (const x of exits) if (x.from === cur && x.to[0] === target && EXIT_LINE[`${x.from}>${target}:${x.how}`])
      out.push({ at: x.at, how: w().how[x.how], line: EXIT_LINE[`${x.from}>${target}:${x.how}`][chatLang()] });
    if (!out.length) for (const x of exits) if (x.from === cur && x.to[0] === '*')
      out.push({ at: x.at, how: w().how[x.how], line: EXIT_LINE['*'][chatLang()](regName(target, chatLang())) });
    return out.filter(x => x.line);
  }
  function localExits() {
    const cur = hereRegion(), target = OTHER_BORDER_MAP[cur];
    if (data.locked || S.busy) return [];
    return [...(target ? exitsTo(target).filter(x => x.at === here()) : []), ...localRides()];
  }
  // boats from here by service: a service with several destinations (the Seagallop Ferry) is one row of the place menu
  // that opens its destinations inside the same menu window
  function boatGroups() {
    const by = new Map();
    for (const x of localExits()) if (x.service) by.set(x.service, [...(by.get(x.service) ?? []), x]);
    return by;
  }
  function placeBoarding() {
    const groups = boatGroups(), done = new Set();
    return localExits().map((x, i) => {
      if (!x.service || groups.get(x.service).length < 2) return exitButton(x, 'local-exit', i);
      if (done.has(x.service)) return '';
      done.add(x.service);
      return `<button type="button" class="pkm-opt" data-boat="${esc(x.service)}">${esc(x.how)}<small>${esc(w().boatMany(groups.get(x.service).length))}</small></button>`;
    }).join('');
  }

  // ---------------------------------------------------------------- one map view per region (built once, kept)
  function mapView(region) {
    const { w: MW, h: MH, edge: EDGE } = MAPS[region];
    const borderMap = Object.hasOwn(OTHER_BORDER_MAP, region);
    const canBoard = borderMap || region === 'sevii' || region === 'sinnoh' || rideStops(era()).some(([stop]) => stop === region);
    const host = document.createElement('div');
    host.className = 'pkm-mv';
    host.tabIndex = 0;
    host.setAttribute('role', 'application');
    host.innerHTML = `<div class="pkm-world" style="width:${MW}px;height:${MH}px"><svg viewBox="0 0 ${MW} ${MH}"></svg></div><div class="pkm-layer"></div>`
      + '<div class="pkm-ctl"><button type="button" class="pkm-ibtn" data-z="1">+</button><button type="button" class="pkm-ibtn" data-z="-1">−</button><button type="button" class="pkm-ibtn" data-z="0">⌖</button></div><div class="pkm-legend"></div>';
    const world = host.querySelector('.pkm-world'), svg = host.querySelector('svg'), layer = host.querySelector('.pkm-layer'), legend = host.querySelector('.pkm-legend');
    // where each roadblock is drawn comes from the map data; which Pokémon from the story's roadblock list
    const roadblockArt = roadblocksOn(region).filter(block => MAP_ROADBLOCKS[block.id]).map(block => {
      const { id } = block;
      const image = document.createElement('img');
      image.className = 'pkm-roadblock';
      image.dataset.roadblock = id;
      image.alt = '';
      image.src = MAP_ART.roadblocks[MAP_ROADBLOCKS[id].species] ?? '';
      image.width = block.size[0];
      image.height = block.size[1];
      image.style.left = `${block.at[0]}px`;
      image.style.top = `${block.at[1]}px`;
      image.hidden = true;
      world.appendChild(image);
      return { id, variant: block.variant, image };
    });
    const ids = Object.keys(PLACES).filter(id => at(id, region) && pinned(id)), pinEl = {};
    for (const id of ids) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.id = id; b.tabIndex = -1; b.innerHTML = '<i></i>';
      layer.appendChild(b); pinEl[id] = b;
    }
    const areaNames = areasOn(region).map(area => {
      const el = document.createElement('div'); el.className = 'pkm-area'; el.hidden = true; el.setAttribute('aria-hidden', 'true'); layer.appendChild(el);
      return { ...area, el };
    });
    const names = namesDrawn(region) ? ids.filter(id => kindOf(id) === 'town' && PLACES[id].labels?.[region]).map(id => {
      const el = document.createElement('div'); el.className = 'pkm-lbl'; el.hidden = true; el.setAttribute('aria-hidden', 'true'); layer.appendChild(el);
      return { id, el };
    }) : [];
    const flag = document.createElement('div'); flag.className = 'pkm-gflag'; flag.innerHTML = ICON.flag; layer.appendChild(flag);
    const me = document.createElement(canBoard ? 'button' : 'div');
    if (canBoard) { me.type = 'button'; me.disabled = true; }
    me.className = 'pkm-me'; me.innerHTML = ICON.me; layer.appendChild(me);
    const tip = document.createElement('div'); tip.className = 'pkm-tip'; tip.hidden = true; layer.appendChild(tip);

    const v = { cx: MW / 2, cy: MH / 2, me: null, pin: null, zoom: null };     // me: where you are on a trip; pin: where the pin stands meanwhile, if not there; zoom: a ride's own
    let vw = 0, vh = 0, laidZ = -1, queued = false, panning = 0, drawnKey = null, picture = null;
    const onMap = id => G().on[region].has(id);
    const herePt = () => (here() && onMap(here()) ? at(here(), region) : null);
    const chosenZoom = () => (S.zi === 0 ? Math.min(vw / (MW - 2 * EDGE), vh / (MH - 2 * EDGE)) || 0.3 : ZOOMS[S.zi]);
    const zoom = () => v.zoom ?? chosenZoom(), whole = () => S.zi === 0 && v.zoom === null;
    const camX = (x, z) => onPicture(x, vw / 2 / z, MW, EDGE), camY = (y, z) => onPicture(y, vh / 2 / z, MH, EDGE);
    function clamp(z) { v.cx = camX(v.cx, z); v.cy = camY(v.cy, z); }
    let tipW = 0, tipH = 0, tipBelow = false, tipDx = 0, tipOut = false;
    function placeTip(z) {
      tip.hidden = !S.sel || !onMap(S.sel) || kindOf(S.sel) === 'town';                 // towns show their name already (tag or picture)
      if (tip.hidden) return;
      const [x, y] = at(S.sel, region);
      if (tip.textContent !== nameOf(S.sel)) { tip.textContent = nameOf(S.sel); tipW = tipH = 0; }
      tip.style.left = `${x * z}px`; tip.style.top = `${y * z}px`;
    }
    // While the camera glides to a new choice (arrow keys), the tag keeps the side it will have when the camera stops,
    // and stays out of sight until its pin is in view: else it shows alone over empty map and flips on the way.
    function fitTip(z, tx, ty) {
      if (tip.hidden || !S.sel || !onMap(S.sel)) return;
      if (!tipW) { tipW = tip.offsetWidth; tipH = tip.offsetHeight; }
      const [x, y] = at(S.sel, region), sx = x * z + tx, sy = y * z + ty;
      const out = sx < 0 || sx > vw || sy < 0 || sy > vh;
      if (out !== tipOut) { tipOut = out; tip.style.visibility = out ? 'hidden' : ''; }
      let fx = sx, fy = sy;
      if (v.goal && v.goal.id === panning) { fx = (x - camX(v.goal.x, z)) * z + vw / 2; fy = (y - camY(v.goal.y, z)) * z + vh / 2; }
      const below = fy - 14 - tipH < 4;
      const dx = Math.round(Math.max(0, 4 - (fx - tipW / 2)) + Math.min(0, vw - 4 - (fx + tipW / 2)));
      if (below !== tipBelow) { tipBelow = below; tip.classList.toggle('below', below); }
      if (dx !== tipDx) { tipDx = dx; tip.style.setProperty('--dx', `${dx}px`); }
    }
    function placeFlag(z) {
      const g = goalOf();
      flag.hidden = !g || g === here() || !onMap(g);
      if (!flag.hidden) { const [x, y] = at(g, region); flag.style.left = `${x * z}px`; flag.style.top = `${y * z}px`; }
    }
    // Town name tags at this zoom, in layer pixels: the side the map data gives first, then the others; a tag must not cover
    // another or leave the map. Kept while dragging (the layer moves, the tags do not). The whole map does not move, so
    // there a spot under the zoom buttons or the legend comes last.
    const SIDE_STEP = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0], NE: [1, -1], NW: [-1, -1], SE: [1, 1], SW: [-1, 1] };
    let namesHere, tagSpots = [];                         // where you stood when the tags were placed, and where they are
    function placeNames(z) {
      const taken = [], gap = 14, min = EDGE * z + 2, maxX = (MW - EDGE) * z - 2, maxY = (MH - EDGE) * z - 2;
      // the "you are here" marker is drawn over the tags, so the tags keep clear of it
      namesHere = here();
      const hp = herePt();
      if (hp) taken.push({ x: hp[0] * z - 13, y: hp[1] * z - 29, w: 26, h: 33 });
      // area names first, written on the map in their box from the map data and scaled with it; the town tags step around them.
      // They show only when looking from afar (0.58 and below, the fitted view included).
      for (const area of areaNames) {
        area.el.hidden = area.variant !== variantOn(region, era()) || z > AREA_MAX_ZOOM + 1e-9;
        if (area.el.hidden) continue;
        const { box } = area.labels[lang()] ?? area.labels.ko;
        area.el.style.fontSize = `${Math.max(6, Math.round(box[3] * z * 0.7))}px`;
        const w = area.el.offsetWidth, h = area.el.offsetHeight;
        const x = Math.round((box[0] + box[2] / 2) * z - w / 2), y = Math.round((box[1] + box[3] / 2) * z - h / 2);
        area.el.style.transform = `translate(${x}px,${y}px)`;
        taken.push({ x, y, w, h });
      }
      const controls = !whole() ? [] : [host.querySelector('.pkm-ctl'), legend].map(({ offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h }) => ({ x: x - vw / 2 + v.cx * z, y: y - vh / 2 + v.cy * z, w, h }));
      const under = spot => controls.some(c => spot.x < c.x + c.w && c.x < spot.x + spot.w && spot.y < c.y + c.h && c.y < spot.y + spot.h);
      const tags = names.filter(({ id, el }) => { el.hidden = !onMap(id); return !el.hidden; }).map(({ id, el }) => {
        const w = el.offsetWidth, h = el.offsetHeight, [x0, y0] = at(id, region), px = x0 * z, py = y0 * z;
        const spots = [...new Set([labelSide(id, region, lang()) ?? 'N', 'N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW'])].map(side => {
          const [dx, dy] = SIDE_STEP[side] ?? SIDE_STEP.N;
          return { w, h, x: Math.round(dx === 0 ? px - w / 2 : dx > 0 ? px + gap : px - gap - w),
            y: Math.round(dy === 0 ? py - h / 2 : dy > 0 ? py + gap - 4 : py - gap - h + 4) };
        });
        // the card above the map names the place you are at, so its tag is the first to go
        return { el, last: id === namesHere, spots: spots.filter(({ x, y }) => x >= min && y >= min && x + w <= maxX && y + h <= maxY).sort((a, b) => under(a) - under(b)) };
      });
      const shown = placeTags(tags, taken);
      tagSpots = [...shown].map(([{ el }, spot]) => ({ el, ...spot }));
      for (const tag of tags) {
        const spot = shown.get(tag);
        tag.el.hidden = !spot;
        if (spot) tag.el.style.transform = `translate(${spot.x}px,${spot.y}px)`;
      }
    }
    // a tag fades while a ferry passes under it or lies there: it covered half of the ship at Snowpoint's pier
    const clearOf = (ship, z) => { for (const { el, x, y, w, h } of tagSpots) el.classList.toggle('pkm-astern', !!ship && x < (ship[0] + 20) * z && x + w > (ship[0] - 20) * z && y < (ship[1] + 11) * z && y + h > (ship[1] - 11) * z); };
    function layout(z) {
      for (const id of ids) { const s = pinEl[id].style, [x, y] = at(id, region); s.left = `${x * z}px`; s.top = `${y * z}px`; }
      placeNames(z); placeTip(z); placeFlag(z); laidZ = z;
    }
    function frame() {
      queued = false;
      if (!vw) return;
      host.classList.toggle('pkm-fit', whole());       // the whole map: a light margin around it
      const z = zoom();
      clamp(z);
      if (z !== laidZ) layout(z);
      const tx = vw / 2 - v.cx * z, ty = vh / 2 - v.cy * z;
      world.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${z})`;
      layer.style.transform = `translate3d(${tx}px,${ty}px,0)`;
      fitTip(z, tx, ty);
      const p = v.pin ?? v.me ?? herePt();
      me.hidden = !p;
      if (p) me.style.transform = `translate3d(${p[0] * z}px,${p[1] * z}px,0) translate(-50%,-88%)`;
      flight.place(z, tx, ty);
    }
    const request = () => { if (!queued) { queued = true; win.requestAnimationFrame(frame); } };
    const sinnohOverlay = region === 'sinnoh' ? document.createElement('img') : null;
    if (sinnohOverlay) {
      sinnohOverlay.alt = '';
      sinnohOverlay.className = 'pkm-sinnoh-overlay';
      sinnohOverlay.hidden = true;
      world.insertBefore(sinnohOverlay, svg);
    }
    function preview() {
      const path = S.sel && !v.me && !S.busy ? tripPathTo(S.sel) : null;
      svg.innerHTML = path ? path.steps.flatMap(s => stepParts(s, region)).map(({ points, kind }) => {
        const water = kind === 'water' || kind === 'route224_road', ship = kind === 'ship';
        const cave = ['cave', 'underground', 'passage', 'route224_cave'].includes(kind);
        return `<polyline points="${points.map(p => p.join(',')).join(' ')}" fill="none" stroke="${ship ? '#eff9fd' : water ? '#7ff0ff' : cave ? '#c9a7ff' : '#ffd84a'}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" `
          + `stroke-dasharray="${water || cave || ship ? '4 12' : '16 8'}" opacity=".95">${REDUCE.matches ? '' : '<animate attributeName="stroke-dashoffset" from="48" to="0" dur="0.9s" repeatCount="indefinite"/>'}</polyline>`;
      }).join('') : '';
    }
    function relabel() {                                  // only when the language or the era changes
      host.setAttribute('aria-label', regName(region));
      const key = pictureKey(region, era());
      if (key !== picture) {
        picture = key;
        const url = pictureUrl(key), show = address => world.style.setProperty('--pkm-picture', address ? `url("${address}")` : 'none');
        show(url);
        if (url?.startsWith('data:image/png;base64,')) {
          const short = shortAddress(url);
          short.then(made => { if (picture === key && shortened.get(url) === short) show(made.url); }, error => console.warn('[poke-battle] 지도 그림의 짧은 주소를 쓰지 못함', error));
        }
      }
      for (const { id, el } of names) el.textContent = labelName(id, lang(), era());
      for (const area of areaNames) area.el.textContent = (area.labels[lang()] ?? area.labels.ko).text;
      laidZ = -1;                                         // the names' sizes changed with the language or the era
      const [a, b, c] = t().legend;
      legend.innerHTML = `<span><i style="background:#d8434d"></i>${esc(a)}</span><span><i style="background:#2f9a6e"></i>${esc(b)}</span><span><i style="background:rgba(35,67,95,.55);border:1px dashed #23435f"></i>${esc(c)}</span>`;
      for (const id of ids) { pinEl[id].title = nameOf(id); pinEl[id].setAttribute('aria-label', nameOf(id)); }
      host.querySelector('[data-z="1"]').title = t().zoomIn; host.querySelector('[data-z="-1"]').title = t().zoomOut; host.querySelector('[data-z="0"]').title = t().home;
      drawnKey = lang() + era();
    }
    function paint() {
      if (drawnKey !== lang() + era()) relabel();
      if (names.length && here() !== namesHere) laidZ = -1;   // the tags step aside from where you are now
      const judge = travelJudge(data.now, data.state);
      for (const block of roadblockArt) block.image.hidden = block.variant !== variantOn(region, era()) || judge(block.id) !== false;
      if (sinnohOverlay) {
        const flags = sinnohFlags(data.state);
        const overlay = sinnohOverlays(era()).find(o =>
          o.requires_all.every(flag => flags.has(flag)) && o.requires_none.every(flag => !flags.has(flag)));
        sinnohOverlay.hidden = !overlay;
        if (overlay) {
          sinnohOverlay.src = overlay.src;
          sinnohOverlay.style.left = `${overlay.box[0]}px`;
          sinnohOverlay.style.top = `${overlay.box[1]}px`;
        }
      }
      const seen = visited();
      if (canBoard) {
        me.disabled = !herePt() || !(localExits().length || localWays().length);
        if (herePt()) me.setAttribute('aria-label', `${nameOf(here())}${w().youAreHere}`);
      }
      for (const id of ids) {
        const el = pinEl[id], k = kindOf(id);
        el.className = `pkm-pin ${seen.has(id) ? 'vis' : 'unv'} ${k === 'route' ? 'rt' : k === 'town' ? 'tw' : 'dg'}${k !== 'town' ? ' minor' : ''}${S.sel === id ? ' sel' : ''}`;
        el.hidden = !onMap(id) || (id === here() && !v.me);
      }
      if (!film) vehicles.rest(here() && hereRegion() === region ? { pictures: { ...shipAt(era(), region, here()), ...lying()?.pictures } } : null);
      placeTip(zoom()); placeFlag(zoom()); preview();
    }
    const sync = () => {
      if (host.isConnected) { vw = host.clientWidth; vh = host.clientHeight; }
      paint(); request();
    };
    new win.ResizeObserver(([e]) => { vw = e.contentRect.width; vh = e.contentRect.height; laidZ = -1; request(); }).observe(host);

    function panTo(x, y, ms, done) {
      const id = ++panning, sx = v.cx, sy = v.cy, t0 = win.performance.now();
      if (REDUCE.matches) ms = 1;
      v.goal = { id, x, y };                             // the name tag is placed for this stop
      (function step() {
        if (id !== panning) return;
        const k = Math.min(1, (win.performance.now() - t0) / ms), e = 1 - Math.pow(1 - k, 3);
        v.cx = sx + (x - sx) * e; v.cy = sy + (y - sy) * e;
        if (k >= 1 && v.goal?.id === id) v.goal = null;
        frame();
        if (k < 1) win.requestAnimationFrame(step); else if (done) done();
      })();
    }
    const home = (done, instant) => {
      const p = herePt(), x = p ? p[0] : MW / 2, y = p ? p[1] - 40 : MH / 2;
      if (instant) { panning++; v.cx = x; v.cy = y; request(); if (done) done(); return; }
      panTo(x, y, 380, done);
    };
    const jump = (x, y) => { panning++; v.cx = x; v.cy = y; frame(); };
    // the place menu covers the right half: frame the chosen place (and you, if it fits) in the free half
    function focusOn(id, ms = 260) {
      if (!vw || !onMap(id)) return;
      v.zoom = null;
      const [ax, ay] = at(id, region);
      const b = herePt() ?? [ax, ay], room = vw * 0.5 - 34, tall = vh - 70;
      const fits = z => Math.abs(ax - b[0]) * z <= room && Math.abs(ay - b[1]) * z <= tall;
      if (!borderMap) {
        let zi = S.zi || 2;
        while (zi > 1 && !fits(ZOOMS[zi])) zi--;
        if (zi !== S.zi) { setZoom(zi); laidZ = -1; }
      }
      const z = zoom(), both = id !== here() && herePt() && fits(z);
      const mx = both ? (ax + b[0]) / 2 : ax, my = both ? (ay + b[1]) / 2 : ay;
      const off = (vw * 0.25 - 4) / z;
      let cx = camX(mx + off, z), side = 'right';
      if ((ax - cx) * z + vw / 2 > vw * 0.5 - 12) { cx = camX(mx - off, z); side = 'left'; }
      S.menuSide = side;
      body.querySelector('.pkm-menu')?.classList.toggle('left', side === 'left');
      panTo(cx, my, ms);
    }
    function stepSel(dx, dy) {                            // arrows: places joined by a road first (story/map-keys.mjs)
      const fromId = S.sel && onMap(S.sel) ? S.sel : here(), from = fromId && onMap(fromId) ? at(fromId, region) : [v.cx, v.cy];
      const nextRegion = OTHER_BORDER_MAP[region], nextPin = BORDER_PINS[region]?.[fromId];
      if (data.now.era === 'johto' && dy === 0 && dx === (region === 'kanto' ? -1 : 1) && nextPin
          && G().on[nextRegion].has(nextPin) && G().adj[fromId]?.some(step => step.to === nextPin)) {
        S.sel = nextPin; S.menu = null; S.focusMap = true; resetHops();
        switchBorderMap(nextRegion);
        return;
      }
      // the choice itself is pickArrow: a place joined by a road in that direction first, then the whole map; the hops
      // remembered on this map are only a help: the opposite arrow walks the same way back
      const hops = S.hops?.region === region && S.hops.list.at(-1)?.to === fromId ? S.hops.list : [];
      const last = hops.at(-1);
      let best = null;
      if (last && last.dx === -dx && last.dy === -dy && onMap(last.from)) { hops.pop(); best = last.from; }
      else {
        best = pickArrow({ pins: new Set(ids.filter(onMap)), pos: id => at(id, region), near: roadsOf(), from: fromId && onMap(fromId) ? fromId : null,
          at: from, dx, dy });
        if (best) hops.push({ from: fromId, to: best, dx, dy });
      }
      S.hops = { region, list: hops };
      if (!best) return;
      S.sel = best;
      if (S.menu) { S.menu = null; S.focusMap = true; render(); } else paint();
      focusOn(best);
    }
    function setZoom(zi) {
      const next = Math.max(0, Math.min(ZOOMS.length - 1, zi));
      v.zoom = null;
      if (next === S.zi) { request(); return; }
      S.zi = next;
      saveZoom(next).catch(() => {});
      request();
    }

    host.addEventListener('keydown', e => {
      if (S.busy) return;
      if (e.target === me && (e.key === 'Enter' || e.key === ' ')) return;
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (dir) {
        e.preventDefault();
        if (e.shiftKey) { panning++; const st = 70 / zoom(); v.cx += dir[0] * st; v.cy += dir[1] * st; request(); } else stepSel(...dir);
        return;
      }
      if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(S.zi + 1); return; }
      if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(S.zi - 1); return; }
      if (e.key === '0' || e.key === 'Home') { e.preventDefault(); if (!borderMap && S.zi === 0) setZoom(2); home(); return; }
      if (e.key === 'Enter' && S.sel) { e.preventDefault(); if (S.menu) focusMenu(); else { S.menu = 'place'; render(); } return; }
      if (e.key === 'Escape' && S.sel) { e.preventDefault(); escapeStep(); }
    });
    // drag: positions are taken on move, drawn once per animation frame
    let drag = null;
    host.addEventListener('pointerdown', e => {
      if (e.target.closest('.pkm-pin, .pkm-me:enabled, .pkm-ctl') || S.busy) return;
      panning++;
      drag = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy };
      host.setPointerCapture(e.pointerId);
    });
    host.addEventListener('pointermove', e => {
      if (!drag) return;
      const z = zoom();
      v.cx = drag.cx - (e.clientX - drag.x) / z; v.cy = drag.cy - (e.clientY - drag.y) / z; request();
    });
    const drop = () => { drag = null; };
    host.addEventListener('pointerup', drop);
    host.addEventListener('pointercancel', drop);
    // the wheel zooms while the pointer is over the map
    host.addEventListener('wheel', e => { e.preventDefault(); if (!S.busy) setZoom(S.zi + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    host.querySelector('.pkm-ctl').addEventListener('click', e => {
      const b = e.target.closest('[data-z]');
      if (!b) return;
      const d = Number(b.dataset.z);
      if (d === 0) { if (!borderMap && S.zi === 0) setZoom(2); home(); } else setZoom(S.zi + d);
    });
    if (canBoard) me.addEventListener('click', () => { if (!S.busy && (localExits().length || localWays().length)) openPlace(here()); });
    layer.addEventListener('click', e => {
      const b = e.target.closest('.pkm-pin');
      if (!b || S.busy) return;
      openPlace(b.dataset.id);
    });
    function openPlace(id) { S.sel = id; S.menu = 'place'; resetHops(); render(); focusOn(id); }

    // a trip on this map: walk = along the road at an even pace (map-walk.mjs), line = a boat's or plane's line without a
    // picture, fly = the region's Pokémon (map-fly.mjs; a map without one, or less motion: the pin in an arc), warp = beam
    // out and in
    const surf = createMapSurf(world, me, win, REDUCE);
    const flight = createMapFly(region, layer, me, win);
    const vehicles = createMapVehicles(world, svg, win);
    let film = null;                                      // the ride being shown
    const clearTravelVisual = () => { surf.reset(); flight.reset(); film = null; vehicles.reset(); clearOf(null); v.pin = null; me.classList.remove('pkm-travel-pin-hidden'); };
    // after a ride, back to the zoom you had
    function zoomBack() {
      const from = v.zoom, t0 = win.performance.now();
      let last = from;
      (function step() {
        if (film || v.zoom !== last) return;               // the next ride, or a zoom of your own
        const k = Math.min(1, (win.performance.now() - t0) / RIDE_ZOOM_MS);
        v.zoom = last = k < 1 ? from * (chosenZoom() / from) ** (1 - (1 - k) ** 3) : null;
        frame();
        if (k < 1) win.requestAnimationFrame(step);
      })();
    }
    // a ride with its ship, plane or train (map-vehicles.mjs); the camera glides along with it
    async function ride(geo, alive, stop, done) {
      film = geo.film;
      vehicles.rest(film.start);
      v.me = geo.from; paint(); frame();
      if (!REDUCE.matches) await vehicles.ready(film);
      if (film !== geo.film) return;                       // given up, or another trip has begun
      if (!alive()) return stop();
      const from = zoom(), closer = REDUCE.matches || from === RIDE_ZOOM ? 0 : RIDE_ZOOM_MS, t0 = win.performance.now() + closer, ms = film.ms;
      panning++;
      let last = t0 - closer;
      (function step() {
        if (film !== geo.film) return;
        if (!alive()) return stop();
        const now = win.performance.now(), t = REDUCE.matches ? ms : Math.min(ms, Math.max(0, now - t0)), seen = film.at(t), follow = REDUCE.matches ? 1 : 1 - Math.exp((last - now) / 160);
        last = now;
        if (closer) v.zoom = now < t0 ? from * (RIDE_ZOOM / from) ** (1 - ((t0 - now) / closer) ** 3) : RIDE_ZOOM;
        vehicles.show(film, seen);
        v.me = seen.pin ?? seen.eye;
        me.classList.toggle('pkm-travel-pin-hidden', !seen.pin);
        const z = zoom(), x = camX(seen.eye[0], z), y = camY(seen.eye[1] - 30, z);
        v.cx += (x - v.cx) * follow; v.cy += (y - v.cy) * follow;
        frame();
        clearOf(seen.ship, z);
        if (t < ms) { win.requestAnimationFrame(step); return; }
        clearTravelVisual(); v.me = null; done();
        if (!film && v.zoom !== null) zoomBack();
      })();
    }
    function fly({ from, to, entering }, alive, stop, done) {
      const duration = flyDuration(Math.hypot(to[0] - from[0], to[1] - from[1])), t0 = win.performance.now();
      if (!borderMap && S.zi > 1) { S.zi = 1; laidZ = -1; }
      flight.start({ from, to, entering, duration });
      v.me = v.pin = from; paint();
      (function step() {
        if (!alive()) return stop();
        const t = Math.min(duration, win.performance.now() - t0);
        v.me = flight.step(t);
        v.pin = t > duration / 2 ? to : from;                // the pin fades out where it stood and in where it will stand
        v.cx = v.me[0]; v.cy = v.me[1] - 40;                 // where the camera also rests before and after a trip
        frame();
        if (t < duration) { win.requestAnimationFrame(step); return; }
        flight.land(); v.me = v.pin = null; done();
      })();
    }
    function travel(kind, geo, alive, done) {
      clearTravelVisual();
      const stop = () => { clearTravelVisual(); v.me = v.zoom = null; me.classList.remove('out', 'in'); if (data) { paint(); frame(); } };
      if (kind === 'warp') {
        const quick = REDUCE.matches;
        me.classList.add('out');
        v.me = geo.from; paint(); frame();
        win.setTimeout(() => {
          if (!alive()) return stop();
          v.me = geo.to;
          panTo(geo.to[0], geo.to[1] - 40, quick ? 1 : 420, () => {
            if (!alive()) return stop();
            me.classList.replace('out', 'in');
            win.setTimeout(() => { me.classList.remove('in'); if (!alive()) return stop(); v.me = null; done(); }, quick ? 0 : 380);
          });
        }, quick ? 0 : 320);
        return;
      }
      if (kind === 'fly' && !REDUCE.matches && flyer(region)) return fly(geo, alive, stop, done);
      if (kind === 'ride') { void ride(geo, alive, stop, done); return; }
      let pts, dur;
      if (kind === 'fly') {
        const [fx, fy] = geo.from, [dx, dy] = geo.to;
        const mx = (fx + dx) / 2, my = (fy + dy) / 2 - Math.hypot(dx - fx, dy - fy) * 0.35;
        pts = Array.from({ length: 61 }, (_, i) => { const k = i / 60, u = 1 - k; return [u * u * fx + 2 * u * k * mx + k * k * dx, u * u * fy + 2 * u * k * my + k * k * dy]; });
        dur = 1300;
      } else { pts = geo.pts; dur = geo.ms; }
      const acc = [0];
      for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const total = acc[acc.length - 1] || 1, t0 = win.performance.now();
      if (REDUCE.matches) dur = 1;
      if (!borderMap && S.zi > 1) { S.zi = 1; laidZ = -1; }
      v.me = pts[0]; paint();
      const trail = [v.cx - pts[0][0], v.cy - pts[0][1] + 30];   // a ride before this one leaves the camera a little behind: it catches up
      let k = 1;
      const span = geo.span;
      const ease = kind === 'walk' ? x => walkPace(x, span?.dur ?? dur) : x => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
      (function step() {
        if (!alive()) return stop();
        const now = win.performance.now();
        const progress = span && REDUCE.matches ? 1 : Math.min(1, (now - (span?.t0 ?? t0)) / (span?.dur ?? dur));
        const walked = ease(progress) * (span?.total ?? total);
        const doneHere = progress === 1 || (span && walked >= span.to);
        const position = span
          ? Math.min(1, Math.max(0, (walked - span.from) / (span.to - span.from || 1))) * total : walked;
        while (k < pts.length - 1 && acc[k] < position) k++;
        const a = pts[k - 1], b = pts[k], f = (position - acc[k - 1]) / ((acc[k] - acc[k - 1]) || 1);
        v.me = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        const inPassage = ['route224_cave','passage'].includes(geo.kinds?.[k - 1]);
        me.classList.toggle('pkm-travel-pin-hidden', inPassage && !REDUCE.matches);
        const behind = REDUCE.matches ? 0 : Math.exp((t0 - now) / 160);
        v.cx = v.me[0] + trail[0] * behind; v.cy = v.me[1] - 30 + trail[1] * behind;
        if (geo.kinds) surf.frame(geo.kinds[k - 1], v.me, a, b, position, acc[k - 1], now);
        frame();
        if (!doneHere) win.requestAnimationFrame(step);
        else {
          if (geo.kinds) surf.finish(v.me, now);
          me.classList.remove('pkm-travel-pin-hidden');
          v.me = null;
          done();
        }
      })();
    }
    const reset = () => { panning++; clearTravelVisual(); v.me = v.zoom = null; me.classList.remove('out', 'in'); };
    return { host, sync, travel, home, focusOn, jump, reset, clearTravelVisual: () => { clearTravelVisual(); v.zoom = null; }, camera: () => [v.cx, v.cy], relayout: () => { laidZ = -1; request(); } };
  }
  const view = () => { const r = shownRegion(); return mapsHere() && hasMap(r) ? (views[r] ??= mapView(r)) : null; };
  function switchBorderMap(region, fade = false) {
    const from = shownRegion();
    if (from === region) return view();
    const previous = view();
    S.view = region;
    if (!previous || !hasMap(region)) { render(); return view(); }
    const [x, y] = previous.camera(), [ox, oy] = MAPS[from].off, [nx, ny] = MAPS[region].off;
    const ghost = fade && !REDUCE.matches ? previous.host.cloneNode(true) : null;
    render();
    const next = view();
    next.jump(x + ox - nx, y + oy - ny);
    if (ghost) {
      ghost.classList.add('pkm-leaving'); ghost.inert = true; ghost.setAttribute('aria-hidden', 'true');
      next.host.after(ghost);
      ghost.getBoundingClientRect();
      ghost.style.opacity = '0';
      win.setTimeout(() => ghost.remove(), 350);
    }
    return next;
  }

  // ---------------------------------------------------------------- before the maps are in
  const mb = bytes => (bytes / 1e6).toFixed(1);
  function loadPart() {
    const x = w().load, { step } = maps.state;
    const inner = step === 'fail'
      ? `<div class="pkm-loadt" role="alert">${esc(x.fail)}</div><div class="pkm-loads">${esc(x.check)}</div><button type="button" class="pkm-loadb" data-load-again>${esc(x.again)}</button>`
      : `<div class="pkm-loadt" role="status">${esc(x.wait)}</div><div class="pkm-bar" role="progressbar" aria-label="${esc(x.wait)}" aria-valuemin="0" aria-valuemax="100"><i></i></div>`
        + `<div class="pkm-loadn"></div><div class="pkm-loads">${x.once.map(esc).join('<br>')}</div>`;
    // looking in the device's store takes a moment: the frame alone, nothing is being downloaded yet
    return `<div class="pkm-loadf" data-step="${step}">${step === 'wait' || step === 'fail' ? `<div class="pkm-win">${inner}</div>` : ''}</div>`;
  }
  function loadProgress() {
    const bar = body.querySelector('.pkm-bar'), { got, all } = maps.state;
    if (!bar) return;
    const part = Math.round(100 * got / (all || 1));
    bar.firstElementChild.style.width = `${part}%`;
    bar.setAttribute('aria-valuenow', part);
    body.querySelector('.pkm-loadn').textContent = w().load.size(mb(got), mb(all));
  }
  let again = false;                                  // the button was pressed: it gets the focus back should it fail again
  maps.onChange(() => {
    if (!data || !root || mapsHere()) return;
    if (body.querySelector('.pkm-loadf')?.dataset.step !== maps.state.step) render(); else loadProgress();
    if (again && maps.state.step === 'fail') { again = false; body.querySelector('.pkm-loadb')?.focus({ preventScroll: true }); }
  });
  // Maps came in: what is shown was read with others, or with none. The panel reads the position again and calls update().
  onMaps(() => {
    if (!data || !root) return;
    S.run++; S.busy = false; S.going = null; S.trip = null; S.departure = null; S.lying = null; S.boardOnArrival = false; S.sel = null; S.menu = null; resetHops();
    render();
  });

  // ---------------------------------------------------------------- the rest of the page
  function locCard() {
    const ready = mapsHere(), cur = ready ? here() : null, g = ready ? goalOf() : null;
    const sub = !ready ? esc(w().load.where) : cur ? `${t().kind[kindOf(cur)]}${trip() && hereRegion() === 'sinnoh' ? (lang() === 'ko' ? ' · 임시 도착' : ' · Provisional arrival') : ''}${data.now.lastTown ? ` · ${esc(w().last(nameOf(data.now.lastTown)))}` : ''}` : esc(t().nowhere);
    const goalBtn = g && g !== cur ? `<button type="button" class="pkm-goalbtn" data-goal>${ICON.flag}${esc(nameOf(g))} ▸</button>` : '';
    const guide = data.guide;
    const clearName = esc(say(lang(), 'panel.travel.clear'));
    const clear = guide?.text && data.clearGuide
      ? `<button type="button" class="pkm-ibtn" data-guide-clear aria-label="${clearName}" title="${clearName}"${data.locked ? ' disabled' : ''}>${ICON.x}</button>` : '';
    const journeyText = guide?.text ?? say(lang(), guide ? 'panel.travel.none' : 'panel.travel.guideOff');
    const journey = `<div class="pkm-jrow"><span class="pkm-jlab">${esc(w().journey)}</span><div class="pkm-jtxt">${esc(journeyText)}${guide?.goal ? `<small>${esc(w().goal)}: ${esc(guide.goal)}</small>` : ''}</div>${goalBtn}${clear}</div>`;
    const regions = S.regMenu ? `<div class="pkm-regmenu" role="menu">${regionChoices().map(r => `<button type="button" role="menuitem" class="pkm-regrow" data-reg="${r.id}">`
      + `<small class="${hasMap(r.id) ? 'ok' : ''}">${esc(hasMap(r.id) ? w().mapOk : w().mapSoon)}</small>${esc(regName(r.id))}${r.id === hereRegion() ? esc(w().youAreHere) : ''}</button>`).join('')}</div>` : '';
    return `<div class="pkm-sec"><div class="pkm-locrow">${ICON.pin}<div><div class="pkm-locname">${cur ? esc(nameOf(cur)) : esc(!ready && data.now.said ? data.now.said : '—')}</div><div class="pkm-locsub">${sub}</div></div>`
      + `</div>${journey}</div>${regions}`;
  }
  function menuWin() {
    if (!S.sel || !S.menu) return '';
    const ways = waysFor(S.sel), seen = visited();
    const state = S.sel === here() ? t().here : seen.has(S.sel) ? t().seen : t().fresh;
    const close = `<button type="button" class="pkm-ibtn" data-act="close" aria-label="${esc(t().close)}" title="${esc(t().close)}">${ICON.x}</button>`;
    const why = () => `<div class="pkm-optnote">${esc(whyNot({ now: nowFor(), state: data.state, lang: lang(), to: S.sel }))}</div>`;
    if (S.menu === 'place') {
      const camping = campingFor(S.sel).map(action => {
        const [label, info] = w().camping[action];
        return `<button type="button" class="pkm-opt" data-camping="${action}">${esc(label)}<small>${esc(info)}</small></button>`;
      }).join('');
      const move = ways.length && !data.locked ? `<button type="button" class="pkm-opt" data-act="move">${esc(t().move)}</button>` : '';
      const boarding = S.sel === here() ? placeBoarding() + localWays().map((way, i) =>
        `<button type="button" class="pkm-opt" data-local-way="${i}">${esc(way.label)}</button>`).join('') : '';
      const go = move + camping + boarding || why();
      return `<div class="pkm-win"><div class="pkm-whead"><div class="pkm-wt">${esc(nameOf(S.sel))}</div>${close}</div><div class="pkm-wsub">${esc(t().kind[kindOf(S.sel)])} · ${esc(state)}</div><div class="pkm-opts">${go}</div></div>`;
    }
    const back = `<button type="button" class="pkm-ibtn" data-act="back" aria-label="${esc(t().back)}" title="${esc(t().back)}">${ICON.back}</button>`;
    if (S.menu === 'boat') {
      const trips = S.sel === here() ? boatGroups().get(S.boat) ?? [] : [];
      return `<div class="pkm-win"><div class="pkm-whead">${back}<div class="pkm-wt">${esc(trips[0]?.how ?? nameOf(S.sel))}</div>${close}</div><div class="pkm-wsub">${esc(w().boatPick)}</div><div class="pkm-opts">${trips.length
        ? trips.map((x, i) => `<button type="button" class="pkm-opt" data-boat-to="${i}">${esc(nameOf(x.to[1]))}</button>`).join('') : why()}</div></div>`;
    }
    return `<div class="pkm-win"><div class="pkm-whead">${back}<div class="pkm-wt">${esc(t().moveTo(nameOf(S.sel)))}</div>${close}</div><div class="pkm-opts">${ways.length
      ? ways.map((way, i) => `<button type="button" class="pkm-opt" data-way="${i}">${esc(way.label)}<small>${esc(way.info)}</small></button>`).join('') : why()}</div></div>`;
  }
  function exitButton(x, action, i) {
    return `<button type="button" class="pkm-opt" data-${action}="${i}">${esc(x.how)}<small>${esc(x.text ?? x.line)}${here() === x.at ? '' : esc(w().firstGo(nameOf(x.at)))}</small></button>`;
  }
  function waysList() {
    const target = shownRegion(), rows = exitsTo(target);
    if (!hereRegion() || hereRegion() === target) return '';
    const list = rows.map((x, i) => exitButton(x, 'exit', i)).join('');
    return `<div class="pkm-ways"><div class="pkm-wt">${esc(w().waysTo(regName(target)))}</div><div class="pkm-opts">${list || `<div class="pkm-optnote">${esc(t().why.none)}</div>`}</div></div>`;
  }
  let toldRegion = null, heard = () => {};
  function render() {
    if (!data || !root) return;
    if (toldRegion !== shownRegion()) { const first = toldRegion === null; toldRegion = shownRegion(); if (!first) heard(); }
    const region = shownRegion(), kbd = `<div class="pkm-kbd">${w().kbd}</div>`;
    const mapPart = !mapsHere() ? loadPart() : hasMap(region)
      ? `<div class="pkm-wrap${S.menu ? ' open' : ''}"><div class="pkm-slot"></div>${S.menu ? `<div class="pkm-menu${S.menuSide === 'left' ? ' left' : ''}">${menuWin()}</div>` : ''}</div>`
      : `<div class="pkm-else">${esc(w().soon(regName(region)))}</div>`;
    const keepMapFocus = document.activeElement?.classList.contains('pkm-mv');
    body.innerHTML = `${locCard()}${mapPart}${mapsHere() ? waysList() : ''}${mapsHere() && hasMap(region) ? kbd : ''}`;
    loadProgress();
    const place = body.querySelector('.pkm-slot'), v = view();
    if (place && v) { place.replaceWith(v.host); v.sync(); }
    if (S.regMenu) body.querySelector('.pkm-regrow')?.focus({ preventScroll: true });
    else if (S.menu) focusMenu();
    else if (S.focusMap || keepMapFocus) body.querySelector('.pkm-mv')?.focus({ preventScroll: true });
    S.focusMap = false;
  }
  function focusMenu() { body.querySelector('.pkm-win .pkm-opt')?.focus({ preventScroll: true }); }
  function closeMenu() { S.sel = null; S.menu = null; S.focusMap = true; resetHops(); render(); view()?.home(); }

  // a trip: the line goes into the chat, the animation plays, and the marker stays where it ends until a newer
  // Status Window says where you really are
  function startTrip(way, chosen) {
    const to = way.goal ?? chosen;                      // the nearer entrance, when the chosen place has two
    const run = ++S.run, key = data.now.key;
    // still the same trip while no other position came in; the arrival at its own destination lets it play to the end
    const alive = () => run === S.run && data && (data.now.key === key || data.now.here?.id === to) && shownNow;
    const from = here(), moored = lying();
    S.busy = true; S.going = to; S.sel = null; S.menu = null; S.focusMap = true;
    const path = way.path;
    const dest = homeMap(to, G(), shownRegion());
    const runs = path ? walkRuns(path, hereRegion()) : [];
    const firstMap = runs[0]?.region ?? dest;
    S.view = firstMap;
    render();
    Promise.resolve(data.send(way.line, tripTag(from, to, path, data.now.opened))).catch(() => { if (run === S.run) { S.busy = false; S.going = null; S.boardOnArrival = false; S.trip = null; S.run++; S.lying = moored; view()?.reset(); render(); } });
    const finish = () => {
      if (!alive()) return;
      S.trip = { to, key }; S.busy = false; S.going = null; S.focusMap = true;
      if (runs.at(-1)?.ferry) S.lying = { ...S.lying, at: to };         // the ferry stays while you are at its pier
      // walked to a pier to board there (S.departure) and the story already confirmed the arrival: its boats open now
      const board = S.boardOnArrival && localExits().length;
      S.boardOnArrival = false;
      if (board) { S.departure = null; S.sel = here(); S.menu = 'place'; }
      render();
      if (board) view()?.focusOn(here());
    };
    const v = view(), left = hereRegion();
    if (!v) return finish();
    const local = id => (at(id, firstMap) && mapsOf(id, G()).includes(firstMap) ? at(id, firstMap) : null);
    const entry = way.id === 'fly' && !local(from) && flyer(dest) && !REDUCE.matches ? flyEntry(from, left, dest, at(to, dest)) : null;
    v.home(() => { if (entry) v.jump(entry[0], entry[1] - 40); win.setTimeout(() => {
      if (!alive()) return;
      if (runs.length) return playWay(runs, alive, finish);
      const start = entry ?? local(from) ?? [0, at(to, dest)[1]];
      v.travel(way.id === 'fly' ? 'fly' : 'warp', { from: start, to: at(to, dest), entering: !!entry }, alive, finish);
    }, 120); }, !local(from));
  }

  // A flight from another map comes in over this map's edge: the edge it really crosses when the two maps lie side by
  // side (Kanto and Johto), else the western one.
  function flyEntry(from, left, dest, goal) {
    const p = left && at(from, left);
    if (!p || OTHER_BORDER_MAP[left] !== dest) return [0, goal[1]];
    const [ax, ay] = MAPS[left].off, [bx, by] = MAPS[dest].off, start = [p[0] + ax - bx, p[1] + ay - by], out = 60;
    const cut = i => {
      const size = i ? MAPS[dest].h : MAPS[dest].w, d = goal[i] - start[i];
      return start[i] < -out ? (-out - start[i]) / d : start[i] > size + out ? (size + out - start[i]) / d : 0;
    };
    const k = Math.max(cut(0), cut(1));
    return [start[0] + (goal[0] - start[0]) * k, start[1] + (goal[1] - start[1]) * k];
  }

  function playWalk(runs, total, dur, alive, finish) {
    const t0 = win.performance.now();
    let distance = 0;
    function next(i) {
      if (!alive()) return;
      if (i >= runs.length) return finish();
      const { region, pts, kinds, feet } = runs[i];
      const from = distance;
      distance = i === runs.length - 1 ? total : distance + feet;
      const span = runs.length > 1 ? { t0, dur, from, to: distance, total } : null;
      switchBorderMap(region, true).travel('walk', { pts, kinds, ms: dur, span }, alive, () => next(i + 1));
    }
    next(0);
  }
  // A way with trains or ferries: each is a ride of its own length. The walks before, between and after them share the time
  // one walk as long as all of them takes, so that a few steps to the next platform stay a few steps. From a dive spot to
  // the chamber right under it there is nothing to see: a short wait. A ferry lies where it took you until the way ends.
  function playWay(runs, alive, finish) {
    const length = some => some.reduce((sum, run) => sum + run.feet, 0), feet = length(runs), step = feet ? walkDuration(feet) / feet : 0;
    const walk = (some, then) => (some.length ? playWalk(some, length(some), feet ? step * length(some) : 900, alive, then) : then());
    const filmOf = run => run.film ?? ferryFilm({ ...run.ferry, step }, lying()), lies = lie => { if (lie) S.lying = { at: here(), ...lie }; };
    const ferry = runs.find(run => run.ferry);
    if (ferry) lies(filmOf(ferry).start);
    (function next(rest) {
      const at = rest.findIndex(run => run.film || run.ferry);
      if (at < 0) return walk(rest, finish);
      walk(rest.slice(0, at), () => {
        if (!alive()) return;
        const { region, pts } = rest[at], film = filmOf(rest[at]);
        switchBorderMap(region, true).travel('ride', { film, from: pts[0] }, alive, () => { lies(film.end); next(rest.slice(at + 1)); });
      });
    })(runs);
  }

  async function boardExit(x) {
    S.departure = null;
    if (x.path) { startTrip(x, x.to); return; }
    if (x.ride) { await board(x); return; }
    const run = ++S.run;
    S.busy = true; S.sel = null; S.menu = null; S.focusMap = true;
    render();
    try { await (x.service ? data.sendSeviiTrip(x.service, x.to) : data.send(x.line)); }
    catch (error) { console.warn('[poke-battle] 교통편', error); }
    finally { if (run === S.run) { S.busy = false; render(); } }
  }

  async function board(leg) {
    const run = ++S.run, key = data.now.key, to = leg.to[1];
    const alive = () => run === S.run && data && shownNow && (data.now.key === key || data.now.here?.id === to);
    const done = () => {
      if (run !== S.run) return;
      S.busy = false; S.going = null;
      render();
    };
    S.busy = true; S.going = to; S.sel = null; S.menu = null; S.view = hereRegion(); S.focusMap = true;
    render();
    try {
      // The chat side rechecks the real stop and the selected ride's unlock before writing the request.
      if (await data.sendRide(leg.service, leg.at, leg.to) !== true || !alive()) { done(); return; }
      const v = view(), film = rideFilm(leg.film, lying());
      if (!v || !leg.points) { done(); return; }                // to another map: the marker waits for the story
      if (film) S.lying = { at: leg.at, ...film.start };
      v.travel(film ? 'ride' : 'line', film ? { film, from: leg.points[0] } : { pts: leg.points, ms: lineDuration(leg.length) }, alive, () => {
        // Like an ordinary trip, this is only a temporary pin; visits/boarding use the actual Status Window.
        if (data.now.key === key) S.trip = { to, key };
        if (film) S.lying = { at: to, ...film.end };
        done();
        if (film) v.home();
      });
    } catch (error) {
      console.warn('[poke-battle] 교통편', error);
      done();
    }
  }

  async function chooseCamping(action, to) {
    if (S.busy || !campingFor(to).includes(action)) return;
    const run = ++S.run;
    S.busy = true;
    try {
      const wrote = await data.sendCamping(action, to);
      if (wrote && action === 'collect' && S.run === run && S.sel === to) {
        S.sel = null;
        S.menu = null;
        S.focusMap = true;
      }
    } catch (error) {
      console.warn('[poke-battle] 캠프세트', error);
    } finally {
      if (S.run === run) { S.busy = false; render(); }
    }
  }

  function onClick(e) {
    const tg = e.target;
    if (tg.closest('[data-load-again]')) { again = true; void maps.start(); return; }
    if (tg.closest('[data-guide-clear]')) {
      if (data?.guide?.text && !data.locked) data.clearGuide?.().catch(error => console.warn('[poke-battle] 여정 안내 지우기', error));
      return;
    }
    if (tg.closest('[data-regmenu]')) { S.regMenu = !S.regMenu; render(); return; }
    const reg = tg.closest('[data-reg]');
    if (reg) { S.view = reg.dataset.reg; S.regMenu = false; S.sel = null; S.menu = null; S.focusMap = true; render(); view()?.home(null, true); return; }
    if (S.regMenu && !tg.closest('.pkm-regmenu')) { S.regMenu = false; render(); return; }
    if (tg.closest('[data-goal]')) {
      const g = goalOf();
      if (g) { S.view = homeMap(g, G(), shownRegion()); S.sel = g; S.menu = 'place'; resetHops(); render(); view()?.focusOn(g, 320); }
      return;
    }
    const ex = tg.closest('[data-exit]');
    const local = tg.closest('[data-local-exit]');
    const localWay = tg.closest('[data-local-way]');
    if (localWay) {
      const choice = localWays()[Number(localWay.dataset.localWay)];
      if (choice && !S.busy && !data.locked) startTrip(choice, choice.to);
      return;
    }
    if (local) {
      const x = localExits()[Number(local.dataset.localExit)];
      if (x) boardExit(x);
      return;
    }
    if (ex) {
      const x = exitsTo(shownRegion())[Number(ex.dataset.exit)];
      if (!x || S.busy || data.locked) return;
      if (here() === x.at) { void boardExit(x); return; }
      S.departure = x.ride || shownRegion() === OTHER_BORDER_MAP[hereRegion()] ? { at: x.at, region: hereRegion(), era: era() } : null;
      S.view = homeMap(x.at, G(), hereRegion()); S.sel = x.at; S.menu = 'move'; resetHops(); render(); view()?.focusOn(x.at, 320);
      return;
    }
    const boat = tg.closest('[data-boat]');
    if (boat) { S.menu = 'boat'; S.boat = boat.dataset.boat; render(); return; }
    const boatTo = tg.closest('[data-boat-to]');
    if (boatTo) {
      const x = (boatGroups().get(S.boat) ?? [])[Number(boatTo.dataset.boatTo)];
      if (x && !S.busy && !data.locked) void boardExit(x);
      return;
    }
    const act = tg.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'move') { S.menu = 'move'; render(); } else if (act.dataset.act === 'back') { S.menu = 'place'; render(); } else closeMenu();
      return;
    }
    const camping = tg.closest('[data-camping]');
    if (camping) { chooseCamping(camping.dataset.camping, S.sel); return; }
    const way = tg.closest('[data-way]');
    if (way && !S.busy && !data.locked) {
      const to = S.sel, chosen = waysFor(to)[Number(way.dataset.way)];
      if (chosen?.firstGo) {                             // go to the pier first: its move menu, then its boats on arrival
        S.departure = { at: chosen.firstGo, region: hereRegion(), era: era() };
        S.view = homeMap(chosen.firstGo, G(), hereRegion()); S.sel = chosen.firstGo; S.menu = 'move'; resetHops(); render(); view()?.focusOn(chosen.firstGo, 320);
      } else if (chosen?.service) void boardExit(chosen); else if (chosen) startTrip(chosen, to);
    }
  }
  function onKey(e) {
    if (S.busy || e.ctrlKey || e.metaKey || e.altKey) return;
    if (S.regMenu && e.key === 'Escape') { e.preventDefault(); S.regMenu = false; render(); return; }
    const box = e.target.closest('.pkm-win, .pkm-regmenu, .pkm-ways');
    if (!box) return;
    const opts = [...box.querySelectorAll('.pkm-opt, .pkm-regrow')], i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length]?.focus({ preventScroll: true });
    } else if (e.key === 'Escape' && S.menu) {
      e.preventDefault();
      escapeStep();
    }
  }
  // Escape goes back one step, from the map and from a menu alike: a sub-menu (move, boat) to the place menu, the place
  // menu closed with the pin still chosen, then the choice dropped
  function escapeStep() {
    if (S.menu === 'move' || S.menu === 'boat') { S.menu = 'place'; render(); }
    else if (S.menu) { S.menu = null; S.focusMap = true; render(); }
    else closeMenu();
  }

  function mount() {
    root = document.createElement('section');
    root.className = 'pkm-root';
    root.innerHTML = `<style>${CSS}</style><div class="pkm"></div>`;
    body = root.querySelector('.pkm');
    body.addEventListener('click', onClick);
    body.addEventListener('keydown', onKey);
    document.body.append(root);
  }

  let line = Promise.resolve(), leaving = 0, slidOut = false;
  const inOrder = work => { line = line.then(work, work); return line; };
  return {
    // next = { slot: async () => rect | null, now, state, lang, chatLang, guide, clearGuide, locked, monName, send, sendCamping, sendSeviiTrip, sendRide, zoom }
    // send(line, trip): the trip's line for the chat, and what its tag keeps (tripTag)
    update(next) {
      leaving++;                                  // a slide out that was under way no longer closes the map
      const other = viewsOf !== next.now.maps;    // the first maps, or others than the ones drawn so far
      if (other) { for (const region of Object.keys(views)) delete views[region]; dropShortened(); roadCache.clear(); viewsOf = next.now.maps; }
      const first = !data, moved = data && (other || data.now.key !== next.now.key || data.now.here?.id !== next.now.here?.id ||
        (data.now.mapEra ?? data.now.era) !== (next.now.mapEra ?? next.now.era));
      // the story confirmed the place a trip is still walking or flying to: let the trip finish instead of cutting to it
      const arriving = moved && !other && S.busy && S.going && next.now.here?.id === S.going &&
        (data.now.mapEra ?? data.now.era) === (next.now.mapEra ?? next.now.era);
      data = next; slot = next.slot;
      if (!root) mount();
      if (first && Number.isInteger(next.zoom)) S.zi = Math.max(0, Math.min(ZOOMS.length - 1, next.zoom));
      if (arriving) { resetHops(); if (S.departure?.at === S.going) S.boardOnArrival = true; }
      else if (moved) { resetHops(); S.run++; S.busy = false; S.going = null; S.boardOnArrival = false; S.trip = null; S.view = null; for (const v of Object.values(views)) v.reset(); if (S.sel === here()) { S.sel = null; S.menu = null; } }
      if (S.departure && (S.departure.era !== era() || S.departure.region !== hereRegion())) S.departure = null;
      const readyToBoard = moved && !arriving && S.departure?.at === here() && localExits().length;
      if (readyToBoard) { S.departure = null; S.sel = here(); S.menu = 'place'; }
      if (S.sel && !G().all.has(S.sel)) { S.sel = null; S.menu = null; }
      root.hidden = covered;
      render();
      if (readyToBoard) view()?.focusOn(here());
      else if (first || (moved && !arriving)) view()?.home(null, true);
      // shown once; after that the frame only follows the slot
      if (slidOut) { slidOut = false; shownNow = false; }   // it slid out with the panel: put it up again
      if (shownNow) { move(); return line; }
      return inOrder(async () => { if (!data || shownNow) return; shownNow = true; await show(() => slot?.()); });
    },
    // the panel is sliding shut by `px`: slide out with it, then close
    slideOut(px) {
      if (!data || !shownNow || covered || !(px > 1)) return this.close();
      const mine = ++leaving;
      slidOut = true;
      Promise.resolve(leave(px)).catch(() => {});
      return new Promise(done => win.setTimeout(() => { if (mine === leaving) { slidOut = false; this.close().then(done, done); } else done(); }, leaveMs + 30));
    },
    close() {
      if (slidOut) return line;                   // sliding out: it closes itself when the slide ends
      leaving++;
      if (!data && !shownNow) return line;
      data = null; S.run++; S.busy = false; S.departure = null;
      for (const v of Object.values(views)) v.clearTravelVisual();
      if (root) root.hidden = true;
      return inOrder(async () => { if (data) return; shownNow = false; await hide(); });
    },
    get open() { return !!data; },
    // resolves once the frame's content has been painted (two animation frames; a frame that is not rendered never
    // gets them, so it gives up after 120 ms)
    painted: () => new Promise(done => {
      let left = 2;
      const giveUp = win.setTimeout(done, 120);
      const step = () => { if (--left <= 0) { win.clearTimeout(giveUp); done(); } else win.requestAnimationFrame(step); };
      win.requestAnimationFrame(step);
    }),
    // the panel is starting its slide open right now: the frame, parked beside it, slides too
    slideIn: () => Promise.resolve(slide()),
    // the region button is in the panel's header (host page): its label, its press, and news that the region changed
    regionLabel(now, lg) { const id = REGIONS.some(r => r.id === S.view) ? S.view : (data ? shownRegion() : startRegion(now)); return REGIONS.find(r => r.id === id)[lg === 'ko' ? 'ko' : 'en']; },
    toggleRegions() { if (!data || S.busy || !mapsHere()) return; S.regMenu = !S.regMenu; render(); },
    listen(fn) { heard = fn; },
    // another window of ours (a battle, a summary) is on top of the map, or no longer is
    onTop(top) { covered = !top; if (root) root.hidden = covered || !data; },
  };
}
