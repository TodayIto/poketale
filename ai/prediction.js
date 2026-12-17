import { typeEffectiveness, hpRatio, partyMatchupScores, sortScores } from './matchup.js';
import { moveTargets } from '../director/targets.js';

const alive = p => p && p.hp > 0 && !p.fainted;
const stat = (p, key) => p.isActive ? p.getStat(key, false, key !== 'spe') : p.storedStats[key];
const attacks = p => p.moveSlots.filter(s => s.pp && !(p.isActive && s.disabled)).map(s => p.battle.dex.moves.get(s.id));
const accuracy = m => m.accuracy === true ? 100 : m.accuracy;

export function damage(user, move, target) {
  if (move.category === 'Status' || !alive(target)) return 0;
  const mod = typeEffectiveness(user.battle, move.type, target);
  if (!mod || (move.type === 'Ground' && !target.isGrounded()) ||
      (move.type === 'Water' && target.hasAbility(['waterabsorb', 'stormdrain', 'dryskin'])) ||
      (move.type === 'Fire' && target.hasAbility('flashfire')) ||
      (move.type === 'Electric' && target.hasAbility(['voltabsorb', 'motordrive', 'lightningrod']))) return 0;
  if (move.damage === 'level') return user.level / target.hp;
  const physical = move.category === 'Physical';
  const atk = stat(move.overrideOffensivePokemon === 'target' ? target : user, move.overrideOffensiveStat || (physical ? 'atk' : 'spa'));
  const def = stat(target, move.overrideDefensiveStat || (physical ? 'def' : 'spd'));
  const power = (move.basePower || 45) * (Array.isArray(move.multihit) ? 3 : move.multihit || 1);
  const raw = ((2 * user.level / 5 + 2) * power * atk / def / 50 + 2) * 0.925;
  return raw * mod * (user.hasType(move.type) ? 1.5 : 1) / target.hp;
}

function first(user, target, move) {
  if (move.priority) return move.priority > 0;
  const order = stat(user, 'spe') - stat(target, 'spe');
  return user.battle.field.pseudoWeather.trickroom ? order < 0 : order > 0;
}

const bestHit = (user, target) => Math.max(0, ...attacks(user).map(m => damage(user, m, target)));
const fastKO = (user, target) => attacks(user).some(m => first(user, target, m) && damage(user, m, target) >= 1);
const hazards = side => ['stealthrock', 'spikes', 'stickyweb', 'toxicspikes']
  .reduce((n, key) => n + (side.sideConditions[key] ? side.sideConditions[key].layers || 1 : 0), 0);

export function history(battle, side, bets = []) {
  let turn = 0, opening = false, last = -Infinity;
  const swaps = new Map();
  for (const line of battle.log) {
    if (line.startsWith('|turn|')) { turn = Number(line.slice(6)); opening = true; }
    if (!opening) continue;
    if (/^\|(move|cant|faint|upkeep|drag)\|?/.test(line)) opening = false;
    if (!line.startsWith('|switch|')) continue;
    const slot = line.slice(8, 11);
    if (slot.startsWith(side.id)) last = turn;
    else if (slot.startsWith(side.foe.id)) {
      if (!swaps.has(turn)) swaps.set(turn, new Set());
      swaps.get(turn).add(slot);
    }
  }
  return { age: battle.turn - last, answer: swaps.has(battle.turn - 1),
    frequency: swaps.size / Math.max(1, battle.turn - 1), count: bets.length,
    consecutive: bets.some(b => b.turn >= battle.turn - 1),
    misses: bets.filter(b => b.turn < battle.turn && !swaps.get(b.turn)?.has(b.target)).length };
}

export function betChance(policy, past, probability, loss) {
  const p = policy.bet;
  if (past.consecutive || probability < p.minimum || loss >= p.maxLoss) return 0;
  const rate = p.chance + (past.frequency >= p.frequent ? p.frequentBonus : 0);
  return rate * (1 - Math.max(0, loss) / p.maxLoss) * p.missFactor ** past.misses * p.repeatFactor ** past.count;
}

export function probabilities(rows, temperature) {
  const high = Math.max(...rows.map(r => r.score));
  const weights = rows.map(r => Math.exp((r.score - high) / temperature));
  const total = weights.reduce((s, v) => s + v, 0);
  return rows.map((row, i) => ({ ...row, probability: weights[i] / total }));
}

export function actionScore(user, action, index = 0) {
  if (!alive(user) || action === 'pass') return 0;
  const [kind, n] = action.split(' ');
  const foes = user.foes().filter(alive);
  if (kind === 'switch') {
    const next = user.side.pokemon[Number(n) - 1];
    if (!next || !foes.length) return -5;
    const danger = Math.max(...foes.map(f => Math.min(1, bestHit(f, user))));
    const entry = Math.max(...foes.map(f => Math.min(1, bestHit(f, next))));
    const pressure = Math.max(...foes.map(f => Math.min(1, bestHit(next, f))));
    return -0.55 + 1.45 * (danger - entry) + 0.65 * pressure - 0.25 * hazards(user.side)
      - (foes.some(f => fastKO(user, f)) ? 1.25 : 0) - (hpRatio(user) < 0.25 ? 0.7 : 0);
  }
  const slot = user.moveSlots[Number(n) - 1];
  if (!slot) return 0;
  const move = user.battle.dex.moves.get(slot.id);
  if (move.category === 'Status') {
    if (move.heal) return hpRatio(user) < 0.5 ? 1.15 : -0.5;
    if (move.boosts || move.status) return 0.66;
    return 0.38;
  }
  const targets = index ? [user.getAtLoc(index)].filter(alive) : foes;
  const hits = targets.map(target => {
    const hit = damage(user, move, target);
    return (1.35 * Math.min(1, hit) + (hit >= 1 ? first(user, target, move) ? 1 : 0.4 : 0)) * accuracy(move) / 100;
  });
  if (foes.length > 1 && ['allAdjacentFoes', 'allAdjacent'].includes(move.target)) {
    const ally = user.side.active.find(p => p !== user && alive(p));
    const friendly = move.target === 'allAdjacent' && ally ? Math.min(1, damage(user, move, ally)) : 0;
    return 0.75 * (hits.reduce((a, b) => a + b, 0) - friendly);
  }
  return Math.max(0, ...hits);
}

export function playerMoves(user) {
  if (!alive(user) || user.volatiles?.commanding) return ['pass'];
  const options = [];
  for (const [i, slot] of user.moveSlots.entries()) {
    if (slot.disabled || !slot.pp) continue;
    const move = user.battle.dex.moves.get(slot.id);
    const where = moveTargets(user.battle, user, move.target);
    if (where.choose && user.battle.activePerHalf > 1) {
      for (const t of where.targets) if (!t.ally || move.category === 'Status') options.push(`move ${i + 1} ${t.loc}`);
    } else options.push(`move ${i + 1}`);
  }

  if (!options.length) options.push('default');
  return options;
}

export function joint(sets, limit) {
  let rows = [{ choice: '', score: 0 }];
  for (const set of sets) {
    rows = rows.flatMap(a => set.filter(b => !b.choice.startsWith('switch ') || !a.choice.split(', ').includes(b.choice))
      .map(b => ({ choice: a.choice ? a.choice + ', ' + b.choice : b.choice, score: a.score + b.score })))
      .sort((a, b) => b.score - a.score).slice(0, limit);
  }
  return rows;
}

export function boardBonus(side) {
  const active = side.active.filter(alive), foes = side.foe.active.filter(alive);
  const bench = side.pokemon.filter(p => alive(p) && !p.isActive);
  let total = -0.055 * hazards(side) * Math.min(3, bench.length);
  for (const user of active) {
    if (foes.some(f => fastKO(user, f))) total += 0.43;
    else if (foes.some(f => bestHit(user, f) >= 1)) total += 0.16;
    else total += 0.09 * Math.max(0, ...foes.map(f => Math.min(1, bestHit(user, f))));
  }
  // How many remaining opponents can the reserves still cover?
  for (const enemy of side.foe.pokemon.filter(alive)) {
    if (bench.some(p => bestHit(enemy, p) < 0.5 && bestHit(p, enemy) >= 0.5)) total += 0.065;
  }
  return total;
}

export function switchCost(side, choice, past, policy) {
  let cost = 0;
  for (const [pos, part] of choice.split(', ').entries()) {
    if (!part.startsWith('switch ')) continue;
    const user = side.active[pos], next = side.pokemon[Number(part.slice(7)) - 1];
    const foes = user.foes().filter(alive);
    const incoming = Math.max(0, ...foes.map(f => bestHit(f, next)));
    const safe = incoming < 0.32 && foes.some(f => bestHit(next, f) >= 0.65);
    const debuff = Object.values(user.boosts).some(n => n <= -2) || user.status === 'tox';
    const ace = (user.m.teamSlot ?? side.team.indexOf(user.set)) === side.team.length - 1 && hpRatio(user) > 0.4;
    // With two opponents the incoming slot is exposed to both attacks.
    const tempo = user.battle.activePerHalf > 1 ? policy.doubles.switchCost : policy.switchCost;
    const exposed = user.battle.activePerHalf > 1 && incoming >= 0.65;
    cost += tempo + (exposed ? policy.doubles.exposed : 0) + (past.answer ? 0 : policy.recent[past.age - 1] ?? 0)
      + (hpRatio(user) <= policy.lowHp ? 0.84 : 0) + (side.foe.pokemonLeft === 1 ? 0.23 : 0)
      + (foes.some(f => fastKO(user, f)) ? 0.9 : 0) + 0.09 * hazards(side)
      + (incoming >= 0.7 ? 0.42 : 0) - (safe ? 0.19 : 0) - (debuff || ace ? 0.1 : 0);
  }
  return cost;
}

export function forecast(side, choices, policy) {
  const rows = choices.map(choice => ({
    choice, score: choice.split(', ').reduce((sum, part, i) =>
      sum + actionScore(side.active[i], part, Number(part.split(' ')[2]) || 0), 0),
  }));
  return probabilities(rows, policy.temperature);
}

function moveAt(user, part) {
  const slot = user.moveSlots[Number(part.split(' ')[1]) - 1];
  return slot && user.battle.dex.moves.get(slot.id);
}

export function coverKO(user, choices, target, policy) {
  const best = choices[0];
  if (choices.length < 2 || target.trapped || target.getLockedMove()) return best;
  // Cheap insurance still applies if a switch falls outside the doubles beam.
  const reserves = sortScores(partyMatchupScores(target.battle, target.side, true, target.position)).slice(0, policy.switches);
  if (!reserves.length) return best;
  const replacements = probabilities(reserves.map(({ index }) => ({
    pokemon: target.side.pokemon[index - 1], score: actionScore(target, 'switch ' + index),
  })), policy.temperature);
  const base = moveAt(user, best);
  if (!base) return best;
  const coverage = m => replacements.reduce((n, r) =>
    n + r.probability * Math.min(1, damage(user, m, r.pokemon)), 0);
  let pick = best, score = coverage(base);
  for (const part of choices.slice(1)) {
    const m = moveAt(user, part);
    if (!m || m.priority < base.priority || accuracy(m) < accuracy(base) || m.selfdestruct || m.recoil ||
        (m.flags.charge && !base.flags.charge) || (m.flags.recharge && !base.flags.recharge) ||
        (m.id === 'suckerpunch' || m.id === 'thunderclap') || !damage(user, m, target)) continue;
    const other = coverage(m);
    if (other > score) { pick = part; score = other; }
  }
  return pick;
}

function replacementsFor(foe, replies) {
  const result = [];
  for (const { choice, probability } of replies) {
    const part = choice.split(', ')[foe.position];
    if (!part?.startsWith('switch ')) continue;
    const pokemon = foe.side.pokemon[Number(part.slice(7)) - 1];
    if (alive(pokemon)) result.push({ probability, pokemon });
  }
  return result;
}

export function attackRead(side, rows, pick, replies, policy, past, rng, koPairs) {
  const parts = pick.choice.split(', ');
  for (const [pos, part] of parts.entries()) {
    if (!part.startsWith('move ')) continue;
    const user = side.active[pos], location = Number(part.split(' ')[2]);

    if (user.battle.activePerHalf > 1 && !location) continue;
    const foe = user.getAtLoc(location || 1);
    if (!alive(foe) || user.isAlly(foe)) continue;
    const lethal = (koPairs[pos] ?? []).filter(c => c.split(' ').slice(2).join() === part.split(' ').slice(2).join());
    if (lethal.includes(part)) {
      parts[pos] = coverKO(user, [part, ...lethal.filter(c => c !== part)], foe, policy);
      continue;
    }
    const replacements = replacementsFor(foe, replies);
    const probability = replacements.reduce((n, r) => n + r.probability, 0);
    if (!probability) continue;
    const candidates = rows.filter(row => {
      const other = row.choice.split(', ');
      return other.every((s, i) => i === pos ? s.startsWith('move ') && s.split(' ').slice(2).join() === part.split(' ').slice(2).join() : s === parts[i]);
    });
    const options = [];
    for (const row of candidates) {
      const action = row.choice.split(', ')[pos], m = moveAt(user, action);
      if (!m || m.category === 'Status' || m.flags.charge || m.selfdestruct || m.recoil || m.flags.recharge) continue;
      const stay = row.replies.filter(r => !r.reply.split(', ')[foe.position]?.startsWith('switch '));
      if (!stay.length) continue;
      const value = stay.reduce((n, r) => n + r.probability * r.value, 0) / stay.reduce((n, r) => n + r.probability, 0);
      const hit = Math.min(1, damage(user, m, foe));
      const gain = replacements.reduce((n, r) => n + r.probability * Math.min(1, damage(user, m, r.pokemon)), 0) / probability;
      options.push({ action, value, hit, gain, m });
    }
    const current = options.find(o => o.action === part);
    if (!current || options.length < 2) continue;
    const safe = options.sort((a, b) => b.value - a.value)[0];
    if (current.gain > safe.gain && current.value < safe.value) parts[pos] = safe.action;
    else if (current !== safe) continue;
    if (lethal.includes(safe.action)) continue;
    const attempt = options.filter(o => o.gain >= safe.gain + policy.bet.minGain && o.hit > 0 &&
      typeEffectiveness(user.battle, o.m.type, foe) >= 0.5 && accuracy(o.m) >= accuracy(safe.m))
      .sort((a, b) => b.gain - a.gain)[0];
    if (!attempt) continue;
    const loss = Math.max(0, safe.hit - attempt.hit, safe.value - attempt.value);
    const chance = betChance(policy, past, probability, loss);
    if (chance && rng && rng.int(1000000) < chance * 1000000) {
      parts[pos] = attempt.action;
      return { choice: parts.join(', '), bet: { target: foe.getSlot(), probability, chance, loss } };
    }
  }
  return { choice: parts.join(', ') };
}
