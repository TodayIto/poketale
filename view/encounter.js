// from pokerogue src/phases/encounter-phase.ts (doEncounter, doEncounterCommon) @ 7d7da4a8 (AGPL-3.0-only)
// Modified for PokeTale on 2026-12-27. See view/LICENSE-NOTE.md.
// from pokerogue src/phases/battle-phase.ts (hideEnemyTrainer) @ 7d7da4a8 (AGPL-3.0-only)
// from pokerogue src/phases/summon-phase.ts (preSummon's player ball throw) @ 7d7da4a8 (AGPL-3.0-only)
// from pokerogue src/field/trainer.ts (sprites, tint/untint, playAnim) @ 7d7da4a8 (AGPL-3.0-only)
// from pokerogue src/data/trainers/trainer-config.ts (loadAssets anims) @ 7d7da4a8 (AGPL-3.0-only)

import { tween, delay } from './lifetime.js';
import { fieldAtlases, atlasJson, animFrames } from './field-atlases.js';
import { PokemonSprite } from './sprites/pokemon.js';
import { BattleInfo } from './ui/battle-info.js';
import { checkPosition, teamOf, infoLayout, QUAD } from './positions.js';
import { setColorMatrix, BLACK } from './color-matrix.js';
import { parseRecolorKey, loadRecoloredAtlas } from './sprites/recolor.js';
import { SHOWDOWN_TRAINER } from '../story/named.mjs';

export const DEFAULT_TRAINER = 'ace_trainer_m';

const PLAYER_TRAINERS = ['trainer_m_back', 'trainer_f_back'];

const ENTER_DISTANCE = 300, TRAINER_STEP = 16;

const ITEM_TRAINER = Object.freeze({ single: Object.freeze([44, 186]), double: Object.freeze([26, 186]), quad: Object.freeze([184, 150]) });
export const itemTrainerSpot = double => ITEM_TRAINER[double === QUAD ? 'quad' : double ? 'double' : 'single'];

const PLAYER_SHEET = 'player_sheet', SHEET_FEET = 132, BACK_FEET = 186, SHEET_TALL = 80, BACK_TALL = 116, HAND_TOP = 76;

export function sheetLower(tall, h, hand) {
  const over = tall - SHEET_TALL;
  if (over <= 0) return 0;
  const asOurs = Math.round(Math.min(1, over / (BACK_TALL - SHEET_TALL)) * (BACK_FEET - SHEET_FEET));
  return Math.max(over, asOurs, hand ? HAND_TOP - (SHEET_FEET - h + hand[1]) : 0);
}

const BALL_AT = 750, SLIDE_OUT = 1000, PLAYER_X = 106, OUT_X = -36;

const BALL_X = 36, SHEET_BALL_AT = Math.round((SLIDE_OUT * (PLAYER_X - BALL_X)) / (PLAYER_X - OUT_X));

export function throwTimes({ frames, release }) {
  const opens = frames.slice(0, release - 1).reduce((sum, [, ms]) => sum + ms, 0);
  const slide = Math.max(0, opens - SHEET_BALL_AT);
  return { start: Math.max(0, SHEET_BALL_AT - opens), slide, ball: slide + SHEET_BALL_AT };
}

export function handOf(rgba, w, h) {
  const rows = x => Array.from({ length: h }, (_, y) => y).filter(y => rgba[(y * w + x) * 4 + 3] >= 128);
  for (let x = w - 1; x >= 0; x--) {
    if (!rows(x).length) continue;
    const at = [x, x - 1, x - 2].filter(v => v >= 0), ys = at.flatMap(rows);
    return [at.at(-1), Math.round(ys.reduce((sum, y) => sum + y, 0) / ys.length)];
  }
  return null;
}

/** From the highest drawn row to the cell's feet */
function tallOf(rgba, w, h) {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] >= 128) return h - Math.floor((i >> 2) / w);
  return 0;
}

const BLACK_SHADOW = Object.freeze({ enemy: Object.freeze({ x: -1, y: 1 }), player: Object.freeze({ x: 1, y: 1 }), alpha: 0x55 / 0xff });

export { SHOWDOWN_TRAINER };
export const SHOWDOWN_TRAINER_URL = id => `https://play.pokemonshowdown.com/sprites/trainers/${id}.png`;

const SHOWDOWN_OLD_SCALE = 1.25;
export const showdownScale = id => (/-gen[123]/.test(id) ? SHOWDOWN_OLD_SCALE : 1);

export function figureBox(pixels, width, height) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!pixels[(y * width + x) * 4 + 3]) continue;
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
  }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

function showdownFigure(img, id) {
  const probe = document.createElement('canvas');
  probe.width = img.width; probe.height = img.height;
  const pc = probe.getContext('2d');
  pc.drawImage(img, 0, 0);
  const box = figureBox(pc.getImageData(0, 0, img.width, img.height).data, img.width, img.height) ?? { left: 0, top: 0, width: img.width, height: img.height };
  const scale = showdownScale(id), w = Math.round(box.width * scale), h = Math.round(box.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(80, w); canvas.height = Math.max(80, h); // at least the PokeRogue trainer cell (80x80)
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, box.left, box.top, box.width, box.height, Math.round((canvas.width - w) / 2), canvas.height - h, w, h);
  return canvas;
}
/** `showdown:<sprite name>` -> sprite name | null */
export const showdownTrainerId = name => (typeof name === 'string' && name.startsWith(SHOWDOWN_TRAINER) && /^[a-z0-9-]+$/.test(name.slice(SHOWDOWN_TRAINER.length))
  ? name.slice(SHOWDOWN_TRAINER.length) : null);

export const trainerKey = name => typeof name === 'string' ? name.trim().toLowerCase().replace(/\.(png|json)$/, '').replace(/[\s-]+/g, '_') : '';

export const isEnemyTrainer = (trainers, key) => !!trainers[key] && !/_back(_pb)?$/.test(key);

export class BattleEncounter {
  constructor(scene) {
    this.scene = scene; this.diagnostics = [];
    this.enemyKey = DEFAULT_TRAINER; this.playerKey = PLAYER_TRAINERS[0]; this.enemyBlack = false; this.playerBlack = false;
    this.enemyKey2 = null; this.enemyBlack2 = false; // a second opposing trainer (drawn beside the first - makeEnemyTrainer)
    this.enemyTrainer = null; this.playerTrainer = null; this.itemTrainer = null;
  }

  async preload({ enemyTrainer, enemyBlack = false, playerTrainer, playerBlack = false, playerSheet = null, enemyTrainer2, enemyBlack2 = false } = {}) {
    this.enemyBlack = enemyBlack; this.playerBlack = playerBlack; this.enemyBlack2 = enemyBlack2;
    const { trainers } = await fieldAtlases();
    const pick = (name, ok, fallback, what) => {
      if (name == null) return fallback;
      const key = trainerKey(name);
      if (ok(key)) return key;
      this.diagnostics.push(`unknown ${what}: ${name}`);
      return fallback;
    };

    const enemyPick = (name, black) => {
      const { sprite, combo } = parseRecolorKey(name);
      if (combo && isEnemyTrainer(trainers, sprite)) return black ? sprite : name;
      return showdownTrainerId(name) ? name : pick(name, key => isEnemyTrainer(trainers, key), DEFAULT_TRAINER, 'trainer');
    };
    this.enemyKey = enemyPick(enemyTrainer, enemyBlack);
    this.enemyKey2 = enemyTrainer2 == null ? null : enemyPick(enemyTrainer2, enemyBlack2);
    this.playerKey = pick(playerTrainer, key => PLAYER_TRAINERS.includes(key) || ['m', 'f'].includes(key), PLAYER_TRAINERS[0], 'player trainer');
    if (['m', 'f'].includes(this.playerKey)) this.playerKey = `trainer_${this.playerKey}_back`;
    const enemy = enemyTrainer != null || this.scene.options.wild === false;
    this.playerSheet = playerSheet;
    await Promise.all([this.loadPlayer(), enemy ? this.loadEnemy() : null]);
  }
  /** My own sheet, else (none, or it cannot be read) PokeRogue's back sprite */
  async loadPlayer() {
    if (this.playerSheet) {
      try { return await this.loadSheet(); } catch (error) {
        this.scene.assets.life.check();
        this.diagnostics.push(`player sheet unavailable (${error?.message ?? error})`);
        this.playerSheet = null;
      }
    }
    await Promise.all([this.load(this.playerKey), this.load(`${this.playerKey}_pb`)]);
  }
  async loadSheet() {
    const s = this.scene;
    if (s.textures.exists(PLAYER_SHEET) && this.playerHand !== undefined) return;
    const img = await s.assets.loadImageOnce(this.playerSheet.src);
    s.assets.life.check();
    const { cell: [w, h], frames, release, hand } = this.playerSheet;
    if (!s.textures.exists(PLAYER_SHEET)) s.textures.addSpriteSheet(PLAYER_SHEET, img, { frameWidth: w, frameHeight: h });
    this.playerTall = tallOf(this.sheetPixels(img, frames), w, h);
    this.playerHand = hand ?? handOf(this.sheetPixels(img, [frames[release - 1]]), w, h);
  }

  sheetPixels(img, frames) {
    const [w, h] = this.playerSheet.cell, cols = Math.floor(img.width / w);
    const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    for (const cell of new Set(frames.map(f => f[0]))) g.drawImage(img, (cell % cols) * w, Math.floor(cell / cols) * h, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  }

  makePlayer(x, feet) {
    const shadow = this.playerBlack && !this.playerSheet ? BLACK_SHADOW.player : null;
    if (!this.playerSheet) return this.makeFigure(this.playerKey, x, feet, shadow);
    const figure = this.makeFigure(PLAYER_SHEET, x, feet - BACK_FEET + SHEET_FEET + sheetLower(this.playerTall, this.playerSheet.cell[1], this.playerHand));
    figure.sprite.setFrame(this.playerSheet.frames[0][0]);
    return figure;
  }
  /** Enemy sprites (both with two opposing trainers) */
  async loadEnemy() {
    await Promise.all([this.loadEnemyKey('enemyKey'), this.enemyKey2 ? this.loadEnemyKey('enemyKey2') : null]);
  }

  async loadEnemyKey(field) {
    const id = showdownTrainerId(this[field]);
    if (!id) return this.load(this[field]);
    try {
      await this.loadShowdown(this[field], id);
    } catch (error) {
      this.scene.assets.life.check();
      this.diagnostics.push(`showdown trainer unavailable: ${id} (${error?.message ?? error})`);
      this[field] = DEFAULT_TRAINER;
      await this.load(this[field]);
    }
  }

  async loadShowdown(key, id) {
    const s = this.scene;
    if (s.textures.exists(key)) return;
    const bytes = await s.assets.fetchBytes(SHOWDOWN_TRAINER_URL(id));
    s.assets.life.check();
    const head = new Uint8Array(bytes, 0, Math.min(8, bytes.byteLength));
    if (![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => head[i] === v)) throw new Error('not a PNG (404?)');
    const objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    try {
      const img = await s.assets.loadImage(objectUrl);
      s.assets.life.check();
      const canvas = showdownFigure(img, id);
      if (!s.textures.exists(key)) s.textures.addCanvas(key, canvas);
    } finally { URL.revokeObjectURL(objectUrl); }
  }

  async load(key) {
    const { trainers } = await fieldAtlases();
    const { sprite, combo } = parseRecolorKey(key);
    const json = atlasJson(trainers[sprite]);
    if (combo) await loadRecoloredAtlas(this.scene.assets, key, `images/trainer/${sprite}.png`, json);
    else await this.scene.assets.image(key, `images/trainer/${key}.png`, json);
    const frames = animFrames(json);
    if (frames.length && !this.scene.anims.exists(key)) {
      this.scene.anims.create({ key, frames: frames.map(frame => ({ key, frame })), frameRate: 24, repeat: -1 });
    }
  }

  picture(who) {
    const s = this.scene, key = who === 'player' ? this.playerKey : this.enemyKey;
    if (!s.textures.exists(key)) return null;
    const texture = s.textures.get(key);
    const frame = texture.get(s.anims.get(key)?.frames[0]?.textureFrame ?? texture.getFrameNames()[0]);
    const canvas = document.createElement('canvas');
    canvas.width = frame.realWidth; canvas.height = frame.realHeight;
    canvas.getContext('2d').drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight,
      frame.x, frame.y, frame.cutWidth, frame.cutHeight);
    return canvas;
  }

  makeFigure(key, x, y, shadow = null) {
    const container = this.scene.add.container(x, y);
    return { container, ...this.addFigure(container, key, 0, shadow) };
  }

  addFigure(container, key, x, shadow = null) {
    const s = this.scene;
    const sprite = s.add.sprite(x, 0, key).setOrigin(0.5, 1);
    const back = shadow ? s.add.sprite(x + shadow.x, shadow.y, key).setOrigin(0.5, 1).setTintFill(0).setAlpha(BLACK_SHADOW.alpha) : null;
    if (back) setColorMatrix(sprite, BLACK);
    const figures = back ? [back, sprite] : [sprite];
    container.add(figures);
    return { sprite, figures };
  }

  makeEnemyTrainer() {
    const s = this.scene, key = this.enemyKey, pair = !!this.enemyKey2, home = pair ? -4 : 0;
    const container = s.add.container(-72, 80);
    const trainer = { container, home, ...this.addFigure(container, key, home, this.enemyBlack ? BLACK_SHADOW.enemy : null) };
    const tintSprite = s.add.sprite(home, 0, key).setOrigin(0.5, 1).setVisible(false);
    container.add(tintSprite); trainer.figures.push(tintSprite);
    if (!pair) return { ...trainer, tintSprite };
    const partner = { key: this.enemyKey2, home: 28, ...this.addFigure(container, this.enemyKey2, 28, this.enemyBlack2 ? BLACK_SHADOW.enemy : null) };
    partner.tintSprite = s.add.sprite(28, 0, this.enemyKey2).setOrigin(0.5, 1).setVisible(false);
    container.add(partner.tintSprite); partner.figures.push(partner.tintSprite);
    return { ...trainer, tintSprite, partner };
  }

  async encounter({ kind = 'trainer', enemy, others = [] } = {}) {
    const s = this.scene;
    s.requireReady();
    if (!['trainer', 'wild'].includes(kind)) throw new Error(`Invalid encounter kind: ${kind}`);
    if (kind === 'wild' && !enemy) throw new Error('Wild encounter needs the enemy MonView');
    const wild = kind === 'wild' ? [{ position: 'enemy', mon: enemy }, ...others] : [];
    for (const { position } of wild) if (teamOf(checkPosition(s.double, position)) !== 'enemy') throw new Error(`Wild mon on the player side: ${position}`);
    await Promise.all([kind === 'trainer' ? this.loadEnemy() : null, this.loadPlayer()]);
    const assets = await Promise.all(wild.map(({ mon }) => s.assets.mon(mon, false)));
    s.life.check();
    const [, arenaPlayer, arenaEnemy] = s.biomeObjects;

    this.playerTrainer?.container.destroy(); this.enemyTrainer?.container.destroy();
    const player = this.playerTrainer = this.makePlayer(406, 186);
    arenaPlayer.x = 300; arenaEnemy.x = -280;
    s.field.addAt(player.container, s.field.getIndex(arenaEnemy) + 1);
    const enemyTargets = [arenaEnemy];
    if (kind === 'trainer') {
      const trainer = this.enemyTrainer = this.makeEnemyTrainer();
      s.field.addAt(trainer.container, s.field.getIndex(player.container) + 1);
      for (const tint of [trainer.tintSprite, trainer.partner?.tintSprite].filter(Boolean)) tint.setTintFill(0).setVisible(true).setAlpha(0.5); // tint(0, 0.5)
      enemyTargets.push(trainer.container);
    } else {

      wild.forEach(({ position, mon }, i) => {
        s.pokemon[position]?.destroy(); s.info[position]?.destroy();
        const pokemon = s.pokemon[position] = new PokemonSprite(s, position, mon, assets[i]);
        (s.info[position] = new BattleInfo(s, false, infoLayout(s.double, position, s.raid))).init(mon);
        pokemon.container.setVisible(true); pokemon.container.x -= ENTER_DISTANCE;
        pokemon.playAnim(); pokemon.tint(0, 0.5);
        enemyTargets.push(pokemon.container);
      });
    }
    s.audio.startBattleMusic(); // doEncounter: audioManager.playBgm
    await Promise.all([
      tween(s, { targets: enemyTargets, x: `+=${ENTER_DISTANCE}`, duration: 2000 }),
      tween(s, { targets: [arenaPlayer, player.container], x: `-=${ENTER_DISTANCE}`, duration: 2000 }),
    ]);
    if (kind === 'trainer') {
      const { tintSprite, figures, partner } = this.enemyTrainer;

      for (const [key, targets] of [[this.enemyKey, figures], ...(partner ? [[partner.key, partner.figures]] : [])]) {
        for (const target of targets) if (this.scene.anims.exists(key)) target.play({ key, repeat: 0, startFrame: 0 });
      }
      const tints = [tintSprite, partner?.tintSprite].filter(Boolean);
      await tween(s, { targets: partner ? tints : tintSprite, alpha: 0, duration: 100, ease: 'Sine.easeOut' });
      for (const tint of tints) tint.setVisible(false).setAlpha(1);
    } else {

      for (const { position, mon } of wild) { s.audio.cry(mon, false, 'appear').catch(() => {}); s.info[position].show().catch(() => {}); }
      await Promise.all(wild.map(({ position }) => s.pokemon[position].untint(100, 'Sine.easeOut')));
    }
  }

  async hideTrainer() {
    const trainer = this.enemyTrainer;
    if (!trainer?.container.visible) return;
    await tween(this.scene, { targets: trainer.container, x: `+=${TRAINER_STEP}`, y: `-=${TRAINER_STEP}`, alpha: 0, ease: 'Sine.easeInOut', duration: 750 });
    trainer.container.setVisible(false);
  }

  async restoreTrainer() {
    const s = this.scene;
    await this.loadEnemy();
    s.life.check();
    this.enemyTrainer?.container.destroy();
    const trainer = this.enemyTrainer = this.makeEnemyTrainer();
    // an anim played once with repeat 0 stops on its last frame
    for (const [key, targets] of [[this.enemyKey, trainer.figures], ...(trainer.partner ? [[trainer.partner.key, trainer.partner.figures]] : [])]) {
      const last = s.anims.get(key)?.frames.at(-1)?.textureFrame;
      if (last !== undefined) for (const target of targets) target.setFrame(last);
    }
    trainer.tintSprite.setVisible(false); trainer.partner?.tintSprite.setVisible(false);
    const { container } = trainer;
    container.setPosition(container.x + ENTER_DISTANCE + TRAINER_STEP, container.y - TRAINER_STEP).setAlpha(0).setVisible(false);
    s.field.addAt(container, s.field.getIndex(s.biomeObjects[2]) + 1); // right above the enemy base (behind mons, as in encounter)
  }

  async itemTrainerIn() {
    const s = this.scene;
    s.requireReady();
    await this.loadPlayer();
    s.life.check();
    this.itemTrainer?.container.destroy();
    const [x, feet] = itemTrainerSpot(s.double);
    const trainer = this.itemTrainer = this.makePlayer(x - ENTER_DISTANCE, feet);
    s.field.addAt(trainer.container, s.field.getIndex(s.biomeObjects[2]) + 1);
    await tween(s, { targets: trainer.container, x, duration: 2000 });
  }

  /** ...and back out to the left the same way (none out: at once) */
  async itemTrainerOut() {
    const trainer = this.itemTrainer;
    if (!trainer) return;
    await tween(this.scene, { targets: trainer.container, x: `-=${ENTER_DISTANCE}`, duration: 2000 });
    trainer.container.destroy();
    if (this.itemTrainer === trainer) this.itemTrainer = null;
  }

  async throwFromPlayer() {
    const s = this.scene, trainer = this.playerTrainer?.container, figures = this.playerTrainer?.figures;
    if (!trainer?.visible) return;
    if (this.playerSheet) return this.throwFromSheet(trainer, this.playerTrainer.sprite);
    const key = `${this.playerKey}_pb`;
    const frame = name => { if (trainer.active) for (const figure of figures) figure.setFrame(name); };
    for (const figure of figures) figure.setTexture(key);
    s.time.delayedCall(562, () => { frame('2'); s.time.delayedCall(64, () => frame('3')); });
    s.tweens.add({ targets: trainer, x: OUT_X, duration: SLIDE_OUT, onComplete: () => trainer.setVisible(false) });
    await delay(s, BALL_AT);
  }

  async throwFromSheet(trainer, sprite) {
    const s = this.scene, { start, slide, ball } = throwTimes(this.playerSheet);
    let at = start;
    for (const [cell, ms] of this.playerSheet.frames) {
      s.time.delayedCall(at, () => { if (trainer.active) sprite.setFrame(cell); });
      at += ms;
    }
    s.tweens.add({ targets: trainer, x: OUT_X, delay: slide, duration: SLIDE_OUT, onComplete: () => trainer.setVisible(false) });
    await delay(s, ball);
    const [w, h] = this.playerSheet.cell, hand = this.playerHand;
    return hand && trainer.active ? { x: trainer.x + hand[0] + 0.5 - w / 2, y: trainer.y + hand[1] + 0.5 - h } : undefined;
  }
}
