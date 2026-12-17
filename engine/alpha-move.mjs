import alphaMoves from '../data/alpha-moves.json' with { type: 'json' };
import alphaLearn from '../data/alpha-learn.json' with { type: 'json' };
import { learnableReader } from '../story/learnable.mjs';
import { inGen, keyIndex, toID } from './mon.mjs';

const otherMoves = learnableReader(alphaLearn);

const seededPick = (seed, list) => list[keyIndex(String(seed), list.length)];

const idsOf = species => [species.id, ...(species.isCosmeticForme ? [toID(species.baseSpecies)] : [])];

export function pickAlphaMove(dex, speciesName, alpha, gen, known = []) {
  const species = dex.species.get(speciesName);
  if (!species.exists) return null;
  const have = new Set(known.map(toID));
  const inBattle = id => { const move = dex.moves.get(id); return move.exists && !move.isZ && !move.isMax && inGen(dex, 'moves', id, gen); };

  const usable = id => inBattle(id) && !have.has(toID(id));
  const id = idsOf(species).find(k => k in alphaMoves.la || k in alphaMoves.za);
  if (id) {
    const game = id in alphaMoves.la && id in alphaMoves.za ? alpha.prefer : id in alphaMoves.la ? 'la' : 'za';
    const original = game === 'la' ? alphaMoves.la[id].filter(inBattle) : [alphaMoves.za[id]].filter(inBattle);
    if (original.length) return seededPick(`${alpha.seed}|${game}`, original);
  }
  for (const k of idsOf(species)) {
    const list = otherMoves(k);
    if (!list) continue;
    const candidates = [...list].filter(usable).sort();
    return candidates.length ? seededPick(`${alpha.seed}|other`, candidates) : null;
  }
  return null;
}

export function withAlphaMove(moves, move) {
  if (!move) return moves;
  return [move, ...moves.filter(m => toID(m) !== move).slice(-3)];
}
