import { isBall } from '../engine/bag.mjs';
import { outcomeOf } from './outcome.mjs';

/** A persistent wild Tera opponent can only be caught after it faints. No balls
 * can be spent during the fight, so the starting inventory is still current. */
export function wildTeraCatchFor(spec, names) {
  if (!spec?.wildTera || !spec.wild || spec.raid) return null;
  const items = spec.bag?.items ?? {};
  const usable = id => isBall(id) && items[id] > 0 && (!spec.bag?.env?.safari || id === 'safariball');
  return {
    balls: () => Object.keys(items).filter(usable).map(id => ({ id, n: items[id], name: names.item(id) })),
    pick(result, ball) {
      if (!result?.wildTeraCatch || result.raid || outcomeOf(result) !== 'win' || !ball || !usable(ball)) return result;
      const { uid, species, ogerponBoss } = result.wildTeraCatch;
      return { ...result, captured: { uid, species, ball, turn: result.turn, wildTera: true, ...(ogerponBoss ? { ogerponBoss: true } : {}) },
        itemsUsed: [...(result.itemsUsed ?? []), { item: ball, turn: result.turn, target: uid }] };
    },
  };
}
