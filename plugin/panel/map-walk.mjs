const SHORTEST_MS = 1800, SOFT_MS = 300;

export const walkDuration = length => Math.round(Math.max(SHORTEST_MS, 75 * length ** 0.6));     // map pixels -> ms

export function walkPace(part, duration) {
  const soft = Math.min(0.5, SOFT_MS / duration), speed = 1 / (1 - soft);
  if (part < soft) return speed * part * part / (2 * soft);
  if (part > 1 - soft) return 1 - speed * (1 - part) ** 2 / (2 * soft);
  return speed * (part - soft / 2);
}
