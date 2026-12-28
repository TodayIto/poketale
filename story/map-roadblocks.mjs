export const MAP_ROADBLOCKS_VAR = '$pkb_map_roadblocks';
const MAP_ROADBLOCKS_VERSION = 3;

// The story's roadblocks: which Pokémon blocks the way and from which roadblock version a chat has it. Where each one
// is drawn (map, era, box) is map data (`roadblocks`; story/map.mjs roadblocksOn), and
// the edges it closes require its id.
export const MAP_ROADBLOCKS = {
  'kanto-route12': { species: 'snorlax', since: 2 },
  'kanto-route16': { species: 'snorlax', since: 1 },
  'johto-route36': { species: 'sudowoodo', since: 1 },
  'kalos-route7': { species: 'snorlax', since: 3 },
};

export function mapRoadblocksVersion(chat) {
  const version = Number(chat?.scriptstate?.[MAP_ROADBLOCKS_VAR]);
  return Number.isInteger(version) && version > 0 ? version : 0;
}

export function enrollMapRoadblocks(chat) {
  if (mapRoadblocksVersion(chat)) return;
  const messages = chat.message ?? [];
  if (messages.some(message => message?.role === 'user') || messages.filter(message => message?.role === 'char').length > 1) return;
  chat.scriptstate ??= {};
  chat.scriptstate[MAP_ROADBLOCKS_VAR] = String(MAP_ROADBLOCKS_VERSION);
}

export const mapRoadblockActive = (state, id) => state?.mapRoadblocksVersion >= MAP_ROADBLOCKS[id].since && !state.clearedMapRoadblocks?.includes(id);
