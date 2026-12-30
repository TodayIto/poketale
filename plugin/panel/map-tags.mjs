const covers = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const STEPS = 1000;

export function placeTags(tags, taken = []) {
  const free = (tag, placed) => tag.spots.filter(spot => ![...taken, ...placed.values()].some(other => covers(spot, other)));
  const inTurn = new Map();
  for (const tag of tags) { const [spot] = free(tag, inTurn); if (spot) inTurn.set(tag, spot); }
  if (inTurn.size === tags.length) return inTurn;

  const worth = new Map(tags.map((tag, i) => [tag, 1000 + (tag.last ? 0 : tags.length - i)])), sum = list => list.reduce((n, tag) => n + worth.get(tag), 0);
  let best = inTurn, most = sum([...inTurn.keys()]), steps = 0;
  (function search(left, placed, shown, open) {              // shown: worth of the tags placed, open: of those still to place
    if (shown > most) { most = shown; best = new Map(placed); }
    if (shown + open <= most || ++steps > STEPS) return;
    const [{ tag, spots }] = left.map(tag => ({ tag, spots: free(tag, placed) })).sort((a, b) => a.spots.length - b.spots.length);
    const others = left.filter(x => x !== tag), rest = open - worth.get(tag);
    for (const spot of spots) { placed.set(tag, spot); search(others, placed, shown + worth.get(tag), rest); placed.delete(tag); }
    search(others, placed, shown, rest);
  })(tags, new Map(), 0, sum(tags));
  return best;
}
