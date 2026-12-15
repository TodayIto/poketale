import { TERA_RAID } from './raid.mjs';

// One Stellar opponent and one HP pool throughout, including the unshielded finish.
const TYPES = ['Normal', 'Psychic', 'Water'];
const state = battle => battle.storyWildTera.terapagos;
const player = p => p?.side.n === 0 && !p.m.partner;
const boss = p => p?.side.n === 1 && p.m.wildTeraStarted;
const protectedBoss = p => boss(p) && (state(p.battle).shield || state(p.battle).pending);

function report(battle, event) {
	const s = state(battle);
	battle.add('-story-shield', event, s.phase, TYPES[s.phase - 1], s.shield, s.shieldMax, s.charge, +s.used, +s.orb);
}

function resetOrb(battle) {
	const s = state(battle);
	s.charge = 0;
	s.used = false;
	delete s.chargeTurn;
	for (const p of battle.sides[0].pokemon) {
		p.canTerastallize = null;
		if (!p.terastallized) continue;
		p.terastallized = '';
		p.stellarBoostedTypes = [];
		if (p.m.gimmick === 'tera') delete p.m.gimmick;
		if (p.isActive && p.hp) battle.add('-story-terabreak', p);
		if (p.species.baseSpecies === 'Ogerpon' && p.species.battleOnly) p.formeChange(p.species.battleOnly, null, true);
		if (p.species.name === 'Terapagos-Stellar') p.formeChange('Terapagos-Terastal', null, true);
		p.apparentType = p.getTypes().join('/');
	}
}

function raise(battle, foe) {
	const s = state(battle);
	s.phase++;
	s.shield = s.shieldMax;
	foe.types = [TYPES[s.phase - 1]];
	foe.apparentType = foe.types[0];
	foe.cureStatus(true);
	for (const p of battle.getAllActive()) {
		if (!Object.values(p.boosts).some(Boolean)) continue;
		p.clearBoosts();
		battle.add('-clearboost', p, '[silent]');
	}
	resetOrb(battle);
	report(battle, 'raise');
}

function finishShield(battle) {
	const s = state(battle);
	if (!s.pending || battle.ended) return;
	delete s.pending;
	report(battle, 'break');
	if (s.phase === TYPES.length) return;
	const [side, enemy] = battle.sides, foe = enemy.active[0];
	const first = side.active[1];
	if (s.phase === 1 && first?.hp) {
		battle.queue.cancelMove(first);
		battle.add('move', foe, 'Zen Headbutt', first);
		battle.directDamage(first.hp, first, foe, battle.dex.moves.get('zenheadbutt'));
		battle.resolveFaints();
	}
	raise(battle, foe);
	if (s.phase !== 3 || !s.late || !battle.storyTitan) return;
	const next = side.pokemon.find(p => p.m.partner === s.late && p.hp);
	if (!next) return;
	battle.storyTitan.owners[1] = s.late;
	if (side.active.length === 1) {
		// With no opening trainer, the late lead was reserved at position 1.
		side.active.push(null);
		side.slotConditions.push({});
	}
	battle.actions.switchIn(next, 1);
}

// Direct damage (including recoil) can bypass the Damage event. Clamp here,
// and defer raising the next shield until all hits of the action have ended.
function protect(foe) {
	const damage = foe.damage;
	foe.damage = function (amount, source, effect) {
		const s = state(this.battle);
		if (s.pending) return 0;
		if (!s.shield) return damage.call(this, amount, source, effect);
		const dealt = damage.call(this, Math.min(s.shield, this.hp - 1, amount), source, effect);
		s.shield -= dealt;
		if (!s.shield) s.pending = true;
		if (dealt) report(this.battle, 'hp');
		return dealt;
	};
	// Direct faint effects such as Perish Song also cannot skip a shield.
	const faint = foe.faint;
	foe.faint = function (source, effect) {
		return protectedBoss(this) ? 0 : faint.call(this, source, effect);
	};
	foe.deductPP = function (move) {
		const slot = this.getMoveData(move);
		if (slot) slot.used = true;
		return 1;
	};
}

export function startTerapagos(battle, foe) {
	// Suppress Teraform Zero during the transformation without removing field effects.
	const ignore = foe.ignoringAbility;
	foe.ignoringAbility = function () { return this.ability === 'teraformzero' || ignore.call(this); };
	try { battle.actions.terastallize(foe); } finally { foe.ignoringAbility = ignore; }
	foe.baseMaxhp *= 4;
	foe.maxhp = foe.hp = foe.baseMaxhp;
	battle.add('-heal', foe, foe.getHealth, '[silent]');
	state(battle).shieldMax = Math.floor(foe.maxhp * 27 / 100);
	for (const p of battle.sides[0].pokemon) p.m.bossTera = player(p) ? p.canTerastallize : null;
	if (!battle.sides[0].pokemon.some(p => p.m.bossTera)) state(battle).orb = false;
	protect(foe);
	raise(battle, foe);
}

export function installTerapagos(battle) {
	const s = state(battle);
	if (s.phase) protect(battle.sides[1].pokemon[0]); // AI simulation copy
	const run = battle.runAction;
	battle.runAction = function (action) {
		const result = run.call(this, action);
		finishShield(this);
		return result;
	};
	battle.onEvent('TryHit', battle.format, function (target, source, move) {
		if (!boss(target) || source.side === target.side) return;
		if (move.ohko || (protectedBoss(target) && move.category === 'Status')) {
			report(this, 'block');
			return null;
		}
	});
	battle.onEvent('ModifySecondaries', battle.format, function (effects, target, source) {
		if (protectedBoss(target) && source?.side !== target.side) return effects.filter(effect => effect.self);
	});
	battle.onEvent('SetStatus', battle.format, function (status, target, source) {
		if (protectedBoss(target) && source?.side !== target.side) return false;
	});
	battle.onEvent('Damage', battle.format, -101, function (amount, target, source, move) {
		if (!protectedBoss(target) || move?.effectType !== 'Move' || source?.side === target.side || !(amount > 0)) return;
		const cut = TERA_RAID.shieldCut.value;
		const factor = source?.terastallized ? (move.type === source.terastallized ? cut.teraSameType : cut.tera) : cut.plain;
		return Math.max(1, Math.floor(amount * factor));
	});
	battle.onEvent('DamagingHit', battle.format, function (damage, target, source, move) {
		if (!s.orb || s.used || s.charge >= 2 || s.chargeTurn === this.turn || !(damage > 0) || !boss(target)
			|| !player(source) || move?.effectType !== 'Move' || move.category === 'Status') return;
		s.chargeTurn = this.turn;
		if (++s.charge === 2) {
			for (const p of source.side.pokemon) if (p.m.bossTera && !p.m.gimmick) p.canTerastallize = p.m.bossTera;
		}
		report(this, 'charge');
	});
	battle.onEvent('AfterTerastallization', battle.format, function (p) {
		if (!player(p)) return;
		s.charge = 0;
		s.used = true;
		report(this, 'spent');
	});
	battle.onEvent('Faint', battle.format, function (p) {
		// A partner's bench cannot keep a defeated player in the encounter.
		if (this.storyTitan && player(p) && !p.side.pokemon.some(mon => player(mon) && mon.hp)) this.win(this.sides[1]);
	});
}
