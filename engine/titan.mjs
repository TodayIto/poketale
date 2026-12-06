import { doublesFormat, hasDoubles, DEFAULT_FORMAT } from './rules.mjs';
import { startsFainted } from './initial-state.mjs';
import { OWNED_SIDE, ownerBench, slotOwner, missingReviveTarget } from './owned-slots.mjs';

export function titanShape(spec) {
  if (!spec.wild || spec.raid || spec.wildTera || spec.foePartner || spec.p2?.team?.length !== 1
    || !spec.partner?.team?.length || !spec.partner.name || Array.isArray(spec.partner) || spec.partners?.length > 1) {
    throw new Error('Titan battles require one wild boss and one partner trainer, without raid or wild Tera rules.');
  }
  if (!hasDoubles(spec.formatid || DEFAULT_FORMAT)) throw new Error('Titan partner battles require Generation 3 or later battle mechanics.');
  const teams = [spec.p1.team, spec.partner.team.map(p => ({ ...p, partner: spec.partner.name }))];
  const alive = teams.map(team => team.filter(p => !startsFainted(p)));
  if (alive.some(team => !team.length) || startsFainted(spec.p2.team[0])) throw new Error('Each Titan battle participant needs a usable Pokémon.');
  const team = [...alive.map(list => list[0]), ...alive.flatMap(list => list.slice(1)), ...teams.flatMap(list => list.filter(startsFainted))];
  return { kind: 'titan', owners: [null, spec.partner.name], seats: { p1: { ...spec.p1, team }, p2: spec.p2 } };
}

const base = (self, scripts, name) => scripts?.[name] ?? Object.getPrototypeOf(self)[name];
const TITAN_RULES = {
  onBegin() {
    if (!this.storyTitan) throw new Error('Titan format requires spec.titan.');
    this.sides[0].active = [null, null];
    this.sides[0].slotConditions = [{}, {}];
    this.sides[1].active = [null];
    this.sides[1].slotConditions = [{}];
  },
  onSwitchIn(pokemon) {
    if (pokemon.side.n !== 1 || pokemon.m.titanHpScale) return;
    pokemon.m.titanHpScale = 2;
    pokemon.baseMaxhp *= 2;
    pokemon.maxhp *= 2;
    pokemon.hp *= 2;
    this.add('-heal', pokemon, pokemon.getHealth, '[silent]');
  },
  onTryMove(pokemon, target, move) {
    // Slots belong to trainers; Ally Switch cannot exchange ownership.
    if (move.id !== 'allyswitch' && !(move.id === 'revivalblessing' && missingReviveTarget(pokemon))) return;
    this.add('-fail', pokemon);
    this.attrLastMove('[still]');
    return null;
  },
  onUpdate(pokemon) {
    if (pokemon.side.n === 0 && pokemon.switchFlag && pokemon.switchFlag !== 'revivalblessing'
      && !ownerBench(pokemon.side, slotOwner(pokemon.side, pokemon.position)).length) pokemon.switchFlag = false;
  },
};

const TITAN_BATTLE = {
  checkFainted() {
    const result = base(this, this.dex.data.Scripts, 'checkFainted').call(this);
    // The other trainer's bench cannot keep an exhausted slot requesting replacements.
    for (const [i, pokemon] of this.sides[0].active.entries()) {
      if (pokemon?.switchFlag && pokemon.switchFlag !== 'revivalblessing'
        && !ownerBench(this.sides[0], slotOwner(this.sides[0], i)).length) pokemon.switchFlag = false;
    }
    return result;
  },
};

const TITAN_ACTIONS = {
  dragIn(side, pos) {
    if (side.n !== 0) return base(this, this.battle.dex.data.Scripts.actions, 'dragIn').call(this, side, pos);
    const old = side.active[pos];
    const bench = ownerBench(side, slotOwner(side, pos));
    if (!old?.hp || !bench.length) return false;
    const pokemon = this.battle.sample(bench);
    if (!this.battle.runEvent('DragOut', old)) return false;
    return this.switchIn(pokemon, pos, null, true);
  },
};
const TITAN_POKEMON = {
  updateMaxHp() {
    if (!this.m.titanHpScale) return base(this, this.battle.dex.data.Scripts.pokemon, 'updateMaxHp').call(this);
    const next = this.battle.statModify(this.species.baseStats, this.set, 'hp') * this.m.titanHpScale;
    if (next === this.baseMaxhp) return;
    this.baseMaxhp = next;
    const maxhp = this.volatiles.dynamax ? 2 * next : next;
    this.hp = this.hp <= 0 ? 0 : Math.max(1, maxhp - (this.maxhp - this.hp));
    this.maxhp = maxhp;
    if (this.hp) this.battle.add('-heal', this, this.getHealth, '[silent]');
  },
};

export function titanFormat(sim, format) {
  const [id, rules] = doublesFormat(format).split('@@@'), titan = id.replace('doubles', 'titan');
  const formats = sim.Dex.formats;
  if (!formats.rulesetCache.has(titan)) {
    const doubles = sim.Dex.data.Rulesets[id];
    if (!doubles) throw new Error(`No doubles custom game for ${format}`);
    const data = { name: doubles.name.replace('Doubles', 'Titan'), mod: doubles.mod, gameType: 'doubles', debug: doubles.debug,
      ruleset: [...doubles.ruleset], banlist: [...doubles.banlist], restricted: [...doubles.restricted], unbanlist: [...doubles.unbanlist],
      searchShow: false, section: doubles.section, column: doubles.column, ...TITAN_RULES,
      battle: { ...doubles.battle, ...TITAN_BATTLE }, side: OWNED_SIDE, actions: TITAN_ACTIONS, pokemon: TITAN_POKEMON };
    const made = new (formats.get(id).constructor)(data);
    made.effectType = 'Format'; made.baseRuleset = data.ruleset.slice();
    if (made.id !== titan) throw new Error(`Titan format id mismatch: ${made.id}`);
    formats.rulesetCache.set(titan, made);
    sim.Dex.data.Rulesets[titan] = { ...made, ruleTable: null };
  }
  return rules === undefined ? titan : `${titan}@@@${rules}`;
}

export function installTitan(battle, titan) {
  if (titan) battle.storyTitan = { owners: [...titan.owners], hpMultiplier: 2 };
}
