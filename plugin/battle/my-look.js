import { stepperControl, segmentControl } from './controls.js';
import { noteRule } from '../../story/card.mjs';
import { WHAT, failed, failureText } from '../../story/failure.mjs';
import { crossIcon } from './ui-css.js';
import { shrinkPicture } from './my-picture.js';
import { readSpriteZip, drawable, playingCanvas, thumbOf, SPRITE_PAGE, SPRITE_MAX } from './my-sprite.js';

const FOLD = '<svg viewBox="0 0 10 10" aria-hidden="true"><path stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M1.5 3.2 5 6.8l3.5-3.6"/></svg>';
const PEN = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 10.5l.6-2.6 6-6 2 2-6 6z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

export const myLookCss = at => `
    ${at} .look { grid-column:2 / 4; display:flex; flex-direction:column; gap:10px; margin:4px 0 2px; padding:9px; border:1.5px solid #789db7; border-radius:9px; background:#f4f9fc; box-shadow:0 2px 0 #466c87; }
    ${at} .look-fold { display:flex; align-items:center; gap:6px; height:28px; }
    ${at} .look-fold svg { width:11px; height:11px; }
    ${at} .look-fold.open svg { transform:rotate(180deg); }
    ${at} .look .now { display:grid; grid-template-columns:104px 104px minmax(0, 1fr); gap:9px; }
    ${at} .look .name { align-self:center; font-size:12.5px; line-height:1.5; word-break:keep-all; overflow-wrap:anywhere; white-space:pre-line; }
    ${at} .slot { position:relative; display:flex; flex-direction:column; align-items:center; gap:3px; padding:5px 4px 4px; border:2px solid #c1d2df; border-radius:9px; background:#fff; color:#23435f; font-size:12px; cursor:pointer; }
    ${at} .slot .shown { display:flex; align-items:flex-end; justify-content:center; width:92px; height:88px; overflow:hidden; border-radius:6px; background:#dfeee4; }
    ${at} .slot canvas { display:block; max-width:92px; max-height:88px; image-rendering:pixelated; }
    ${at} .slot .black { filter:brightness(0); }
    ${at} .slot img { display:block; max-width:100%; max-height:100%; }
    ${at} .slot .pen { position:absolute; right:8px; top:9px; display:grid; place-items:center; width:20px; height:20px; border:1.5px solid #789db7; border-radius:50%; background:#fff; }
    ${at} .slot .pen svg { width:10px; height:10px; }
    ${at} .slot.on { border-color:var(--navy); background:#e9f2f8; box-shadow:0 2px 0 var(--navy-dark); }
    ${at} .slot.on .pen { border-color:var(--navy); background:var(--navy); color:#fff; }
    ${at} .slot:disabled { cursor:default; opacity:.6; }
    /* What the pressed picture can be: a box pointing at it */
    ${at} .look .menu { position:relative; display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:8px; border:1.5px solid #8fb0c8; border-radius:8px; background:#fff; }
    ${at} .look .menu::before { content:""; position:absolute; top:-7px; left:46px; width:11px; height:11px; border:1.5px solid #8fb0c8; border-right:0; border-bottom:0; background:#fff; transform:rotate(45deg); }
    ${at} .look .menu .acts { display:flex; gap:8px; }
    ${at} .look .menu.back::before { left:159px; }
    ${noteRule(`${at} .look .fail`, 'error')}
    ${at} .look .fail { margin:0; font-size:12px; white-space:pre-line; }
    /* The list: ten places a page */
    ${at} .sprites { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:6px; padding-top:10px; border-top:1.5px dashed #c3d4e1; }
    ${at} .tile { display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap:1px; min-width:0; min-height:84px; padding:3px 2px; font-size:11px; line-height:1.2;
      color:#23435f; border:2px solid #c1d2df; border-radius:8px; background:#fff; cursor:pointer; }
    ${at} .tile img { display:block; max-width:100%; height:44px; object-fit:contain; object-position:bottom; image-rendering:pixelated; }
    ${at} .tile span { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; max-width:100%; min-height:2.4em; overflow:hidden; word-break:keep-all; overflow-wrap:anywhere; }
    ${at} .spot { position:relative; display:grid; min-width:0; }
    ${at} .spot .away { position:absolute; right:-3px; top:-4px; display:grid; place-items:center; width:22px; height:22px; padding:0; border:1.5px solid #789db7; border-radius:50%; background:#fff; color:#4f6f8a; cursor:pointer; }
    ${at} .spot .away::before { content:""; position:absolute; inset:0 0 -8px -8px; } /* a finger's room, over its own place only */
    ${at} .spot .away svg { width:8px; height:8px; }
    ${at} .spot .away:hover { border-color:var(--red-dark); background:var(--red); color:#fff; }
    ${at} .tile.on { border-color:var(--red); background:#fff1f1; box-shadow:0 2px 0 var(--red-dark); }
    ${at} .tile.new { justify-content:center; border-style:dashed; background:#f4f8fb; color:#6d879b; font-size:20px; }
    ${at} .slot:focus-visible, ${at} .tile:focus-visible, ${at} .spot .away:focus-visible { outline:2px solid #ffcf4a; outline-offset:1px; }
    ${at} .tile:disabled { cursor:default; opacity:.6; }
    ${at} .look-foot { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
    ${at} .look-foot .step { flex-basis:100%; justify-content:center; }
    ${at} .look-foot .acts { display:flex; gap:6px; margin-left:auto; }
    ${at} .look > [hidden] { display:none; }`; // last: over their own display

const el = (tag, cls, ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e; };
const isZip = async file => { const [a, b] = new Uint8Array(await file.slice(0, 2).arrayBuffer()); return a === 0x50 && b === 0x4b; };

export function mountMyLook({ t, lang, usable, sprites, box: first, picture: mine, look, setLook, keepPicture, figure, button, ask, closeAsk, looks }) {
  let box = first ?? { packs: [], front: null, back: null, worn: [], used: null, others: new Map() }, picture = mine;
  let running = null, gone = false;
  let busy = false, menu = null, open = false, page = 0, into = null;
  const off = () => busy || !usable;
  const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  const LOOK_KEY = { front: 'myPicture', back: 'myBack' };
  const plainOf = side => (look()[LOOK_KEY[side]] === 'color' ? 'color' : 'silhouette');
  const nowOf = side => (box[side]?.on ? 'zip' : side === 'front' && picture && look().myPicture === 'image' ? 'image' : plainOf(side));

  const input = Object.assign(document.createElement('input'), { type: 'file', hidden: true });
  const ZIPS = '.zip,application/zip,application/x-zip-compressed';
  const pick = to => { into = to; input.accept = to.side === 'back' ? ZIPS : `image/*,${ZIPS}`; input.click(); };
  const fail = el('p', 'fail'); fail.setAttribute('role', 'alert'); fail.hidden = true;
  /** Kept until it ends: a window closed meanwhile waits for it (settle) */
  const track = job => { const mine = running = job.finally(() => { if (running === mine) running = null; }); return mine; };
  const settle = async () => { await Promise.race([running, new Promise(done => setTimeout(done, 3000))]); gone = true; };
  const work = (what, run) => track(doWork(what, run));
  const doWork = async (what, run) => {
    if (busy) return;
    busy = true; fail.hidden = true;
    const slow = setTimeout(draw, 150); // greyed only when it takes a while
    try { await run(); } catch (error) {
      console.warn('[poke-battle] 내 모습', error);
      fail.textContent = failureText(error?.what ?? what, error, lang); fail.hidden = false;
      box = await sprites.read().catch(() => box); // what was kept, whatever failed
    } finally { clearTimeout(slow); busy = false; draw(); }
  };

  const choose = async (side, id) => {
    if (gone) return;
    if (id === 'image') setLook({ myPicture: id, plain: look().plain ?? plainOf('front') }); // it comes back with "Remove"
    else if (id !== 'zip') setLook({ [LOOK_KEY[side]]: id });
    if (box[side] && box[side].on !== (id === 'zip')) box = await sprites.show(side, id === 'zip');
  };
  const putPicture = async url => {
    await keepPicture(url);
    picture = url;
    await choose('front', 'image');
  };
  const takePicture = async () => {
    const plain = look().plain ?? 'silhouette';
    await keepPicture(null);
    picture = null;
    await choose('front', plain);
    if (box.front) await choose('front', 'zip');
  };
  input.onchange = () => {
    const [file] = input.files, to = into; input.value = '';
    return file && track(take(file, to));
  };
  async function take(file, to) {
    const zip = await isZip(file).catch(() => false);
    if (zip) {
      await doWork(WHAT.sprite, async () => {
        const pack = await drawable(await readSpriteZip(file)), thumb = await thumbOf(pack);
        box = await (to.replace ? sprites.replace(to.replace, pack, thumb) : sprites.add(pack, thumb, to.side ?? null));
        if (!to.side) { page = pageOf(box.used); menu = null; }
      });
      return;
    }
    await doWork(WHAT.picture, async () => { // a picture is for the front, wherever it was put - but not at the throw
      const notZip = () => Object.assign(failed('spriteFile'), { what: WHAT.sprite });
      if (to.side === 'back') throw notZip();
      let url;
      try { url = await shrinkPicture(file); } catch (error) {
        console.warn('[poke-battle] 고른 파일을 그림으로 읽지 못함', error);
        throw to.side === 'front' ? failed('notPicture') : notZip();
      }
      await putPicture(url);
      menu = 'front'; open = false;
    });
  }

  const slotOf = (side, label) => {
    const shown = el('span', 'shown'), pen = el('span', 'pen'), slot = el('button', 'slot', shown, label, pen);
    pen.innerHTML = PEN; slot.type = 'button';
    let has = null, turn = 0;
    slot.onclick = () => {
      menu = menu === side ? null : side;
      if (menu) open = false;
      fail.hidden = true;
      draw();
    };
    return { slot, draw() {
      const is = nowOf(side), url = is === 'image' ? picture : null, zip = is === 'zip' ? box[side] : null, { gender } = look();
      slot.disabled = off(); slot.classList.toggle('on', menu === side); slot.setAttribute('aria-expanded', String(menu === side));
      const key = url ?? zip?.id ?? `figure ${gender}`;
      shown.firstChild?.classList.toggle('black', is === 'silhouette');
      if (key === has) return; // still playing
      has = key;
      const mineNow = ++turn;
      if (url) { shown.replaceChildren(Object.assign(document.createElement('img'), { src: url, alt: '' })); return; }
      Promise.resolve(zip ? playingCanvas(zip.sheet, { still: still() }) : figure(side, gender)).then(canvas => {
        if (mineNow !== turn) return;
        canvas.classList.toggle('black', nowOf(side) === 'silhouette');
        shown.replaceChildren(canvas);
      }, error => { if (mineNow === turn) { has = null; shown.replaceChildren(); } console.warn('[poke-battle] 내 모습을 그리지 못함', error); });
    } };
  };
  const slots = [slotOf('front', t('settings.look.front')), slotOf('back', t('settings.look.throw'))];
  const name = el('span', 'name'), now = el('div', 'now', ...slots.map(s => s.slot), name);

  const menuBox = el('div', 'menu');
  function drawMenu() {
    menuBox.hidden = !menu;
    if (!menu) return;
    const side = menu, is = nowOf(side);
    menuBox.classList.toggle('back', side === 'back');
    const seg = segmentControl({ list: [...looks, ...(box[side] ? [['zip', t('settings.look.zip')]] : []), ...(side === 'front' && picture ? [['image', t('settings.look.image')]] : [])],
      value: is, label: t(side === 'back' ? 'settings.look.throw' : 'settings.look.front'), change: id => work(id === 'image' ? WHAT.picture : WHAT.sprite, () => choose(side, id)) });
    seg.disable(off());
    const takeOff = is === 'zip' ? [button(t('settings.look.takeOut'), () => work(WHAT.spriteRemove, async () => { box = await sprites.takeOff(side); }))] : [];
    const acts = side === 'back' ? [button(t('settings.look.putThrow'), () => pick({ side })), ...takeOff]
      : is === 'image' ? [button(t('settings.change'), () => pick({ side })), button(t('settings.look.takeOut'), () => work(WHAT.pictureRemove, takePicture))]
        : [...(picture ? [] : [button(t('settings.look.put'), () => pick({ side }))]), ...takeOff];
    for (const act of acts) act.disabled = off();
    const held = menuBox.contains(document.activeElement);
    menuBox.replaceChildren(seg.el, ...(acts.length ? [el('span', 'acts', ...acts)] : []));
    if (held) menuBox.querySelector('[aria-checked=true]')?.focus(); // the keyboard stays here
  }

  const pageOf = id => Math.max(0, Math.floor(box.packs.findIndex(p => p.id === id) / SPRITE_PAGE));
  const list = el('div', 'sprites'), foot = el('div', 'look-foot');
  const useSprite = id => work(WHAT.sprite, async () => { box = await sprites.use(id); });
  /** A zip out of the list (its x), for every persona - asked first */
  const removeSprite = async id => {
    if (busy) return; // one x at a time: the box asks about that one
    markPlace();
    const at = place, go = () => { closeAsk(); place = at; work(WHAT.spriteRemove, async () => { box = await sprites.remove(id); }); };
    await work(WHAT.spriteRemove, async () => { box = await sprites.read(); }); // another window may have changed who uses it
    if (!fail.hidden || !box.packs.some(p => p.id === id)) return;
    ask(t(box.others.has(id) ? 'settings.sprite.removeAskOthers' : 'settings.sprite.removeAsk'), go, box.packs.find(p => p.id === id).name);
  };

  const groups = () => [[...list.querySelectorAll('button')], [...foot.querySelectorAll('.step .arr')], [...foot.querySelectorAll('.acts button')]];
  let place = null;
  const markPlace = () => { for (const [g, buttons] of groups().entries()) { const i = buttons.indexOf(document.activeElement); if (i >= 0) place = [g, i]; } };
  const backToPlace = () => {
    if (!place || busy) return;
    const all = groups(), usable = b => b && !b.disabled;
    [all[place[0]][place[1]], ...all[place[0]], ...all[0]].find(usable)?.focus();
    place = null;
  };
  function drawList() {
    markPlace();
    list.hidden = foot.hidden = !open;
    if (!open) { place = null; return; }
    const pages = Math.min(SPRITE_MAX / SPRITE_PAGE, Math.floor(box.packs.length / SPRITE_PAGE) + 1);
    page = Math.min(page, pages - 1);
    list.replaceChildren(...Array.from({ length: SPRITE_PAGE }, (_, i) => {
      const entry = box.packs[page * SPRITE_PAGE + i], on = !!entry && box.worn.includes(entry.id);
      const tile = entry ? el('button', `tile${on ? ' on' : ''}`, Object.assign(document.createElement('img'), { src: entry.thumb, alt: '' }), el('span', '', entry.name)) : el('button', 'tile new', '+');
      tile.type = 'button'; tile.disabled = off();
      tile.setAttribute('aria-label', entry ? entry.name || t('settings.row.myLook') : t('settings.voicePackLoad'));
      if (entry) { tile.setAttribute('aria-pressed', String(on)); tile.title = entry.name; }
      tile.onclick = () => { if (!entry) pick({ list: true }); else if (!(box.front?.on && box.back?.on && box.used === entry.id)) useSprite(entry.id); }; // one side only: both
      if (!entry) return tile;
      const away = el('button', 'away'); away.type = 'button'; away.disabled = off(); away.innerHTML = crossIcon(2.6);
      away.setAttribute('aria-label', `${entry.name} ${t('settings.remove')}`.trim()); away.title = t('settings.remove');
      away.onclick = () => removeSprite(entry.id);
      return el('span', 'spot', tile, away);
    }));
    const acts = [button(t('settings.sprite.none'), () => useSprite(null)), button(t('settings.change'), () => pick({ list: true, replace: box.used }))];
    for (const [i, act] of acts.entries()) act.disabled = off() || !(i ? box.used : box.worn.length); // two in use: which one to change is not said
    const turn = pages < 2 ? null : stepperControl({ list: Array.from({ length: pages }, (_, i) => [i, `${i + 1} / ${pages}`]), value: page, label: t('settings.row.myLook'),
      change: next => { page = next; drawList(); }, words: { prev: t('window.prevPage'), next: t('window.nextPage') } });
    foot.replaceChildren(...(turn ? [turn.el] : []), el('span', 'acts', ...acts));
    backToPlace();
  }

  const show = next => { open = next; fail.hidden = true; if (open) { menu = null; page = pageOf(box.used); } draw(); };
  const fold = button('', () => show(!open));
  fold.classList.add('look-fold');
  fold.innerHTML = FOLD; fold.prepend(t('settings.look.list'));

  const element = el('div', 'look', now, menuBox, fail, list, foot, input);
  function draw() {
    fold.disabled = !usable; fold.classList.toggle('open', open); fold.setAttribute('aria-expanded', String(open));
    name.textContent = [...new Set(box.worn.map(id => box.packs.find(p => p.id === id)?.name))].filter(Boolean).join('\n');
    for (const slot of slots) slot.draw();
    drawMenu(); drawList();
  }
  return { fold, element, draw, get working() { return !!running; }, settle };
}
