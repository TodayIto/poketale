export const TERA_RAID_FORMAT = 'tera 1-7';
export const TERA_RAID_LINE = '- raid: For a Tera Raid Battle, write tera and its stars, 1 to 7 (e.g., raid: tera 5). opponent is wild, with one pokemon line for the raid boss and its Tera Type (e.g., pokemon: Snorlax Lv75 | tera Ghost), at about Lv12, 20, 35, 45, 75, 90 or 100 for 1 to 7 stars. Leave it out otherwise.';
export const WILD_TERA_LINE = '- A single wild Pokémon written with tera and its Tera Type is a glowing wild Tera Pokémon: it starts Terastallized and cannot be caught until its Tera breaks.';
export const TERA_LEGENDS_LINE = '- A wild Ogerpon or Terapagos written with tera stays Terastallized until defeated. After winning, the player can catch it with any Poké Ball. '
  + 'Use boss: ogerpon on its own line only for the four-mask encounter with one wild Ogerpon, and list Ogerpon once. For a three-shield wild Terapagos battle, use boss: terapagos and list Terapagos once. '
  + 'Optional allies: partner 1: NAME followed by one partner pokemon line, and/or partner 3: NAME followed by one to five partner pokemon lines. Phase two is solo. Omit the boss field for a single phase.';
export const TITAN_LINE = '- titan: yes only for a Titan battle: one wild Titan Pokémon, with exactly one partner Trainer fighting beside {{user}}. Leave it out otherwise.';

export const TERA_RAID_FIELD = stars => `Tera Raid: ${stars}★`;

export const TITAN_KIND_LABEL = 'Titan Battle';

export const TERA_RAID_SHOW = 'This was a Tera Raid: show it as a dramatic clash, with the gleaming Terastallized boss and its crystal crown, and the Trainers taking it on together.';

export const ZONE_TERA = type => ` (${type} Tera)`;
