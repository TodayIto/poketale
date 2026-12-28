export const CHAT_SCREEN = '.default-chat-screen';

export const OUR_FRAME = 'body > iframe[srcdoc*="pkb-stage-frame-7f3a"]';

const MARK = 'x-pkb-stage';

export const LATER_FRAMES = `body > iframe[${MARK}] ~ iframe`;

const NOT_BOXES = ['iframe', 'script', 'style', 'link', 'meta', 'noscript', 'template', '[freezed]',
  'input', 'textarea', 'a',
  '#app', '#preloading', '#code-contextmenu', '.partial-edit-btn-wrapper', '[data-tippy-root]', '.dnd-poly-drag-image', '.sortable-fallback', '.empty-portal',
  '[class*="textcolor"]', '[class*="darkbg"]',
  '.x-risu-pkbp-root', '.x-risu-pkb-toast'];

export const BODY_BOXES = `body > *${NOT_BOXES.map(s => `:not(${s})`).join('')}`;

let doc = null;
let aboveOthers = () => true; // the setting "show above other plugin windows" (below), read on each show
let debugOn = () => false; // debug mode: one console line for each element lowered

export function useMainDocument(root, onTop = () => true, debug = () => false) {
  doc = root; aboveOthers = onTop; debugOn = debug;
  if (doc) sheetWork(false);
}

async function measure() {
  const chat = await doc.querySelector(CHAT_SCREEN);
  if (!chat) return null;
  const r = await chat.getBoundingClientRect();
  const rect = { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
  return rect.width > 0 && rect.height > 0 ? rect : null;
}
const same = (a, b) => a === b || (!!a && !!b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height);

let placed = {};                                 // what place() last wrote; forgotten at each show (the host resets the frame's style)
async function place(frame, rect) {
  const set = { 'max-width': rect ? `${rect.width}px` : '', 'max-height': rect ? `${rect.height}px` : '',
    'margin-left': rect ? `${rect.left}px` : '', 'margin-top': rect ? `${rect.top}px` : '' };
  for (const [key, value] of Object.entries(set)) {
    if (placed[key] === value) continue;
    placed[key] = value;
    await frame.setStyle(key, value);
  }
}

export const TOP_Z = 2147483647;
const UNDER_Z = TOP_Z - 1;

const BOX_Z = 0;
const PLAIN_Z = 2000;
const RAISE_LIMIT = 3;
const FIGHT_MS = 5000;

const LOW_MARK = 'x-pkb-lowered';

export const LOWERED = `body > [${LOW_MARK}]:not([${LOW_MARK}=""])`;

const LOW_KIND = 'x-pkb-low';
const PAGE = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const kindOf = to => `${PAGE} ${to === BOX_Z ? 'box' : 'win'}`;

export const LOW_SHEET = 'x-risu-pkb-stage-low';

const HELD = `body > [${LOW_KIND}="${kindOf(BOX_Z)}"] { z-index: ${BOX_Z} !important; }\nbody > iframe[${LOW_KIND}="${kindOf(UNDER_Z)}"] { z-index: ${UNDER_Z} !important; }`;
let holding = false; // our sheet's rules are in the main document (this opening)
let sheet = null;
let sheetDone = Promise.resolve();

function sheetWork(on) {
  sheetDone = sheetDone.then(async () => {
    holding = false;
    sheet = await doc.querySelector(`style.${LOW_SHEET}`);
    if (!sheet && !on) return;
    if (!sheet) {
      const made = await doc.createElement('style');
      await made.addClass(LOW_SHEET);
      await (await doc.querySelector('head') ?? await doc.querySelector('body')).appendChild(made);
      sheet = made;
    }
    await sheet.setTextContent(on ? HELD : '');
    holding = on;
  }).catch(() => { holding = false; }); // no sheet: lowered as before (inline only)
  return sheetDone;
}

globalThis.addEventListener?.('pagehide', () => { holding = false; try { sheet?.setTextContent('').catch(() => {}); } catch { /* gone */ } });
let standing = false;

let lowered = new Map();
let leftAlone = new Set();
let nextId = 1;
let openingFirst = 1; // the first mark id of this opening
let givingBack = Promise.resolve(); // giving back started at hide - the next show waits for it

function inlineStyle(text) {
  const style = {};
  for (const part of text.split(';')) {
    const at = part.indexOf(':');
    if (at <= 0) continue;
    const name = part.slice(0, at).trim().toLowerCase(), value = part.slice(at + 1);
    style[name] = value.replace(/!important/i, '').trim().toLowerCase();
    if (/!important/i.test(value)) style[`${name}!`] = true;
  }
  return style;
}
const zOf = style => Number.parseInt(style['z-index'], 10);

async function covering(frame) {
  const ours = zOf(inlineStyle(await frame.getStyleAttribute()));
  const later = await doc.querySelectorAll(LATER_FRAMES);
  const over = [];
  for (let i = 0, n = await later.length(); i < n; i++) {
    const other = await later.at(i);
    const style = inlineStyle(await other.getStyleAttribute());
    if (style.display !== 'none' && style.position === 'fixed' && zOf(style) >= ours) over.push({ frame: other, style });
  }
  return { ours, over: over.concat(await boxesOver(frame, ours)) };
}

async function boxesOver(frame, ours) {
  const boxes = await doc.querySelectorAll(BODY_BOXES);
  const n = await boxes.length();
  if (n === 0) return [];
  const mine = await frame.getBoundingClientRect();
  const over = [];
  for (let i = 0; i < n; i++) {
    const box = await boxes.at(i);
    const style = inlineStyle(await box.getStyleAttribute());
    if (style.display === 'none' || style.visibility === 'hidden' || zOf(style) < ours) continue;
    const r = await box.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && overlap(r, mine)) over.push({ frame: box, style, box: true });
  }
  return over;
}
const overlap = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

async function described({ frame, box }) {
  if (!box) return 'iframe (plugin window)';
  try { return ((await frame.getOuterHTML()).match(/^<[^>]*>/)?.[0] ?? '?').replace(/\sstyle="[^"]*"/, '').slice(0, 160); } catch { return '?'; }
}

async function noteLeft(found) {
  if (!debugOn()) return;
  console.info(`[poke-battle] debug: 그쪽이 계속 다시 올림 — 이번에 열린 동안 손대지 않음 ${await described(found)} — 그쪽 인라인 z-index: ${found.style['z-index'] ?? '(없음)'}`);
}

async function noteLowered(found, again = false) {
  if (!debugOn()) return;
  console.info(`[poke-battle] debug: 우리 창 아래로 ${again ? '다시 ' : ''}낮춤 ${await described(found)} — 원래 인라인 z-index: ${found.style['z-index'] ?? '(없음)'}`);
}

function readMark(text) {
  const m = /^(\d+) (-?\d+) ?(.*)$/.exec(text ?? '');
  return m ? { id: Number(m[1]), to: Number(m[2]), was: m[3] } : null;
}

async function stepOnTop(frame, { ours, over }) {
  if (ours < TOP_Z) await frame.setStyle('z-index', String(TOP_Z));
  for (const found of over) {
    const z = zOf(found.style);
    if (!(z >= TOP_Z || (found.box && Number.isNaN(z)))) continue;

    if (found.style['z-index!']) continue;
    const to = found.box ? BOX_Z : UNDER_Z;
    const theirs = found.style['z-index'] ?? '';
    const id = readMark(await found.frame.getAttribute(LOW_MARK))?.id;
    const known = lowered.get(id);
    if (known?.left) continue;
    if (known) {
      Object.assign(known, { frame: found.frame, last: theirs });

      const held = holding && await found.frame.getAttribute(LOW_KIND) === kindOf(known.to);
      if (!held) {
        const now = Date.now();
        known.raises = known.raises.filter(at => now - at < FIGHT_MS).concat(now);
        if (known.raises.length >= RAISE_LIMIT) {
          known.left = true;
          leftAlone.add(id);
          if (holding) await found.frame.setAttribute(LOW_KIND, ''); // never held by our sheet either
          await noteLeft(found);
          continue;
        }
        if (holding) await found.frame.setAttribute(LOW_KIND, kindOf(known.to)); // our attribute taken off (or marked before our sheet was in): held again
      }
    } else {
      const id = nextId++;
      lowered.set(id, { frame: found.frame, was: theirs, to, raises: [] });
      await found.frame.setAttribute(LOW_MARK, `${id} ${to} ${theirs}`);
      if (holding) await found.frame.setAttribute(LOW_KIND, kindOf(to));
    }
    await found.frame.setStyle('z-index', String(to));
    await noteLowered(found, !!known);
  }
}

async function keepLowered() {
  if (nextId === openingFirst) return;
  const marked = await doc.querySelectorAll(LOWERED);
  const here = new Set();
  for (let i = 0, n = await marked.length(); i < n; i++) {
    const el = await marked.at(i);
    const mark = readMark(await el.getAttribute(LOW_MARK));
    if (!mark || mark.id < openingFirst) continue; // an earlier opening's: already given back
    here.add(mark.id);
    const entry = lowered.get(mark.id);
    if (entry) entry.frame = el;
    else lowered.set(mark.id, { frame: el, was: mark.was, to: mark.to, raises: [], left: leftAlone.has(mark.id) });
  }
  for (const id of lowered.keys()) if (!here.has(id)) lowered.delete(id);
}

async function giveBack() {
  const list = [...lowered.values()];
  lowered = new Map();
  leftAlone = new Set();
  openingFirst = nextId;
  for (const { frame, was, to, last, left } of list) {
    try {

      if (!left && zOf(inlineStyle(await frame.getStyleAttribute())) === to) await frame.setStyle('z-index', last ?? was);
      if (await frame.getAttribute(LOW_KIND)) await frame.setAttribute(LOW_KIND, ''); // no longer held by our sheet
      await frame.setAttribute(LOW_MARK, '');
    } catch { /* the window is gone */ }
  }
  if (doc) await sheetWork(false); // also holds nothing that could not be given back (gone, or failed above)
}

export const TRACK_MS = 500;
const FOLLOW_MS = 450, FOLLOW_STEP = 16;
const HOLD_MS = 600;
const SLIDE = '.2s ease-out';                    // the panel's own slide (story/panel-html.mjs)
const SLOT_MS = 150;                              // a frame that follows a slot in the panel is re-measured faster
const NOWHERE = { left: 0, top: 0, width: 0, height: 0 };
let tracking = null;
let recheck = null;

let checking = Promise.resolve();
function track(frame, rect, full, measureNow = measure, every = TRACK_MS) {
  let last = rect, busy = false;
  const check = async () => {
    try {
      if (!full) {
        const next = await measureNow();
        if (tracking === timer && !same(next, last)) { last = next; await place(frame, next); }
      }
      if (tracking === timer && standing) {
        await keepLowered();
        const found = await covering(frame);
        if (found.over.length > 0 && tracking === timer) await stepOnTop(frame, found);
      }
    } catch { /* check again next tick */ } finally { busy = false; }
  };
  const tick = () => {
    if (busy) return;
    busy = true;
    checking = check();
  };
  const timer = setInterval(tick, every);
  tracking = timer;
  // a frame on a slot follows it closely for a moment after it is shown or nudged (the panel slides open in 0.2 s)
  let until = 0, following = false;
  const follow = async () => {
    until = Date.now() + FOLLOW_MS;
    if (following) return;
    following = true;
    try { while (tracking === timer && Date.now() < until) { tick(); await checking; await new Promise(done => setTimeout(done, FOLLOW_STEP)); } } finally { following = false; }
  };
  recheck = every === SLOT_MS ? follow : tick;
  if (every === SLOT_MS) follow();
}
function stopTracking() { clearInterval(tracking); tracking = null; recheck = null; }

// the thing our frame follows has just moved: measure now instead of at the next tick
export function frameMoved() { recheck?.(); }

// a frame shown with `hold` waits, parked out to the right, until this is called: then it slides in
let slideIn = null, slideTimer = null;
export function frameSlide() {
  clearTimeout(slideTimer);
  const go = slideIn;
  slideIn = null;
  return go ? go() : Promise.resolve();
}

// the thing the frame sits on is sliding away to the right by `px`: the frame goes with it (it is hidden by the caller afterwards)
export async function frameLeave(px) {
  const frame = doc && tracking ? await doc.querySelector(OUR_FRAME).catch(() => null) : null;
  if (!frame || !(px > 1)) return;
  stopTracking();                                  // do not pull it back onto the slot while it leaves
  await Promise.all([frame.setStyle('transition', `transform ${SLIDE}`), frame.setStyle('transform', `translateX(${Math.round(px)}px)`)]);
}
export const SLIDE_MS = 200;

export async function showFrame(show, { full = false, at = null, quiet = false, hold = false, warm = null } = {}) {
  slideIn = null;
  clearTimeout(slideTimer);
  stopTracking();
  await checking;
  await givingBack;
  const frame = doc ? await doc.querySelector(OUR_FRAME).catch(() => null) : null;
  if (!frame) return show();
  // `at`: a function that measures where the frame goes (nothing there: the frame takes no room);
  // `quiet`: the frame does not push other plugins' windows down
  const measureNow = at ? async () => (await at().catch(() => null)) ?? NOWHERE : measure;
  placed = {};
  standing = !quiet && aboveOthers();
  if (!standing) await giveBack();
  const rect = full ? null : await measureNow().catch(() => null);
  await place(frame, rect);
  // the thing the frame sits on is still sliding in from the right (rect.slide px to go): the frame starts as far
  // out and slides in the same way (the panel: transform .2s ease-out)
  const slide = at && rect?.slide > 1 ? rect.slide : 0;
  const out = async () => { await frame.setStyle('transition', 'none'); await frame.setStyle('transform', slide ? `translateX(${slide}px)` : ''); };
  // `warm`: before it is parked off screen (where a browser does not render it), the frame is shown on its final spot,
  // fully transparent, until its content says it has been painted
  const warmUp = slide && warm;
  if (warmUp) { await frame.setStyle('opacity', '0'); await frame.setStyle('transition', 'none'); await frame.setStyle('transform', ''); } else await out();
  await show();
  await frame.setStyle('z-index', String(standing ? TOP_Z : PLAIN_Z));
  if (warmUp) { await frame.setStyle('opacity', '0'); await Promise.resolve(warm()).catch(() => {}); }
  if (slide) await out();                         // parked (also in case showing reset the style)
  if (warmUp) { await frame.getBoundingClientRect(); await frame.setStyle('opacity', ''); }
  if (slide) {
    await frame.getBoundingClientRect();           // the start position must be laid out before the slide begins
    slideIn = async () => { await Promise.all([frame.setStyle('transition', `transform ${SLIDE}`), frame.setStyle('transform', '')]); };
    if (hold) slideTimer = setTimeout(() => { frameSlide().catch(() => {}); }, HOLD_MS);   // never left parked
    else await frameSlide();
  }
  if (standing) {
    await frame.setAttribute(MARK, '1');
    await sheetWork(true); // before the watch: whatever it lowers is held from the first time
  }
  track(frame, rect, full, measureNow, at ? SLOT_MS : TRACK_MS);
}

export function frameHidden() {
  stopTracking();
  givingBack = checking.then(giveBack);
}
