export const TERA_RAID_FORMAT = 'tera 1-7';
export const TERA_RAID_LINE = '- raid: For a Tera Raid Battle, write tera and its stars, 1 to 7 (e.g., raid: tera 5). opponent is wild, with one pokemon line for the raid boss and its Tera Type (e.g., pokemon: Snorlax Lv75 | tera Ghost), at about Lv12, 20, 35, 45, 75, 90 or 100 for 1 to 7 stars. Leave it out otherwise.';
export const WILD_TERA_LINE = '- A single wild Pokémon written with tera and its Tera Type is a glowing wild Tera Pokémon: it starts Terastallized and cannot be caught until its Tera breaks.';

export const TERA_LEGENDS_LINE = '- boss: ogerpon only for a battle with a wild Ogerpon in its den, the Dreaded Den in Kitakami, or terapagos only for the battle with a wild Terapagos in the Area Zero Underdepths. opponent is wild, with one pokemon line for it. In the Terapagos battle, an ally fighting from the first phase may get a partner line followed by one partner pokemon line, and a second ally joining in the third phase another partner line followed by one to five partner pokemon lines. Leave it out otherwise.';
export const TERA_LEGENDS_FORMAT = ['boss: ogerpon | terapagos'];
export const TITAN_LINE = '- titan: yes only for a Titan battle: one wild Titan Pokémon, with exactly one ally Trainer as partner. Leave it out otherwise.';

export const TERA_RAID_FIELD = stars => `Tera Raid: ${stars}★`;

export const TITAN_KIND_LABEL = 'Titan Battle';

export const TERA_RAID_SHOW = 'This was a Tera Raid: show it as a dramatic clash, with the gleaming Terastallized boss and its crystal crown, and the Trainers taking it on together.';

export const ZONE_TERA = type => ` (${type} Tera)`;

export const teraCrystalLine = ({ stars, black = false }) => `- Today a Tera Raid crystal is glowing nearby (${stars}★${black ? ', a black crystal' : ''}). Show it only in a response that ends with a Zone Block, as {{user}} heads out into the wild; that Zone Block's card opens the raid, so the crystal needs no Battle Block of its own. A battle or event already under way comes first.`;
