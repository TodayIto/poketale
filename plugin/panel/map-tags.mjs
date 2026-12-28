// Where the town name tags of the map window go. Each tag brings the spots it may take, the best one first; it may cover
// neither another tag nor what is `taken` already. Plain geometry in boxes { x, y, w, h }.
const covers = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const STEPS = 1000;                      // how long to look for a better arrangement: far more than any map needs, a few ms

// tags: [{ spots, last? }] in the order they are placed. Each takes its first free spot. When that leaves some without one
// (a whole map on a phone), the arrangement that shows the most tags is looked for; of equals, the one that leaves out the
// tag marked `last`, then those later in the list. Returns Map(tag -> its spot) without the tags left out.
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
