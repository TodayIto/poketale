const TERA = {
	pikachucosplay: null,
	pikachurockstar: 'Steel',
	pikachubelle: 'Ice',
	pikachupopstar: 'Fairy',
	pikachuphd: 'Grass',
	pikachulibre: 'Fighting',
};
export const costumeId = id => Object.hasOwn(TERA, id);
const stats = { hp: 45, atk: 80, def: 50, spa: 75, spd: 60, spe: 120 };
const costumes = new WeakSet();
export const isCostume = species => costumes.has(species);

function costumeDex(base) {
	const forms = new Map();
	function local(species) {
		if (!costumeId(species.id)) return species;
		if (!forms.has(species.id)) {
			const requiredTeraType = TERA[species.id];
			const form = Object.assign(Object.create(Object.getPrototypeOf(species)), species, {
				baseStats: { ...stats }, bst: Object.values(stats).reduce((sum, n) => sum + n, 0), abilities: { 0: 'Sturdy' },
				...(requiredTeraType ? { requiredTeraType } : {}),
			});
			costumes.add(form);
			forms.set(species.id, form);
		}
		return forms.get(species.id);
	}
	const dex = Object.create(base);
	dex.species = Object.assign(Object.create(base.species), {
		get: name => local(base.species.get(name)),
		getByID: id => local(base.species.getByID(id)),
		all: () => base.species.all().map(local),
	});
	return dex;
}

const original = new WeakMap();
export function costumeSim(sim, enabled) {
	const base = original.get(sim) ?? sim;
	if (!enabled || !base?.Dex) return base;
	if (base !== sim) return sim;
	const Dex = costumeDex(base.Dex);
	Dex.forFormat = format => costumeDex(base.Dex.forFormat(format));
	const local = Object.create(base, { Dex: { value: Dex, enumerable: true } });
	original.set(local, base);
	return local;
}

export function costumeContext(ctx) {
	if (!ctx?.sim) return ctx;
	const sim = costumeSim(ctx.sim, ctx.costumePikachu014 !== false);
	return sim === ctx.sim ? ctx : { ...ctx, sim };
}

export function installCostumes(sim, battle, { spec }) {
	if (spec?.costumePikachu014) battle.storyCostumes = true;
	if (!battle.storyCostumes) return;
	battle.dex = costumeDex(battle.dex);
	// AI snapshots restore Species references through the upstream Dex.
	for (const side of battle.sides) for (const p of side?.pokemon ?? []) {
		p.baseSpecies = battle.dex.species.get(p.baseSpecies);
		p.species = battle.dex.species.get(p.species);
	}
}

export function costumeChanges(sim, battle) {
	if (!battle.storyCostumes) return;
	for (const side of battle.sides) for (const p of side.pokemon) {
		if (p.baseSpecies.baseSpecies !== 'Pikachu') continue;
		const change = p.formeChange;
		p.formeChange = function (...args) {
			const changed = change.apply(this, args);
			if (changed && !this.terastallized && isCostume(this.species) && this.species.requiredTeraType) {
				this.teraType = this.species.requiredTeraType;
				if (this.canTerastallize) this.canTerastallize = this.teraType;
			}
			return changed;
		};
	}
}
