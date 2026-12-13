export const BATTLE_STYLES = Object.freeze(['set', 'switch']);

export function installSwitchStyle(battle, spec) {
  if (spec?.battleStyle === 'switch' && !(spec.wild ?? spec.bag?.wild) && battle.gameType === 'singles' && !spec.raid && !spec.titan) {
    battle.storySwitchStyle = { usedFor: null };
  }
}

function trappedNow(battle, pokemon) {
  // The regular turn request cached this before the opponent fainted.
  const previous = pokemon.trapped;
  try {
    pokemon.trapped = false;
    battle.runEvent('TrapPokemon', pokemon);
    return !!pokemon.trapped;
  } finally {
    pokemon.trapped = previous;
  }
}

/** Only a trainer's replacement after a faint grants a free switch. */
export function switchOpportunity(battle, foeUid) {
  const [us, them] = battle.sides, user = us.active[0], fainted = them.active[0];
  if (!battle.storySwitchStyle || battle.ended || battle.requestState !== 'switch' || !us.activeRequest?.wait
    || !them.activeRequest?.forceSwitch?.[0] || !fainted?.fainted || !user?.hp || user.fainted
    || user.getLockedMove()) return null;
  const key = `${battle.turn}:${fainted.m.uid}:${them.totalFainted}`;
  if (battle.storySwitchStyle.usedFor === key) return null;
  const foe = them.pokemon.find(p => p.m.uid === foeUid && p.hp && !p.fainted && !p.isActive);
  const bench = us.pokemon.filter(p => p.hp && !p.fainted && !p.isActive);
  return foe && bench.length && !trappedNow(battle, user) ? { key, foe, user, bench } : null;
}

const NO_ILLUSION_COPY = ['Ogerpon', 'Terapagos'];

const shielded = (battle, pokemon) => pokemon.item === 'abilityshield' && !battle.field.pseudoWeather.magicroom;
const neutralized = (battle, pokemon) => !shielded(battle, pokemon) && battle.getAllActive().some(p => p.ability === 'neutralizinggas'
  && !p.volatiles.gastroacid && !p.transformed && !p.abilityState.ending);

export function announcedFoe(battle, foe) {
  const side = foe.side, fainted = side.active[0];
  if (!fainted || foe.getAbility().id !== 'illusion' || neutralized(battle, foe)) return foe;
  const order = side.pokemon.slice(), at = order.indexOf(foe), pos = fainted.position;
  order[pos] = foe; order[at] = fainted;
  for (let i = order.length - 1; i > pos; i--) {
    const look = order[i];
    if (look.fainted) continue;
    return foe.terastallized && NO_ILLUSION_COPY.includes(look.species.baseSpecies) ? foe : look;
  }
  return foe;
}

export function chooseStyleSwitch(battle, { foe: foeUid, slot = null } = {}) {
  const opportunity = switchOpportunity(battle, foeUid);
  if (!opportunity) return false;
  const side = battle.sides[0], target = slot === null ? null : side.pokemon[slot];
  if (slot !== null && (!Number.isInteger(slot) || !opportunity.bench.includes(target))) return false;

  const look = announcedFoe(battle, opportunity.foe);
  battle.add('-story-switch-offer', opportunity.foe.side.id, look.species.name, look.name);
  if (target) {
    side.choice.actions.push({ choice: 'instaswitch', pokemon: opportunity.user, target, order: 2 });
    side.choice.switchIns.add(slot);
  }
  battle.storySwitchStyle.usedFor = opportunity.key;
  return true;
}
