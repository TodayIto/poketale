export const WILD_TERA = Object.freeze({
	breakAt: Object.freeze({ source: 'draft', value: 0.2 }),
});

export const NO_TERA_BREAK = /^(Ogerpon|Terapagos)/;

export function installWildTera(sim, battle, spec) {
	if (spec?.wildTera) {
		if (!spec.wild || spec.raid || spec.titan || spec.double || spec.partner || spec.p2?.team?.length !== 1 || spec.foePartner) {
			throw new Error('Wild Tera requires a single wild encounter.');
		}
		const species = sim.Dex.species.get(spec.p2.team[0].set.species);
		if (NO_TERA_BREAK.test(species.name)) throw new Error('Wild Tera break supports ordinary species, including Stellar, but not Ogerpon or Terapagos.');
		battle.storyWildTera = { breakAt: WILD_TERA.breakAt.value };
	}
	if (!battle.storyWildTera) return;
	const floorOf = pokemon => Math.max(1, Math.ceil(pokemon.maxhp * battle.storyWildTera.breakAt));
	battle.onEvent('SwitchIn', battle.format, function (pokemon) {
		if (pokemon.side.n !== 1 || pokemon.m.wildTeraStarted) return;
		pokemon.m.wildTeraStarted = true;
		this.actions.terastallize(pokemon);
	});
	battle.onEvent('Damage', battle.format, -102, function (damage, target, source, effect) {
		if (!target?.m.wildTeraStarted || !target.terastallized || effect?.effectType !== 'Move' || source?.side === target.side || damage <= 0) return;
		const floor = floorOf(target);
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
		if (pokemon?.m.wildTeraStarted && pokemon.terastallized && pokemon.hp > 0 && pokemon.hp <= floorOf(pokemon)) breakWildTera(this, pokemon);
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
