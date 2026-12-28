// Which place the arrow keys select next on a map.
// 1. Places joined to the current one by a road on this map (any condition) come first. A joined place within 45° of the
//    arrow is that arrow's own; among several, the one closest to the arrow's direction wins (a nearer one on a tie).
// 2. With none within 45°, a joined place within 75° is taken the same way, so a place that lost its own arrow to a
//    straighter neighbour can still be reached by the arrow next to it when that one is free.
// 3. Only when no joined place lies that way, every other place on the map is scored as before:
//    distance along the arrow + 2 × distance across it.
// The map window keeps the hops it made as a help for walking back (S.hops), but this choice alone already has to work
// right after a pin was clicked.
export const ARROW_CONES = [45, 75];                            // degrees either side of the arrow, tried in turn

// pins: Set of place ids on this map; pos(id) → [x, y]; near(id) → iterable of ids joined to it by a road; from: id or
// null; at: [x, y] where the selection stands (the view centre when nothing is selected); [dx, dy]: the arrow, a unit step
export function pickArrow({ pins, pos, near, from, at, dx, dy }) {
  const joined = from ? [...new Set(near(from))].filter(id => id !== from && pins.has(id)) : [];
  for (const cone of ARROW_CONES) {
    let best = null, bestCos = Math.cos((cone * Math.PI) / 180) - 1e-9, bestLen = Infinity;
    for (const id of joined) {
      const [x, y] = pos(id), vx = x - at[0], vy = y - at[1], len = Math.hypot(vx, vy);
      if (!len) continue;
      const cos = (vx * dx + vy * dy) / len;
      if (cos > bestCos + 1e-9 || (Math.abs(cos - bestCos) <= 1e-9 && len < bestLen)) { best = id; bestCos = cos; bestLen = len; }
    }
    if (best) return best;
  }
  let best = null;
  let score = Infinity;
  for (const id of pins) {
    if (id === from) continue;
    const [x, y] = pos(id), vx = x - at[0], vy = y - at[1], along = vx * dx + vy * dy;
    if (along <= 0) continue;
    const sc = along + Math.abs(vx * dy - vy * dx) * 2;
    if (sc < score) { score = sc; best = id; }
  }
  return best;
}

// places joined by a road in either direction (one-way edges count both ways for moving the selection). Roads that meet
// at a `hidden` point, which has no pin to stop at, join the places at their other ends as well.
export function roadNeighbours(adj, hidden = () => false) {
  const near = new Map();
  const add = (a, b) => (near.get(a) ?? near.set(a, new Set()).get(a)).add(b);
  for (const [a, steps] of Object.entries(adj)) for (const step of steps) { add(a, step.to); add(step.to, a); }
  for (const [point, ends] of near) if (hidden(point)) for (const a of ends) for (const b of ends) if (a !== b) add(a, b);
  return id => near.get(id) ?? [];
}
