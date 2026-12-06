/** Turn-based adaptation. No wall-clock timer; all state is serializable. */
export const TERA_STARS = Object.freeze([1, 2, 3, 4, 5, 6, 7]);
export const CHEERS = Object.freeze(['attack', 'defend', 'heal']);
const CHECKPOINTS = [[], [], [], [50], [67, 33], [75, 50, 25], [80, 60, 40, 20], [80, 60, 40, 20]];
export function teraRaidNumbers(stars) {
  if (!TERA_STARS.includes(stars)) throw new Error('Tera raid stars must be an integer from 1 to 7.');
  return { kind: 'tera', hpMultiplier: [0, 2, 3, 4, 6, 8, 10, 12][stars], turnLimit: 15, faintLimit: 4,
    barrierAt: [], barrier: 0, actions: stars >= 5 ? 2 : 1, maxPerTurn: 0, stormAt: [2, 1],
    shield: 0, shieldMax: 0, shieldRaised: false, cheersLeft: 3, attackUntil: 0, defendUntil: 0,
    checkpoints: [...CHECKPOINTS[stars]], nextCheckpoint: 0, checkpointPending: false, teraCharge: 0, teraChargeTurn: 0, teraUsed: false };
}
export function startTeraRaid(battle, boss) {
  if (boss.m.teraRaidStarted) return;
  boss.m.teraRaidStarted = true;
  const share = boss.hp / boss.maxhp;
  boss.maxhp = Math.floor(boss.baseMaxhp * battle.storyRaid.hpMultiplier);
  boss.hp = Math.max(1, Math.floor(boss.maxhp * share));
  battle.add('-heal', boss, boss.getHealth, '[silent]');
  battle.actions.terastallize(boss);
  battle.add('-story-raid', 'tera', boss, battle.storyRaid.stars, 3);
}
function raiseTeraShield(battle, boss) {
  const raid = battle.storyRaid;
  raid.shieldRaised = true;
  raid.shield = raid.shieldMax = Math.max(1, Math.floor(boss.maxhp * .25));
  battle.add('-story-raid', 'shield', boss, raid.shield, raid.shieldMax);
}
/** Also used by Pokemon.damage, so direct recoil and residual damage cannot bypass a lock. */
export function checkpointDamage(battle, damage, boss) {
  const raid = battle.storyRaid;
  if (raid?.kind !== 'tera' || !(damage > 0)) return damage;
  const percent = raid.checkpoints[raid.nextCheckpoint];
  if (percent === undefined) return damage;
  const floor = Math.max(1, Math.ceil(boss.maxhp * percent / 100));
  if (boss.hp - damage <= floor) {
    raid.checkpointPending = true;
    return Math.max(0, boss.hp - floor);
  }
  return damage;
}
export function teraShieldDamage(battle, damage, boss, source, effect) {
  const raid = battle.storyRaid;
  if (!(damage > 0)) return;
  if (raid.shield && effect?.effectType === 'Move' && source?.side !== boss.side) {
    const factor = source?.terastallized ? (effect.type === source.terastallized ? .75 : .35) : .2;
    damage = Math.max(1, Math.floor(damage * factor));
    damage = checkpointDamage(battle, damage, boss);
    raid.shield = Math.max(0, raid.shield - Math.min(damage, boss.hp));
    battle.add('-story-raid', 'shieldhp', boss, raid.shield, raid.shieldMax);
    if (!raid.shield) battle.add('-story-raid', 'shieldbreak', boss);
  }
  return damage;
}
export function chargeTeraOrb(battle, damage, target, source, move) {
  const raid = battle.storyRaid;
  if (raid?.kind !== 'tera' || raid.teraUsed || raid.teraCharge >= 3 || raid.teraChargeTurn === battle.turn
    || !(damage > 0) || target?.side.n !== 1 || source?.side.n !== 0 || source.m.partner
    || move?.effectType !== 'Move' || move.category === 'Status') return;
  raid.teraCharge++;
  raid.teraChargeTurn = battle.turn;
  battle.add('-story-raid', 'charge', raid.teraCharge, 'gain');
}
export function teraChargeReady(battle, pokemon) {
  const raid = battle.storyRaid;
  if (!pokemon) return false;
  return raid?.kind !== 'tera' || pokemon.side.n !== 0 || (!pokemon.m.partner && !raid.teraUsed && raid.teraCharge >= 3);
}
export function spendTeraCharge(battle, pokemon) {
  const raid = battle.storyRaid;
  if (raid?.kind !== 'tera' || pokemon.side.n !== 0 || !pokemon.terastallized || raid.teraUsed) return;
  raid.teraUsed = true;
  raid.teraCharge = 0;
  battle.add('-story-raid', 'charge', 0, 'used');
}
/** Resolve once after the whole action, never between the hits of a multi-hit move. */
export function finishTeraCheckpoint(battle, extraMoves) {
  const raid = battle.storyRaid, boss = battle.sides[1]?.active[0];
  if (raid?.kind !== 'tera' || !raid.checkpointPending || battle.ended || !boss?.hp) return;
  const percent = raid.checkpoints[raid.nextCheckpoint++];
  raid.checkpointPending = false;
  battle.add('-story-raid', 'checkpoint', boss, raid.nextCheckpoint, raid.checkpoints.length, percent);
  const allies = battle.sides[0].active.filter(p => p?.hp && !p.fainted);
  const choices = [];
  if (!raid.shieldRaised) choices.push('shield');
  if (allies.some(p => Object.values(p.boosts).some(Boolean))) choices.push('reset');
  if (boss.status || Object.values(boss.boosts).some(n => n < 0)) choices.push('cleanse');
  if (!raid.teraUsed && raid.teraCharge > 0) choices.push('steal');
  const action = choices.length ? battle.sample(choices) : 'extra';
  if (action === 'shield') return raiseTeraShield(battle, boss);
  if (action === 'extra') {
    // A normal queued move preserves targeting, abilities, fainting and forced switches.
    // Struggle remains a usable fallback even if every move slot is disabled/blocked.
    const moveid = extraMoves.length ? battle.sample(extraMoves).id : 'struggle';
    battle.queue.list.unshift(...battle.queue.resolveAction({ choice: 'move', pokemon: boss, moveid,
      targetLoc: 0, order: 199, storyRaidExtra: true }, true));
    return;
  }
  battle.add('-story-raid', action, boss);
  if (action === 'reset') {
    for (const ally of allies) {
      if (!Object.values(ally.boosts).some(Boolean)) continue;
      ally.clearBoosts();
      battle.add('-clearboost', ally, '[silent]');
    }
  } else if (action === 'cleanse') {
    if (Object.values(boss.boosts).some(n => n < 0)) {
      for (const stat of Object.keys(boss.boosts)) if (boss.boosts[stat] < 0) boss.boosts[stat] = 0;
      battle.add('-clearnegativeboost', boss, '[silent]');
    }
    if (boss.status) boss.cureStatus();
  } else if (action === 'steal') {
    raid.teraCharge--;
    battle.add('-story-raid', 'charge', raid.teraCharge, 'steal');
  }
}
export function chooseCheer(side, kind) {
  const raid = side.battle.storyRaid, index = side.getChoiceIndex(), pokemon = side.active[index];
  const pending = side.choice.actions.filter(a => a.storyCheer).length;
  if (raid?.kind !== 'tera' || side.n !== 0 || side.requestState !== 'move' || !CHEERS.includes(kind)
    || !pokemon || pokemon.fainted || !pokemon.hp || raid.cheersLeft <= pending) {
    return side.emitChoiceError("Can't cheer: no available Tera raid cheer for this slot.");
  }
  side.choice.actions.push({ choice: 'event', event: `StoryCheer${kind}`, order: 103, priority: 0, pokemon, side, storyCheer: kind });
  return true;
}
export function doCheer(battle, pokemon, kind) {
  const raid = battle.storyRaid;
  if (raid?.kind !== 'tera' || !pokemon?.hp || pokemon.side.n !== 0 || raid.cheersLeft <= 0) return;
  raid.cheersLeft--;
  battle.add('-story-raid', 'cheer', pokemon, kind, raid.cheersLeft);
  if (kind !== 'heal') { raid[`${kind}Until`] = battle.turn + 2; return; }
  for (const ally of pokemon.side.active) {
    if (!ally?.hp || ally.fainted) continue;
    battle.heal(Math.max(1, Math.floor(ally.maxhp * .3)), ally, pokemon, battle.dex.conditions.get('healbell'));
    if (ally.status) ally.cureStatus();
    if (ally.removeVolatile('confusion')) battle.add('-end', ally, 'confusion');
  }
}
export function cheerDamage(battle, damage, source, target) {
  const raid = battle.storyRaid;
  if (raid?.kind !== 'tera') return;
  let factor = 1;
  if (source?.side.n === 0 && raid.attackUntil >= battle.turn) factor *= 1.5;
  if (target?.side.n === 0 && raid.defendUntil >= battle.turn) factor *= 2 / 3;
  return battle.chainModify(factor);
}
