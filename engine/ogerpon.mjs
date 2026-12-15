// A single opponent throughout. Only the last phase produces a faint and experience.
const FORMS = ['Ogerpon-Hearthflame', 'Ogerpon-Wellspring', 'Ogerpon-Cornerstone', 'Ogerpon'];
export const OGERPON_MASKS = Object.freeze(['hearthflamemask', 'wellspringmask', 'cornerstonemask']);

export function startMask(battle, foe, phase) {
	const form = battle.dex.species.get(FORMS[phase - 1]);
	battle.storyWildTera.phase = phase;
	foe.faintQueued = false;
	foe.terastallized = '';
	foe.stellarBoostedTypes = [];
	foe.maxhp = Math.floor(foe.baseMaxhp * 17 / 10);
	foe.hp = foe.maxhp;
	if (phase > 1) {
		battle.queue.cancelMove(foe);
		foe.clearVolatile();
		battle.add('-clearboost', foe, '[silent]');
	}
	foe.cureStatus(true);
	for (const move of foe.baseMoveSlots) {
		move.pp = move.maxpp;
		move.disabled = false;
		move.used = false;
	}
	foe.setSpecies(form, null);
	foe.setItem(form.requiredItem ?? '');
	foe.teraType = form.requiredTeraType;
	battle.add('-story-mask', foe, phase, OGERPON_MASKS[phase - 1] ?? 'tealmask');
	battle.add('-heal', foe, foe.getHealth, '[silent]');
	battle.actions.terastallize(foe);
}

export function installMaskChanges(battle) {
	// The faint queue runs after damage, including recoil, multi-hit moves and residuals.
	battle.onEvent('BeforeFaint', battle.format, function (foe) {
		const { phase } = this.storyWildTera;
		if (foe.side.n !== 1 || !foe.m.wildTeraStarted || phase >= FORMS.length) return;
		startMask(this, foe, phase + 1);
		return false;
	});
}
