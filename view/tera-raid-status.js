import { addTextObject } from './ui/text.js';

/** A turn counter, not a countdown clock. No Dynamax storm effects. */
export class TeraRaidStatus {
  constructor(scene, { corner = 'right' } = {}) {
    this.scene = scene;
    const x = corner === 'left' ? 1 : 245;
    this.container = scene.add.container(x, -179).setDepth(5);
    scene.ui.add(this.container);
    this.bg = scene.add.rectangle(0, 0, 74, 39, 0x17283f, .95).setOrigin(0).setStrokeStyle(1, 0x8ce4ec);
    this.title = addTextObject(scene, 4, 2, '', 'info', { fontSize: 40, color: '#c5fbff' });
    this.turns = addTextObject(scene, 4, 11, '', 'info', { fontSize: 36, color: '#ffffff' });
    this.cheers = addTextObject(scene, 4, 20, '', 'info', { fontSize: 36, color: '#ffffff' });
    this.charge = addTextObject(scene, 4, 29, '', 'info', { fontSize: 36, color: '#c5fbff' });
    this.checkpoints = addTextObject(scene, 4, 38, '', 'info', { fontSize: 36, color: '#ffffff' });
    this.gauge = scene.add.graphics();
    this.container.add([this.bg, this.title, this.turns, this.cheers, this.charge, this.checkpoints, this.gauge]);
  }
  async show(state = {}) {
    this.state = { stars: 1, turnLimit: 15, turnsLeft: 15, faints: 0, cheersLeft: 3, shield: 0, shieldMax: 0, ...state };
    const s = this.state, words = this.scene.words;
    this.container.setVisible(true);
    this.title.setText(words('own.teraRaidTitle', { n: s.stars }));
    this.turns.setText(words('own.teraRaidTurns', { n: s.turnsLeft, f: s.faints }));
    this.cheers.setText(words('own.teraRaidCheers', { n: s.cheersLeft }));
    const charged = s.teraCharge !== undefined;
    this.bg.setSize(74, charged ? 57 : 39);
    this.charge.setVisible(charged).setText(charged ? words(s.teraUsed ? 'own.teraOrbUsed' : 'own.teraOrbCharge', { n: s.teraCharge }) : '');
    this.checkpoints.setVisible(charged).setText(charged ? words('own.teraCheckpoints', { n: s.checkpointsLeft, total: s.checkpointsTotal }) : '');
    const ratio = s.shieldMax ? Math.max(0, Math.min(1, s.shield / s.shieldMax)) : 0;
    const y = charged ? 49 : 31;
    this.gauge.clear().fillStyle(0x37485e).fillRect(4, y, 66, 4);
    if (ratio) this.gauge.fillStyle(0x79eef3).fillRect(4, y, Math.max(1, Math.round(66 * ratio)), 4);
    this.scene.ui.bringToTop?.(this.container);
  }
  hide() { this.container.setVisible(false); }
  destroy() { this.container.destroy(); }
}
