/** Wild encounters: direct attacks stop at 20%, then the Tera shell breaks. */
export function installWildTera(sim, battle, spec) {
  if (spec?.wildTera) {
    if (!spec.wild || spec.raid || spec.double || spec.partner || spec.p2?.team?.length !== 1 || spec.foePartner || battle.gen < 9) {
      throw new Error('Wild Tera requires a single wild encounter using Generation 9 mechanics.');
    }
    const mon = spec.p2.team[0].set, species = sim.Dex.species.get(mon.species);
    // These forms cannot normally stop Terastallizing mid-battle.
    if (/^(Ogerpon|Terapagos)/.test(species.name)) {
      throw new Error('Wild Tera break supports ordinary species, including Stellar, but not Ogerpon or Terapagos.');
    }
    battle.storyWildTera = true;
  }
  if (!battle.storyWildTera) return;
  battle.onEvent('SwitchIn', battle.format, function (pokemon) {
    if (pokemon.side.n !== 1 || pokemon.m.wildTeraStarted) return;
    pokemon.m.wildTeraStarted = true;
    this.actions.terastallize(pokemon);
  });
  battle.onEvent('Damage', battle.format, -102, function (damage, target, source, effect) {
    if (!target?.m.wildTeraStarted || !target.terastallized || effect?.effectType !== 'Move' || source?.side === target.side || damage <= 0) return;
    const floor = Math.max(1, Math.ceil(target.maxhp / 5));
    if (target.hp - damage <= floor) {
      target.m.wildTeraBreakPending = true;
      return Math.max(0, target.hp - floor);
    }
  });
  battle.onEvent('AfterMove', battle.format, function () {
    for (const pokemon of this.sides[1].active) {
      if (pokemon?.m.wildTeraBreakPending && pokemon.hp) breakWildTera(this, pokemon);
    }
  });
  battle.onEvent('Residual', battle.format, 101, function (pokemon) {
    if (pokemon?.m.wildTeraStarted && pokemon.terastallized && pokemon.hp > 0 && pokemon.hp <= Math.ceil(pokemon.maxhp / 5)) breakWildTera(this, pokemon);
  });
}

function breakWildTera(battle, pokemon) {
  delete pokemon.m.wildTeraBreakPending;
  pokemon.terastallized = '';
  pokemon.stellarBoostedTypes = [];
  pokemon.canTerastallize = null;
  pokemon.m.noTera = true;
  pokemon.apparentType = pokemon.getTypes().join('/');
  battle.add('-story-terabreak', pokemon);
}
