import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { encodeMoveSet } from '../story/learnable.mjs';

const { Dex } = createRequire(import.meta.url)('../vendor/pokemon-showdown/dist/sim/index.js');

export function candidatesOf(dex, species) {
  const own = dex.species.getLearnsetData(species.id)?.learnset;
  const learnset = own ?? (species.baseSpecies !== species.name ? dex.species.getLearnsetData(dex.species.get(species.baseSpecies).id)?.learnset : null);
  if (!learnset) return [];
  return Object.entries(learnset).filter(([id, how]) => {
    const move = dex.moves.get(id);
    if (!move.exists || move.category === 'Status' || move.isZ || move.isMax) return false;
    return how.some(h => /^\d+[MT]/.test(h)) && !how.some(h => /^\d+L/.test(h));
  }).map(([id]) => id).sort();
}

export function buildAlphaLearn(dex = Dex) {
  const out = {};
  for (const species of [...dex.species.all()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (species.num <= 0 || species.isNonstandard === 'CAP' || species.isNonstandard === 'Custom') continue;
    const moves = candidatesOf(dex, species);
    if (moves.length) out[species.id] = moves.join(' ');
  }
  return out;
}

export function alphaLearnTable(dex = Dex) {
  const lists = buildAlphaLearn(dex);
  const moves = [...new Set(Object.values(lists).flatMap(list => list.split(' ')))].sort();
  const index = new Map(moves.map((id, i) => [id, i]));
  const sets = [], seen = new Map(), species = {};
  for (const [id, list] of Object.entries(lists)) {
    const code = encodeMoveSet(list.split(' ').map(m => index.get(m)));
    if (!seen.has(code)) { seen.set(code, sets.length); sets.push(code); }
    species[id] = seen.get(code);
  }
  return { source: 'Showdown learnsets (vendor/pokemon-showdown): attacking moves by TM or tutor, never by level up (tools/build-alpha-learn.mjs)', moves, sets, species };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const table = alphaLearnTable();
  const text = JSON.stringify(table) + '\n';
  writeFileSync(new URL('../data/alpha-learn.json', import.meta.url), text);
  console.log(`data/alpha-learn.json: ${Object.keys(table.species).length} species, ${table.sets.length} sets, ${table.moves.length} moves, ${text.length} bytes`);
}
