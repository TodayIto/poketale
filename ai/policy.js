const freeze = value => {
  for (const inner of Object.values(value)) if (inner && typeof inner === 'object') freeze(inner);
  return Object.freeze(value);
};

export const DEFAULT_POLICY = freeze({

  bossHeal: {
    /** Used when the active Pokemon's HP ratio is at or below this */
    hpBelow: 0.25,

    byTopLevel: [
      { below: 30, item: 'superpotion', count: 1 },
      { below: 50, item: 'hyperpotion', count: 2 },
      { below: Infinity, item: 'fullrestore', count: 2 },
    ],
  },

  megaAsap: true,

  tera: { bossTrainer: 'ace', trainer: 'never' },

  zMove: { use: true, spare: ['hard', 'max', 'hidden'] },

  dynamax: { use: false, hold: ['hard', 'max'] },

  aceSlot: teamSize => teamSize - 1,

  forcedSwitches: 4,

  lookahead: {
    // Fixed work limits, independent of the speed of the host.
    switches: 2, beam: 2, replies: 2, simulations: 100,

    timeLimit: 3000,
    doubles: { movesPerSlot: 3, switchesPerSlot: 1, ours: 6, replies: 3, switchCost: 1.05, exposed: 0.95, switchScore: -0.8 },
    temperature: 0.48,
    switchCost: 0.36, recent: [0.95, 0.50, 0.22], lowHp: 0.25,
    bet: { minimum: 0.32, chance: 0.23, maxLoss: 0.38, missFactor: 0.35,
      frequent: 0.25, frequentBonus: 0.06, repeatFactor: 0.65, minGain: 0.18 },
  },

  partner: { difficulty: 'hard' },
});

export function bossHealItems(levels, policy = DEFAULT_POLICY) {
  const top = Math.max(0, ...levels);
  const { item, count } = policy.bossHeal.byTopLevel.find(row => top < row.below);
  return { item, count };
}
