import { isBall } from '../engine/bag.mjs';
import { outcomeOf } from './outcome.mjs';

export function wildTeraCatchFor(spec, names, readBag = null) {
  if (!spec?.wildTera || !spec.wild || spec.raid) return null;
  let items = spec.bag?.items ?? {};
  const usable = id => isBall(id) && items[id] > 0 && (!spec.bag?.env?.safari || id === 'safariball');
  return {
    async balls() {

      if (readBag) {
        try { items = (await readBag()) ?? {}; } catch (error) { items = {}; console.warn('[poke-battle] 배틀 후 가방', error); }
      }
      return Object.keys(items).filter(usable).map(id => ({ id, n: items[id], name: names.item(id) }));
    },
    pick(result, ball) {
      if (!result?.wildTeraCatch || result.raid || outcomeOf(result) !== 'win' || !ball || !usable(ball)) return result;
      const { uid, species, ogerponBoss } = result.wildTeraCatch;
      return { ...result, captured: { uid, species, ball, turn: result.turn, wildTera: true, ...(ogerponBoss ? { ogerponBoss: true } : {}) },
        itemsUsed: [...(result.itemsUsed ?? []), { item: ball, turn: result.turn, target: uid }] };
    },
  };
}
