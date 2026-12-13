export const TERA_CRYSTAL_LINE_ON = true;

export const teraCrystalLine = ({ stars, black = false }) => `- Today a Tera Raid crystal is glowing nearby (${stars}★${black ? ', a black crystal' : ''}). Show it only in a response that ends with a Zone Block, as {{user}} heads out into the wild; that Zone Block's card opens the raid, so the crystal needs no Battle Block of its own. A battle or event already under way comes first.`;
