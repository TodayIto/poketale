// Visual pose choices, in 320x180 field pixels. These are presentation offsets,
// not Flying-type / Levitate mechanics and not transparent canvas padding.
// Exact forms win over the base species; the actual loaded source decides pose
// (a 3D request can fall back to a grounded pixel sprite).
const AIRBORNE = new Set(`
butterfree beedrill fearow zubat golbat venomoth magnemite magneton gastly haunter
porygon koffing weezing aerodactyl mew ledyba ledian crobat hoppip skiploom jumpluff
misdreavus unown yanma mantine skarmory porygon2 lugia hooh celebi beautifly dustox
wingull pelipper masquerain ninjask shedinja volbeat illumise vibrava flygon
lunatone solrock baltoy claydol castform shuppet duskull chimecho glalie beldum metang latias latios rayquaza jirachi deoxys
mothim combee vespiquen drifloon drifblim mismagius bronzor bronzong carnivine
magnezone togekiss yanmega porygonz dusknoir froslass rotom uxie mesprit azelf cresselia darkrai
munna musharna woobat swoobat cottonee whimsicott sigilyph yamask cofagrigus
solosis duosion reuniclus klink klang klinklang tynamo eelektrik lampent chandelure cryogonal hydreigon volcarona
tornadus thundurus landorus
vivillon flabebe floette spritzee aromatisse honedge doublade inkay carbink klefki phantump noibat
cutiefly ribombee comfey minior dhelmise tapukoko tapulele tapubulu tapufini
cosmog cosmoem lunala nihilego kartana poipole naganadel
orbeetle flapple sinistea polteageist frosmoth dreepy drakloak dragapult eternatus
regieleki calyrex enamorus tadbulb bombirdier glimmet glimmora fluttermane sandyshocks ironjugulis ironmoth
gimmighoul-roaming poltchageist sinistcha pecharunt
giratina-origin shaymin-sky kyurem-black kyurem-white hoopa hoopa-unbound
aegislash aegislash-blade mewtwo-megay charizard-megay metagross-mega
`.trim().split(/\s+/));

// These poses differ from the pixel artwork. Standing birds such as Doduo,
// Pidgey and Rowlet deliberately get no lift in either style.
const AIRBORNE_3D = new Set(`
charizard pidgeotto pidgeot spearow articuno zapdos moltres noctowl swellow
altaria tropius metagross staravia staraptor honchkrow tranquill unfezant
eelektross braviary mandibuzz fletchinder talonflame noivern vikavolt
decidueye rookidee corvisquire corviknight wattrel kilowattrel
`.trim().split(/\s+/));
const GROUNDED_FORMS = new Set(['calyrex-ice', 'calyrex-shadow', 'gimmighoul', 'charizard-gmax', 'zapdos-galar', 'landorus-therian']);

export function spriteHover(asset, mon = {}) {
  const id = String(mon.spriteId ?? asset.spriteId ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const base = id.split('-')[0];
  if (GROUNDED_FORMS.has(id)) return 0;
  const is3d = /\/ani(?:-back)?(?:-shiny)?\//.test(asset.url ?? '');
  const airborne = AIRBORNE.has(id) || AIRBORNE.has(base) || (is3d && (AIRBORNE_3D.has(id) || AIRBORNE_3D.has(base)));
  if (!airborne) return 0;
  // A still taken from an airborne animation keeps its position within that
  // animation instead of pulling a raised wing/body down to the union bottom.
  const v = asset.still && asset.pokerogue?.values;
  const phase = v ? Math.max(0, v[3] + v[5] - asset.bounds.bottom) : 0;
  return 8 + phase;
}
