// Walking on the maps: how long a road takes, and how the marker moves along it.
//
// An even step with a soft start and stop, and always slower than Fly (map-fly.mjs). A longer
// road is walked a little faster: at one speed for all, the longest ones would take half a minute.
const SHORTEST_MS = 1800, SOFT_MS = 300;

export const walkDuration = length => Math.round(Math.max(SHORTEST_MS, 75 * length ** 0.6));     // map pixels -> ms

// How much of the road is behind you once `part` of the time is over (both 0 to 1).
export function walkPace(part, duration) {
  const soft = Math.min(0.5, SOFT_MS / duration), speed = 1 / (1 - soft);
  if (part < soft) return speed * part * part / (2 * soft);
  if (part > 1 - soft) return 1 - speed * (1 - part) ** 2 / (2 * soft);
  return speed * (part - soft / 2);
}
