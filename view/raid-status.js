import { tween, delay } from './lifetime.js';
import { fixed } from './game-speed.js';
import { raidTextures, RAID_THEME, CRYSTAL, TERA_CRYSTAL } from './ui/raid-art.js';
import { boxFrame } from './ui/cut-box.js';
import { themeOf, themeColors } from './ui/theme.js';
import { RED_TINT } from './ui/compact-box.js';

const TOP = -180; // ui containers: y up from the bottom edge
const range = n => [...Array(Math.max(0, n)).keys()];
const hex = color => parseInt(color.slice(1), 16);

export const INFO = Object.freeze({ width: 49, height: 32 });

export const INFO_SPOTS = Object.freeze({ right: Object.freeze({ x: 270, y: 1 }), left: Object.freeze({ x: 1, y: 1 }) });
const STARS = { x: 5, y: 4, step: 8, count: 5 };
const TICKS = { x: 5, y: 13, step: 4, width: 3, height: 6, most: 10 };
const BAND = { x: 3, y: 12, width: 43, height: 8 }; // the wind stripes, behind the ticks
const BALLS = { x: 5, y: 21, step: 9, count: 4 };
const TERA_ICON_SCALE = 0.75;
const TERA_ROW = {
  balls: { ...BALLS, x: 18, y: 13.5, step: 7, scale: TERA_ICON_SCALE },
  turns: { x: 3, y: 13, step: 6, count: 2 },
  cheers: { x: 5, y: 22.5, step: 6.5, count: 3, scale: TERA_ICON_SCALE },
  orb: { x: 27, y: 23, step: 6.5, count: 3, scale: TERA_ICON_SCALE },
};

const STORM = [null, 'MOVE_PP_NEAR_EMPTY', 'MOVE_PP_EMPTY'];
const FLOW = [0, 100, 60];
const BLINK = Object.freeze({ on: 400, off: 200 });
const SHAKE = Object.freeze({ step: 40, moves: [1, -1, 1, -1, 1, -1] });
/** the last storm stage (the ticks blink) */
const STORM_LAST = 2;

export const stormStage = (turnsLeft, faints = 0) => Math.max(turnsLeft >= 1 && turnsLeft <= 2 ? 3 - turnsLeft : 0, faints >= 3 ? STORM_LAST : 0);

const CRYSTAL_K = CRYSTAL.K, CRYSTAL_P = CRYSTAL.M; // the barrier bar's red-pink (view/ui/z-art.js DMAX_RED)
const TIMES = Object.freeze({ floor: 150, tick: 60, ball: 40 });

export const BREAK_SOUND = 'se/egg_crack.wav';

async function shake(scene, target, key = 'x') {
  const base = target[key];
  for (const d of SHAKE.moves) { target[key] = base + d; await delay(scene, SHAKE.step); }
  target[key] = base;
}

export class RaidInfoBox {
  constructor(scene, parent, { x, y }, { tera = false } = {}) {
    this.scene = scene; this.tera = tera;
    raidTextures(scene);
    const c = this.container = scene.add.container(x, TOP + y);
    this.x = x;
    const frame = boxFrame(scene, INFO.width, INFO.height);
    this.frame = frame ? scene.add.image(0, 0, frame.key).setOrigin(0) : scene.add.rectangle(0, 0, INFO.width, INFO.height, hex(this.colors.E)).setOrigin(0);
    const icons = ({ x, y, step, count, scale = 1 }, key, frame) =>
      range(count).map(i => scene.add.image(x + step * i, y, key, frame).setOrigin(0).setScale(scale));
    this.stars = icons(tera ? { ...STARS, count: 7 } : STARS, 'raid_star', 'off');
    const ball = scene.textures.exists('pb_tray_ball');
    this.balls = ball ? icons(tera ? TERA_ROW.balls : BALLS, 'pb_tray_ball', 'ball') : [];
    c.add(this.frame);
    if (tera) {
      this.turns = icons(TERA_ROW.turns, 'numbers', '0').map(digit => digit.setScale(0.75));
      this.cheers = icons(TERA_ROW.cheers, 'raid_cheer', 'off');
      this.orb = icons(TERA_ROW.orb, 'raid_orb', 'off');
      c.add([...this.turns, ...this.cheers, ...this.orb]);
    } else {
      this.wind = scene.add.graphics();
      this.ticks = scene.add.graphics();
      c.add([this.wind, this.ticks]);
    }
    c.add([...this.stars, ...this.balls]);
    parent.add(c);
    this.state = null; this.stage = 0; this.offset = 0; this.blink = 0; this.flashing = null; this.timers = [];
  }
  get colors() { return RAID_THEME[themeOf(this.scene)] ?? RAID_THEME.plugin; }

  async update(next, { instant = false } = {}) {
    const prev = this.state;
    this.state = { ...next };
    // The story boss has three phases and two orb charges. No raid clock,
    // faint counter or cheers. Its shield uses the ordinary Tera gauge.
    if (next.phase) {
      // The ordinary enemy HP box occupies the left side in this encounter.
      this.container.x = this.x = INFO_SPOTS.right.x;
      this.stars.forEach((star, i) => star.setVisible(i < 3).setPosition(12 + 9 * i, next.orb ? 6 : 12).setFrame(i < next.phase ? 'on' : 'off'));
      for (const icon of [...this.balls, ...this.turns, ...this.cheers]) icon.setVisible(false);
      this.orb.forEach((icon, i) => icon.setVisible(next.orb && i < 2).setPosition(16 + 10 * i, 18)
        .setFrame(next.teraUsed ? 'used' : i < next.teraCharge ? 'on' : 'off'));
      return;
    }
    const count = Math.max(STARS.count, next.stars), compact = this.tera && count > STARS.count;
    this.stars.forEach((star, i) => {
      star.setFrame(i < next.stars ? 'on' : 'off');
      if (this.tera) star.setVisible(i < count).setPosition(compact ? 4 + 6 * i : STARS.x + STARS.step * i, compact ? 5 : STARS.y).setScale(compact ? 0.75 : 1);
    });
    const jobs = [];
    if (!prev || instant || this.tera) {
      this.balls.forEach((ball, i) => ball.setFrame(i < next.faints ? 'faint' : 'ball'));
    }
    if (this.tera) {
      const digits = String(next.turnsLeft).padStart(this.turns.length);
      this.turns.forEach((digit, i) => digit.setVisible(digits[i] !== ' ').setFrame(digits[i] === ' ' ? '0' : digits[i]));
      this.cheers.forEach((icon, i) => icon.setFrame(i < next.cheersLeft ? 'on' : 'off'));
      this.orb.forEach((cell, i) => cell.setFrame(next.teraUsed ? 'used' : i < next.teraCharge ? 'on' : 'off'));
      return;
    }
    const stage = stormStage(next.turnsLeft, next.faints);
    if (prev && !instant) {
      if (next.turnsLeft < prev.turnsLeft) jobs.push(this.dropTicks(next.turnsLeft, prev.turnsLeft));
      if (next.faints > prev.faints) jobs.push(...range(next.faints - prev.faints).map(i => this.faintBall(prev.faints + i)));
      if (stage > this.stage) jobs.push(shake(this.scene, this.container));
    }
    if (stage !== this.stage) { this.stage = stage; this.startTimers(); this.scene.dynamax?.setStorm?.(stage); }
    else if (!prev) this.scene.dynamax?.setStorm?.(stage);
    this.drawTicks(); this.drawWind();
    await Promise.all(jobs);
  }

  startTimers() {
    for (const timer of this.timers) timer.remove();
    this.timers = [];
    const time = this.scene.time;
    if (!this.stage || !time?.addEvent) return;
    this.timers.push(time.addEvent({ delay: fixed(FLOW[this.stage]), loop: true, callback: () => { this.offset = (this.offset + 1) % 4; this.drawWind(); } }));
    if (this.stage === STORM_LAST) { // on 400 / off 200: three steps of 200
      this.blink = 0;
      this.timers.push(time.addEvent({ delay: fixed(BLINK.off), loop: true, callback: () => { this.blink = (this.blink + 1) % 3; this.drawTicks(); } }));
    }
  }

  drawTicks() {
    const { turnLimit, turnsLeft } = this.state, n = Math.min(TICKS.most, turnLimit), colors = this.colors;
    const lit = this.stage ? themeColors(this.scene, STORM[this.stage])[0] : colors.T;
    const blinkOff = this.stage === STORM_LAST && this.blink === 2;
    const g = this.ticks.clear();
    for (let i = 0; i < n; i++) {
      const color = this.flashing?.includes(i) ? '#ffffff' : i < turnsLeft && !blinkOff ? lit : colors.E;
      g.fillStyle(hex(color)).fillRect(TICKS.x + TICKS.step * i, TICKS.y, TICKS.width, TICKS.height);
    }
  }

  /** 1px "/" lines every 4px, flowing left (a 4x8 tile) */
  drawWind() {
    const g = this.wind.clear();
    if (!this.stage) return;
    g.fillStyle(hex(themeColors(this.scene, STORM[this.stage])[1]));
    for (let y = 0; y < BAND.height; y++) for (let x = 0; x < BAND.width; x++) if ((x + this.offset) % 4 === 3 - (y >> 1)) g.fillRect(BAND.x + x, BAND.y + y, 1, 1);
  }

  /** the ticks going out: white 60ms, then empty (no blend) */
  async dropTicks(from, to) {
    this.flashing = range(to - from).map(i => from + i);
    this.drawTicks();
    await delay(this.scene, TIMES.tick);
    this.flashing = null;
    this.drawTicks();
  }

  async faintBall(i) {
    const ball = this.balls[i];
    if (!ball) return;
    await tween(this.scene, { targets: ball, y: BALLS.y + 1, duration: TIMES.ball });
    ball.setFrame('faint');
    await tween(this.scene, { targets: ball, y: BALLS.y, duration: TIMES.ball });
  }

  destroy() { for (const timer of this.timers) timer.remove(); this.timers = []; this.container.destroy(); }
}

function bossGeometry(info) {
  const barHeight = info.hp?.height || 2;
  if (info.compact && info.frame && info.hpHolder) {
    const f = info.frame, h = info.hpHolder;
    return { bottom: f.y + f.height, barLeft: h.x, barTop: h.y, barWidth: info.hp.width * h.scaleX, barHeight };
  }
  const b = info.box;
  return { bottom: b.y + b.height * (1 - b.originY), barLeft: info.hp.x, barTop: info.hp.y, barWidth: info.hp.width, barHeight };
}

export const BAR = Object.freeze({ gap: 1, height: 3, below: 1 });
export const BAR_COLORS = Object.freeze({ live: CRYSTAL_K, edge: CRYSTAL_P, broken: '#9a9a9a', flash: '#ffffff' });
const BAR_TIMES = Object.freeze({ flash: 90, fill: 50, hide: 250 });

export function barCells(width, n) {
  if (!(n > 0)) return [];
  const room = Math.max(n, Math.round(width) - BAR.gap * (n - 1)), base = Math.floor(room / n), extra = room - base * n;
  const out = [];
  for (let i = 0, x = 0; i < n; i++) { const w = base + (i < extra ? 1 : 0); out.push({ x, w }); x += w + BAR.gap; }
  return out;
}

export class BarrierGauge {
  constructor(scene, boss = () => scene.info?.enemy, { tera = false } = {}) {
    this.scene = scene; this.boss = boss; this.tera = tera;
    this.bars = 0; this.max = 0; this.ratio = null; this.parts = null; this.flashing = new Set();
    this.follow = () => this.place();
    raidTextures(scene);
  }

  attach() {
    const s = this.scene, info = this.boss();
    if (!info?.container?.scene || !this.max) return null;
    if (this.parts && this.parts.bar.scene && this.parts.bar.parentContainer === info.container) return this.parts;
    this.detach();
    const bar = s.add.graphics();
    info.container.add(bar);
    const floor = this.tera ? null : s.add.image(0, 0, 'raid_floor', 'mark').setOrigin(0).setVisible(false);
    if (floor) info.container.add(floor);
    this.parts = { info, bar, floor };
    s.events?.on?.('postupdate', this.follow);
    this.place();
    return this.parts;
  }

  detach() {
    this.scene.events?.off?.('postupdate', this.follow);
    if (this.parts) { this.parts.bar.destroy(); this.parts.floor?.destroy(); }
    this.parts = null;
  }

  place() {
    const p = this.parts;
    if (!p?.bar.scene || !p.info.container?.scene) return;
    const g = bossGeometry(p.info);
    if (this.width !== Math.round(g.barWidth)) { this.width = Math.round(g.barWidth); this.draw(); }
    p.bar.setPosition(Math.round(g.barLeft), Math.round(g.barTop + g.barHeight + BAR.below));
    if (this.ratio !== null) p.floor.setPosition(g.barLeft + Math.floor(g.barWidth * this.ratio), g.barTop - 1);
  }

  draw() {
    const p = this.parts;
    if (!p?.bar.scene) return;
    const g = p.bar.clear();
    barCells(this.width ?? 0, this.max).forEach(({ x, w }, i) => {
      const flash = this.flashing.has(i), live = i < this.bars;
      const fill = this.tera ? Math.max(1, Math.round(w * this.shieldRatio)) : flash || live ? w : 0;
      if (fill < w) g.fillStyle(hex(BAR_COLORS.broken)).fillRect(x, 0, w, BAR.height);
      if (!fill) return;
      const color = this.tera ? TERA_CRYSTAL.t : flash ? BAR_COLORS.flash : BAR_COLORS.live;
      const edge = this.tera ? TERA_CRYSTAL.u : BAR_COLORS.edge;
      g.fillStyle(hex(color)).fillRect(x, 0, fill, BAR.height);
      if (!flash) g.fillStyle(hex(edge)).fillRect(x, BAR.height - 1, fill, 1);
    });
  }

  updateShield(shield, shieldMax) {
    this.shieldRatio = shield > 0 && shieldMax > 0 ? Math.min(1, shield / shieldMax) : 0;
    this.max = this.shieldRatio > 0 ? 1 : 0;
    if (!this.max) { this.detach(); return; }
    const parts = this.attach();
    if (parts) { parts.bar.setVisible(true); this.draw(); }
  }

  async update(bars, { instant = false } = {}) {
    const prev = this.bars;
    this.bars = bars;
    if (bars > 0 && (prev === 0 || !this.parts)) {
      if (prev === 0) {
        this.max = bars;
        const mon = this.boss()?.mon, ratio = mon?.maxhp ? mon.hp / mon.maxhp : 1;
        this.ratio = ratio < 1 ? ratio : null; // a barrier at full HP (its turn came first): no mark
      }
      return this.appear(instant);
    }
    if (bars === prev || !this.max || !this.attach()) return;
    if (bars < prev) await this.breakCells(bars, prev, instant);
    if (bars === 0) await this.vanish(instant);
  }

  async appear(instant) {
    const p = this.attach();
    if (!p) return;
    const s = this.scene;
    this.place();
    p.floor.setVisible(this.ratio !== null).setAlpha(1);
    p.bar.setVisible(true);
    if (instant) { this.draw(); return; }
    // the cells fill red from the left
    const total = this.bars;
    for (let n = 0; n <= total; n++) {
      this.bars = n; this.draw();
      if (n < total) await delay(s, BAR_TIMES.fill);
    }
  }

  async breakCells(to, from, instant) {
    if (instant) { this.draw(); return; }
    const s = this.scene, list = range(from - to).map(i => to + i);
    s.audio?.play?.(BREAK_SOUND)?.catch?.(() => {});
    list.forEach(i => this.flashing.add(i));
    this.draw();
    await Promise.all([delay(s, BAR_TIMES.flash), shake(s, this.parts.info.container)]);
    list.forEach(i => this.flashing.delete(i));
    this.draw();
  }

  /** no barrier: the bar (all grey) and the floor mark go */
  async vanish(instant) {
    const p = this.parts, s = this.scene;
    if (!instant) await Promise.all([delay(s, BAR_TIMES.hide), tween(s, { targets: p.floor, alpha: 0, duration: TIMES.floor })]);
    this.detach();
    this.max = 0; this.ratio = null;
  }

  destroy() { this.detach(); }
}

/** The raid status box and the gauge attached to the boss's info box. */
export class RaidStatus {
  constructor(scene, { corner = 'right', tera = false } = {}) {
    this.scene = scene; this.tera = tera;
    this.container = scene.add.container(0, 0).setDepth(5);
    scene.ui.add(this.container);
    this.info = new RaidInfoBox(scene, this.container, INFO_SPOTS[tera ? 'left' : corner] ?? INFO_SPOTS.right, { tera });
    this.gauge = new BarrierGauge(scene, undefined, { tera });
  }

  /** instant: no animation when restoring a battle. */
  async show({ phase, orb, stars = this.scene.raid?.stars ?? (this.tera ? 1 : 0), turnLimit = this.scene.raid?.turnLimit ?? (this.tera ? 15 : 10),
    turnsLeft = turnLimit, bars = 0, faints = 0, cheersLeft = 3, teraCharge = 0, teraUsed = false, shield = 0, shieldMax = 0 } = {}, { instant = false } = {}) {
    this.state = { ...(phase && { phase, orb }), stars, turnLimit, turnsLeft, bars, faints, ...(this.tera && { cheersLeft, teraCharge, teraUsed, shield, shieldMax }) };
    this.container.setVisible(true);
    this.scene.ui.bringToTop?.(this.container);
    await Promise.all([this.info.update(this.state, { instant }), this.tera ? this.gauge.updateShield(shield, shieldMax) : this.gauge.update(bars, { instant })]);
  }

  hide() { this.container.setVisible(false); if (this.tera) this.gauge.parts?.bar.setVisible(false); }
  destroy() { this.gauge.destroy(); this.info.destroy(); this.container.destroy(); }
}
