import { snapshot, restore } from './engine-copy.js';
import { partyMatchupScores, sortScores } from './matchup.js';
import { deriveSeed } from './rng.js';
import { DEFAULT_POLICY } from './policy.js';
import { probabilities, actionScore, attackRead, boardBonus, forecast, history, joint, playerMoves, switchCost } from './prediction.js';

export const aiClock = { now: () => (globalThis.performance?.now?.() ?? Date.now()) };

export function moveChoices(pokemon, suffix = '') {
  if (!pokemon || pokemon.fainted) return [];
  return pokemon.moveSlots.map((slot, i) => (!slot.disabled && slot.pp > 0 ? `move ${i + 1}${suffix}` : null)).filter(Boolean);
}

export function zChoices(battle, pokemon) {
  if (!pokemon || pokemon.fainted) return [];
  return (battle.actions.canZMove(pokemon) ?? []).map((z, i) => (z ? `move ${i + 1} zmove` : null)).filter(Boolean);
}

export function dynamaxChoices(battle, pokemon) {
  if (!pokemon || pokemon.fainted || !pokemon.m.dynamaxAce || pokemon.volatiles['dynamax']) return [];
  const offer = pokemon.getDynamaxRequest();
  return (offer?.maxMoves ?? []).map((m, i) => (m.disabled ? null : `move ${i + 1} dynamax`)).filter(Boolean);
}

/** Top switch candidates by matchup score (PokeRogue getMatchupScore) */
export function switchChoices(battle, side, count = DEFAULT_POLICY.lookahead.switches, position = 0) {
  const scores = partyMatchupScores(battle, side, true, position);
  return sortScores(scores).slice(0, count).map(s => `switch ${s.index}`);
}

export function repliesFor(probe, foe, policy) {
  const limit = policy.doubles, double = probe.activePerHalf > 1;
  const sets = foe.active.map((p, i) => {
    if (!p || p.fainted) return [{ choice: 'pass', score: 0 }];
    const moves = playerMoves(p).map(choice => ({ choice, score: actionScore(p, choice, Number(choice.split(' ')[2])) }));
    if (double) moves.sort((a, b) => b.score - a.score).splice(limit.movesPerSlot);
    if (!p.trapped && !p.getLockedMove()) {
      for (const choice of switchChoices(probe, foe, double ? limit.switchesPerSlot : policy.switches, i)) {
        moves.push({ choice, score: actionScore(p, choice) + (double ? limit.switchScore : 0) });
      }
    }
    return moves.length ? moves : [{ choice: 'default', score: 0 }];
  });
  const choices = double ? joint(sets, limit.replies) : sets[0];
  return probabilities(choices, policy.temperature);
}

export function lookahead({ sim, json, seed, probe, sideId, mine, forcedSwitches, problems, z = false, dynamax = false,
  policy = DEFAULT_POLICY.lookahead, rng, bets = [], koPairs = [], startedAt }) {
  const root = probe.getSide(sideId), double = probe.activePerHalf > 1;
  const past = history(probe, root, bets);
  const theirs = repliesFor(probe, root.foe, policy);
  const likely = replies => replies.slice().sort((a, b) => b.probability - a.probability).slice(0, policy.replies);
  const evaluate = copy => {
    const side = copy.getSide(sideId);
    const free = s => Math.max(0, probe.getSide(s.id).pokemonLeft - s.pokemonLeft) * 0.24;
    return value(copy, sideId) + (copy.ended ? 0 : free(side) - free(side.foe));
  };
  let sims = 0, rejected = 0, late = false;
  const started = startedAt ?? aiClock.now(); // the decision's start when the AI gives it (ai/index.js)
  const overTime = () => (late ||= Number.isFinite(policy.timeLimit) && aiClock.now() - started > policy.timeLimit);
  const turn = (from, branchSeed, choice, reply) => {
    if (sims >= policy.simulations || overTime()) return null;
    sims++;
    const out = play(sim, from, branchSeed, sideId, choice, reply, forcedSwitches);
    if (out.rejected) rejected++;
    else if (out.error) problems.push({ type: 'degraded', what: 'lookahead', choice, reply, error: out.error });
    else if (out.capped) problems.push({ type: 'capped', cap: 'forcedSwitches', limit: forcedSwitches, choice, reply });
    return out.copy ?? null;
  };
  const rows = [], retained = new Set();
  const destroy = copy => { retained.delete(copy); copy.destroy(); };
  const discard = reply => {
    if (!reply.next) return;
    destroy(reply.next.copy);
    reply.next = null;
  };
  try {
    mine.forEach((choice, i) => {
      const replies = [];
      theirs.forEach(({ choice: reply, probability }, j) => {
        const copy = turn(json, deriveSeed('look', ...seed, i, j), choice, reply);
        if (!copy) return;
        retained.add(copy);
        const side = copy.getSide(sideId);
        replies.push({ reply, probability, value: evaluate(copy),
          next: copy.ended || double ? null : { copy, mine: [...moveChoices(side.active[0]), ...(z ? zChoices(copy, side.active[0]) : []),
          ...(dynamax ? dynamaxChoices(copy, side.active[0]) : [])], theirs: forecast(side.foe, moveChoices(side.foe.active[0]), policy) } });
        if (copy.ended || double) destroy(copy);

        const keep = new Set(likely(replies));
        for (const entry of replies) if (!keep.has(entry)) discard(entry);
      });
      if (replies.length) {
        const cost = switchCost(root, choice, past, policy);
        rows.push({ choice, order: i, replies, cost, value: expected(replies) - cost });
      }

      const keep = new Set(rows.slice().sort(rankRows).slice(0, policy.beam));
      for (const row of rows) if (!keep.has(row)) row.replies.forEach(discard);
    });

    if (!rows.length || late) {
      if (late) problems.push({ type: 'timeLimit', at: 'first', limit: policy.timeLimit, sims });
      return null;
    }
    rows.sort(rankRows);
    if (!double && rows.length > 1) {
      for (const row of rows.slice(0, policy.beam)) {
        const projected = likely(row.replies).map((reply, k) => {
          if (!reply.next || !reply.next.mine.length || !reply.next.theirs.length) return reply.value;
          const { copy, mine, theirs } = reply.next;
          const next = copyJson(copy);
          discard(reply);
          let best = -Infinity;
          mine.forEach((choice, e) => {
            const values = [];
            theirs.forEach(({ choice: answer, probability }, p) => {
              const branch = turn(next, deriveSeed('look2', ...seed, row.order, k, e, p), choice, answer);
              if (!branch) return;
              try { values.push({ value: evaluate(branch), probability }); } finally { branch.destroy(); }
            });
            if (values.length) best = Math.max(best, expected(values));
          });
          return best === -Infinity ? reply.value : best;
        });
        // Unexpanded probability mass keeps its first-turn value.
        const ordered = likely(row.replies);
        row.deep = expected(row.replies.map(r => ({ ...r, value: projected[ordered.indexOf(r)] ?? r.value }))) - row.cost;
      }
    }

    if (late) {
      problems.push({ type: 'timeLimit', at: 'second', limit: policy.timeLimit, sims });
      for (const row of rows) delete row.deep;
    }
    const deep = rows.filter(row => row.deep !== undefined);
    const pick = deep.length ? deep.reduce((a, b) => (b.deep > a.deep || (b.deep === a.deep && b.order < a.order) ? b : a)) : rows[0];
    const result = attackRead(root, rows, pick, theirs, policy, past, rng, koPairs);
    return { ...result, sims, rejected, rows: rows.map(r => ({ choice: r.choice, value: round(r.value), ...(r.deep !== undefined ? { deep: round(r.deep) } : {}) })) };
  } finally {
    for (const copy of retained) copy.destroy();
  }
}

const rankRows = (a, b) => b.value - a.value || a.order - b.order;
const round = x => Math.round(x * 1000) / 1000;
const expected = rows => rows.reduce((sum, r) => sum + r.probability * r.value, 0) / rows.reduce((sum, r) => sum + r.probability, 0);

function play(sim, json, seed, sideId, mine, theirs, cap) {
  const copy = restore(sim, json, seed);
  try {
    copy.randomizer = baseDamage => Math.floor(baseDamage * 0.925);
    copy.onEvent('CriticalHit', copy.format, (crit, target, source, move) => move?.willCrit === true);
    const foeId = copy.getSide(sideId).foe.id;
    if (copy.choose(sideId, mine) === false || copy.choose(foeId, theirs) === false) { copy.destroy(); return { rejected: true }; }
    // Tag battles have another two seats. No live choices are read.
    for (const other of copy.sides) if (other.id !== sideId && other.id !== foeId && other.requestState === 'move') {
      if (!copy.choose(other.id, 'default')) { copy.destroy(); return { rejected: true }; }
    }
    for (let filled = 0; !copy.ended; filled++) {
      const pending = copy.sides.filter(side => side.requestState === 'switch' && !side.isChoiceDone());
      if (!pending.length) break;
      if (filled === cap) { copy.destroy(); return { capped: true }; }
      for (const side of pending) copy.choose(side.id, 'default');
    }
    return { copy };
  } catch (error) {
    copy.destroy();
    return { error: String(error?.message || error) };
  }
}

/** Value of the position as seen from sideId */
function value(battle, sideId) {
  const side = battle.getSide(sideId);
  if (battle.ended) {
    const left = s => s.pokemonLeft + (s.allySide?.pokemonLeft ?? 0);
    if (left(side.foe) === 0 && left(side) > 0) return 100;
    if (left(side) === 0 && left(side.foe) > 0) return -100;
    return 0;
  }
  const half = s => teamValue(s) + (s.allySide ? teamValue(s.allySide) : 0);
  return half(side) - half(side.foe);
}

function teamValue(side) {
  let total = 0;
  for (const pokemon of side.pokemon) {
    if (pokemon.fainted || pokemon.hp <= 0) continue;
    total += 1 + pokemon.hp / pokemon.maxhp - (pokemon.status ? (pokemon.status === 'slp' || pokemon.status === 'frz' ? 0.25 : 0.15) : 0);
  }
  for (const active of side.active) if (active && !active.fainted) {
    const b = active.boosts;
    total += 0.04 * Math.max(-6, Math.min(6, b.atk + b.def + b.spa + b.spd + b.spe));
  }
  return total + boardBonus(side);
}

function copyJson(copy) {
  delete copy.randomizer;
  return snapshot(copy);
}
