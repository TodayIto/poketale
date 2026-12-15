import { startMask, installMaskChanges } from './ogerpon.mjs';
import { installTerapagos, startTerapagos } from './terapagos.mjs';
import { winnerSide } from './winner.mjs';

export const WILD_TERA = Object.freeze({
	breakAt: Object.freeze({ source: 'draft', value: 0.2 }),
});

export const persistentWildTera = species => species.baseSpecies === 'Ogerpon' || species.baseSpecies === 'Terapagos';

// Start in the form that can be kept after the battle. Showdown handles the
// switch-in transformations, including Tera Shift before Terastallization.
export function wildTeraSet(dex, set, ogerponBoss = false) {
	const written = dex.species.get(set.species);
	if (!persistentWildTera(written)) return set;
	const base = dex.species.get(written.baseSpecies);
	// Save and capture the Teal form. The phase's item and ability exist only in battle.
	if (ogerponBoss) return { ...set, species: base.name, item: '', ability: base.abilities[0], teraType: 'Grass' };
	let form = base;
	if (base.name === 'Ogerpon') {
		const masks = base.otherFormes.map(name => dex.species.get(name)).filter(s => !s.battleOnly && s.requiredItem);
		form = masks.find(s => dex.toID(s.requiredItem) === dex.toID(set.item))
			?? masks.find(s => s.requiredItem === written.requiredItem)
			?? masks.find(s => s.requiredTeraType === set.teraType) ?? base;
	}
	return { ...set, species: form.name, ability: form.abilities[0], teraType: form.requiredTeraType,
		...(form.requiredItem ? { item: form.requiredItem } : {}) };
}

export function installWildTera(sim, battle, spec) {
	if (spec?.wildTera) {
		if (!spec.wild || spec.raid || spec.titan || (!spec.terapagosBoss && (spec.double || spec.partner)) || spec.p2?.team?.length !== 1 || spec.foePartner) {
			throw new Error('Wild Tera requires a single wild encounter.');
		}
		const species = sim.Dex.species.get(spec.p2.team[0].set.species);
		if (spec.ogerponBoss && species.baseSpecies !== 'Ogerpon') throw new Error('Four masks require Ogerpon.');
		// A spec from before teraStun014 keeps 0.1.3's break, so saved battles replay the same.
		battle.storyWildTera = persistentWildTera(species) ? { persistent: true }
			: { breakAt: WILD_TERA.breakAt.value, ...(spec.teraStun014 ? { teraStun014: true } : {}) };
		if (spec.ogerponBoss) battle.storyWildTera.phase = 0;
		if (spec.terapagosBoss) {
			if (species.baseSpecies !== 'Terapagos') throw new Error('Three shields require Terapagos.');
			battle.storyWildTera.terapagos = { phase: 0, charge: 0, orb: spec.teraOrb !== false,
				late: spec.terapagosPartners?.find(p => p.phase === 3)?.name ?? null };
		}
	}
	if (!battle.storyWildTera) return;
	battle.onEvent('SwitchIn', battle.format, function (pokemon) {
		if (pokemon.side.n !== 1 || pokemon.m.wildTeraStarted) return;
		pokemon.m.wildTeraStarted = true;
		if (this.storyWildTera.phase === 0) return startMask(this, pokemon, 1);
		// Earlier custom formats have no Abilities to trigger Tera Shift.
		if (this.gen < 3 && pokemon.species.name === 'Terapagos') pokemon.formeChange('Terapagos-Terastal', null, true);
		if (this.storyWildTera.terapagos) return startTerapagos(this, pokemon);
		this.actions.terastallize(pokemon);
	});
	if (battle.storyWildTera.terapagos) return installTerapagos(battle);
	if (battle.storyWildTera.phase != null) installMaskChanges(battle);
	if (battle.storyWildTera.persistent) return;
	const floorOf = pokemon => Math.max(1, Math.ceil(pokemon.maxhp * battle.storyWildTera.breakAt));
	const stun = !!battle.storyWildTera.teraStun014;
	battle.onEvent('Damage', battle.format, -102, function (damage, target, source, effect) {
		if (!target?.m.wildTeraStarted || !target.terastallized || effect?.effectType !== 'Move' || source?.side === target.side || damage <= 0) return;
		if (stun && target.m.wildTeraBreakPending) return 0; // remaining hits of this move
		const fifth = floorOf(target), floor = !stun || target.hp > fifth ? fifth : 1;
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
		if (stun ? pokemon?.m.wildTeraBreakPending && pokemon.hp
			: pokemon?.m.wildTeraStarted && pokemon.terastallized && pokemon.hp > 0 && pokemon.hp <= floorOf(pokemon)) breakWildTera(this, pokemon);
	});
}

export function wildTeraResult(battle) {
	if (!battle.storyWildTera?.persistent || winnerSide(battle) !== 'p1') return {};
	const foe = battle.sides[1].pokemon[0];
	if (!foe?.fainted || !foe.m.wildTeraStarted) return {};
	const { phase } = battle.storyWildTera;
	if (phase != null && phase !== 4) return {};
	return { wildTeraCatch: { uid: foe.m.uid, species: foe.m.start.species, ...(phase ? { ogerponBoss: true } : {}) } };
}

function breakWildTera(battle, pokemon) {
	delete pokemon.m.wildTeraBreakPending;
	pokemon.terastallized = '';
	pokemon.stellarBoostedTypes = [];
	pokemon.canTerastallize = null;
	pokemon.m.noTera = true;
	pokemon.apparentType = pokemon.getTypes().join('/');
	battle.add('-story-terabreak', pokemon);
	if (battle.storyWildTera.teraStun014 && battle.queue.cancelMove(pokemon)) battle.add('cant', pokemon, 'terastun');
}
