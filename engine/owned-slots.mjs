/** Partner trainers sharing one engine side still own separate active slots and benches. */
export const slotOwners = battle => battle.storyTitan?.owners ?? battle.storyRaid?.owners;
export const pokemonOwner = pokemon => pokemon?.m?.partner ?? null;
export const slotOwner = (side, index) => slotOwners(side.battle)?.[index] ?? null;
export const ownerBench = (side, owner) => side.pokemon.filter((p, i) => i >= side.active.length && p.hp > 0 && !p.fainted && pokemonOwner(p) === owner);
export const ownerFainted = (side, owner) => side.pokemon.filter(p => p.fainted && pokemonOwner(p) === owner);
export const missingReviveTarget = pokemon => hasOwners(pokemon.side) && !ownerFainted(pokemon.side, pokemonOwner(pokemon)).length;
const base = (side, name) => side.battle.dex.data.Scripts.side?.[name] ?? Object.getPrototypeOf(side)[name];
const hasOwners = side => side.n === 0 && !!slotOwners(side.battle);
const benchOf = (side, owner) => ownerBench(side, owner).filter(p => !side.choice.switchIns.has(side.pokemon.indexOf(p)));

export const OWNED_SIDE = {
  clearChoice() {
    base(this, 'clearChoice').call(this);
    if (!hasOwners(this) || this.battle.requestState !== 'switch') return;
    const out = new Map();
    let revives = 0;
    this.active.forEach((pokemon, i) => {
      if (!pokemon?.switchFlag) return;
      if (this.slotConditions[i]?.revivalblessing) revives++;
      else out.set(slotOwner(this, i), (out.get(slotOwner(this, i)) ?? 0) + 1);
    });
    let switches = 0;
    for (const [owner, n] of out) switches += Math.min(n, benchOf(this, owner).length);
    this.choice.forcedSwitchesLeft = switches + revives;
    this.choice.forcedPassesLeft = [...out.values()].reduce((sum, n) => sum + n, 0) - switches;
  },
  chooseSwitch(slotText) {
    if (hasOwners(this) && (this.requestState === 'switch' || this.requestState === 'move')) {
      const index = this.getChoiceIndex();
      if (index < this.active.length) {
        const owner = slotOwner(this, index);
        if (!slotText) {
          const next = (this.slotConditions[index]?.revivalblessing ? ownerFainted(this, owner) : benchOf(this, owner))[0];
          if (!next) return this.requestState === 'switch' ? this.choosePass() : this.emitChoiceError("Can't switch: no Pokémon of this slot's trainer");
          slotText = String(this.pokemon.indexOf(next) + 1);
        } else {
          const chosen = this.pokemon[parseInt(slotText) - 1];
          if (chosen && pokemonOwner(chosen) !== owner) return this.emitChoiceError(`Can't switch: ${chosen.name} belongs to another trainer`);
        }
      }
    }
    return base(this, 'chooseSwitch').call(this, slotText);
  },
};
