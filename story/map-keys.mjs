const ARROW_CONES = [45, 75];                            // degrees either side of the arrow, tried in turn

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

export function roadNeighbours(adj, hidden = () => false) {
  const near = new Map();
  const add = (a, b) => (near.get(a) ?? near.set(a, new Set()).get(a)).add(b);
  for (const [a, steps] of Object.entries(adj)) for (const step of steps) { add(a, step.to); add(step.to, a); }
  for (const [point, ends] of near) if (hidden(point)) for (const a of ends) for (const b of ends) if (a !== b) add(a, b);
  return id => near.get(id) ?? [];
}
