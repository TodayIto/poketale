// Where the card's Status Window puts you on the map. Its Location is a town, a road or a wide area, its Site a building
// or landmark in there, its Area the exact spot: loosely written, in Korean, English or Japanese.
//
//   const locate = makeLocator(places, joined, near);
//   locate({ location: 'Route 3 near Pewter City' })                       // -> { id: 'route_3', via: [] }
//   locate({ location: '디그다굴' }, { prev: 'vermilion' })                   // two entrances: the one closer to the last place
//   locate({ location: '볼레이크 호반', site: '호반동굴', area: '아래쪽 입구' })  // -> the lower entrance, via the shore and the cave
//
// What a text names, after folding (NFKD, accents and spaces dropped, katakana -> hiragana, Hangul compared by jamo):
//  1. every name and alias a place has, the longest first, and road numbers in any language ("3번 도로", "제3도로",
//     "Route 3", "Rt.3", "3番道路", "3ばんどうろ", "21번수로")
//  2. a short name from `exact` ("Goldenrod" = Goldenrod City), only when it is the whole text, so ordinary words in a
//     sentence ("violet flowers") never match
//  3. in the Location, when it names nothing: a typo, one jamo or letter off per ~6 characters ("블루씨티", "Vermillion")
// Of several, a cave or landmark beats a road beats a town ("블루시티 동굴" is the cave, "Route 3 near Pewter" the route),
// but what the text only puts you beside ("달맞이산 입구", "near Mt. Moon") comes after all of them, and a wide area after
// a cave or landmark you are beside ("와일드에리어, 터검니호 근처" is the lake).
//
// Site and Area can take you further than the Location:
//  4. to a cave, a landmark or a named area at most one place away from it on foot or by water, unless you are only
//     beside it (4번도로 / 달맞이산 포켓몬센터 is still the road). The Area counts only when it is nothing but the name
//  5. just as near, to a name that goes on from one field into the next (호반동굴 / 아래쪽 입구)
//  6. to any place they name, when the Location is unknown or a wide area (와일드에리어)
//
// Places that share a name are told apart by the side they are on (디그다의굴 동쪽 입구), by what else is said, by the trip
// under way, by the fewest places from the last one, by not turning back, and by distance.
//
// Returns null when nothing fits, so the caller can keep the last known place.

const SEPARATORS = /[\s·・\-‐–—_'’`".,:;!?()（）[\]【】「」『』<>]/g;

export function fold(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(SEPARATORS, '');
}

const ROUTE_PATTERNS = [
  /(?:제\s*)?(\d{1,3})\s*번?\s*(?:도로|수로|국도)/g,
  /\b(?:route|rt\.?)\s*(\d{1,3})\b/gi,
  /(\d{1,3})\s*(?:番|ばん)\s*(?:道路|どうろ|水道|すいどう)/g,
];
const RANK = { route: 2, town: 1, city: 1, plateau: 1 };        // every other kind is a cave or a landmark: 3

// words that put you beside a place: right behind its name, further on, or in front of it
const BESIDE = /^(?:의\s*)?(?:앞|옆|곁|쪽|밖|바깥|근처|부근|인근|근방|주변|맞은편|건너편|기슭|방향|방면|행(?![가-힣]))|^(?:으?로\s*)?(?:가는|향하는|이어지는|통하는)|^の?(?:前|手前|横|隣|そば|近く|付近|周辺|外|側|ふもと|方面|方向|行き)/;
const BESIDE_ON = /입구|출구|게이트|관문|포켓몬\s*센터|보이는|入口|入り口|出口|ゲート|ポケモンセンター|\b(?:entrance|exit|gate|pok[eé]mon cent(?:er|re))\b/i;
const BESIDE_OF = /\b(?:near|outside|beside|before|behind|towards?|overlooking|(?:front|edge|foot|entrance|exit) of|(?:road|path|way) to)\s+(?:the\s+)?$/i;
// what may follow the side a place is named by, "디그다의굴(동)", "디그다의굴 동쪽 입구" ("디그다의굴 동료들" names no side) …
const SIDE_END = /^(?:$|[)）\]]|쪽|편|부|側|口|\s*(?:입구|출구|入口|出口|(?:side|end|entrance|exit|gate)\b))/i;
// … and a name that goes on from one field into the next
const DOOR = /^(?:쪽|편|부|의|の|側|口|앞|안쪽|안|前|内|입구|출구|게이트|入口|入り口|出口|ゲート|side|end|entrance|exit|gate|[\s()（）[\],.、·・-])*$/i;

function editDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > limit) return limit + 1;
    prev = cur;
  }
  return prev[b.length];
}

// places: { id, kind, x, y, number?, wide?, names: every name, sides?: names that say which of its namesakes it is, exact? };
//         of places that share a name, the one to take when nothing tells them apart comes first
// joined: id -> the places joined to it on foot or by water, points without a pin too
// near:   the same, straight through the points without a pin
export function makeLocator(places, joined, near = joined) {
  const byId = new Map(places.map(p => [p.id, p])), words = new Map(), exact = new Map(), numbered = new Map(), sides = new Set();
  const put = (map, key, id) => { if (!map.get(key)?.includes(id)) map.set(key, [...(map.get(key) ?? []), id]); };
  const rank = id => (byId.get(id).wide ? 0 : RANK[byId.get(id).kind] ?? 3);
  const inside = ids => ids.every(id => rank(id) !== 1 && !byId.get(id).number);           // not a town, not a numbered road
  for (const p of places) {
    if (p.number) put(numbered, p.number, p.id);
    for (const word of p.names.map(fold)) if (word.length >= 2) put(words, word, p.id);
    for (const word of (p.sides ?? []).map(fold)) { put(words, word, p.id); sides.add(word); }
    for (const word of (p.exact ?? []).map(fold)) if (word.length >= 3) put(exact, word, p.id);
  }
  // the words by their first two characters, and those another word goes on from ("금잔터널", "금잔터널 (잔디마을 쪽)")
  const starts = new Map(), openings = new Set();
  for (const word of words.keys()) put(starts, word.slice(0, 2), word);
  [...words.keys()].sort().forEach((word, i, all) => { if (all[i + 1]?.startsWith(word)) openings.add(word); });
  const digit = ch => ch >= '0' && ch <= '9';

  // The places a text names, in its order: { ids, from, to (in the folded text), rank, beside, whole, rest (the text
  // behind it) }. `lost`: it names a road this map does not have. `open`: it ends with a name that a longer one starts
  // with. Kept, because every Status Window of the chat is read again whenever one is added.
  const read = new Map();
  function namesIn(text) {
    if (!read.has(text)) {
      const own = JSON.parse(JSON.stringify(text));            // a copy: `text` is a piece of a whole message, which would stay in memory
      read.set(own, look(own));
    }
    return read.get(text);
  }
  function look(text) {
    const raw = text.normalize('NFKC'), at = [];               // at: where each character of the folded text stands in `raw`
    let flat = '';
    for (let i = 0; i < raw.length;) {
      const ch = String.fromCodePoint(raw.codePointAt(i)), folded = fold(ch);
      for (let k = 0; k < folded.length; k++) at.push(i);
      flat += folded; i += ch.length;
    }
    const cut = (from, to = flat.length) => raw.slice(at[from] ?? raw.length, at[to] ?? raw.length);
    const hits = [];
    for (let from = 0; from < flat.length; from++) for (const word of starts.get(flat.slice(from, from + 2)) ?? []) {
      const to = from + word.length;
      if (!flat.startsWith(word, from)) continue;
      if (at[to] !== undefined && at[to] === at[to - 1]) continue;                                    // ends inside a syllable
      if ((digit(word[0]) && digit(flat[from - 1])) || (digit(word.at(-1)) && digit(flat[to]))) continue;   // "1번도로" in "11번도로"
      if (sides.has(word) && !SIDE_END.test(raw.slice(at[to - 1] + 1))) continue;
      hits.push({ ids: words.get(word), from, to });
    }
    for (const pattern of ROUTE_PATTERNS) for (const m of raw.matchAll(pattern)) {
      const start = at.findIndex(i => i >= m.index), end = at.findIndex(i => i >= m.index + m[0].length);
      hits.push({ ids: numbered.get(Number(m[1])) ?? [], from: start, to: end < 0 ? flat.length : end });
    }
    const found = [];
    for (const hit of hits.sort((a, b) => (b.to - b.from) - (a.to - a.from))) if (!found.some(x => hit.from < x.to && x.from < hit.to)) found.push(hit);
    if (!found.length && exact.has(flat)) found.push({ ids: exact.get(flat), from: 0, to: flat.length });
    found.sort((a, b) => a.from - b.from);
    const names = found.map((x, i) => {
      const behind = cut(x.to, found[i + 1]?.from), ahead = cut(found[i - 1]?.to ?? 0, x.from);
      return { ...x, rank: Math.max(...x.ids.map(rank)), rest: cut(x.to),
        beside: BESIDE.test(behind) || BESIDE_ON.test(behind) || BESIDE_OF.test(ahead), whole: x.from === 0 && x.to === flat.length };
    }).filter(x => x.ids.length);
    const last = names.at(-1);
    return { names, length: flat.length, lost: found.length > 0 && !names.length, open: !!last && last.to === flat.length && openings.has(flat.slice(last.from)) };
  }
  const weight = x => (!x.rank ? 1e6 : !x.beside ? 3e6 : inside(x.ids) ? 2e6 : 0) + x.rank * 1e3 + x.to - x.from;
  const main = names => names.reduce((best, x) => (best && weight(best) >= weight(x) ? best : x), null);

  const typos = new Map();
  function typo(text) {
    const flat = fold(text);
    if (!flat) return null;
    if (!typos.has(flat)) {
      let best = null;
      for (const [word, ids] of words) {
        const limit = Math.max(1, Math.floor(word.length / 6)), d = editDistance(flat, word, limit);
        if (d <= limit && (!best || d < best.d)) best = { d, ids };
      }
      typos.set(flat, best);
    }
    return typos.get(flat);
  }

  // of `ids`, those the fewest steps away from one of `from`; none when it takes more than `most`
  function closest(ids, from, step = joined, most = Infinity) {
    const seen = new Set(from);
    for (let ring = [...seen], n = 0; ring.length && n <= most; n++) {
      const reached = ids.filter(id => ring.includes(id));
      if (reached.length) return reached;
      ring = ring.flatMap(id => [...step(id)]).filter(id => !seen.has(id) && seen.add(id));
    }
    return [];
  }

  // status: { location, site, area } of a Status Window; prev, before: the last place and the one before it;
  // ahead: the places the trip under way leads to, its destination first. Returns { id, via }, via = the places around
  // it that the earlier fields name.
  return function locate(status, { prev = null, before = null, ahead = [] } = {}) {
    const texts = [status.location, status.site, status.area].map(text => String(text ?? '')), said = texts.map(namesIn);
    // a name that starts in an earlier field and goes on in this one
    function goesOn(field) {
      for (let i = field - 1; i >= 0; i--) if (said[i].open && said[field].length) {
        const name = namesIn(`${texts[i]} ${texts[field]}`).names.find(x => x.from < said[i].length && x.to > said[i].length && DOOR.test(x.rest));
        if (name) return name;
      }
      return null;
    }

    let here = main(said[0].names) ?? (said[0].lost ? null : typo(texts[0]));
    const passed = [];
    for (const field of [1, 2]) {
      const known = here?.ids ?? [], anywhere = known.every(id => byId.get(id).wide), on = goesOn(field);
      const next = on ?? main(said[field].names.filter(x => (field === 1 || x.whole) && !(known.length && known.every(id => x.ids.includes(id)))));
      if (!next) continue;
      const closer = next.ids.every(id => known.includes(id)) || (anywhere ? !next.beside || inside(next.ids)
        : (on || (!next.beside && inside(next.ids))) && closest(next.ids, known, near, 2).length > 0);
      if (!closer) continue;
      if (here) passed.push(here);
      here = next;
    }
    if (!here) return null;

    function pick(ids, hints) {
      const narrow = from => { if (ids.length > 1 && from.length) { const kept = closest(ids, from); if (kept.length) ids = kept; } };
      hints.forEach(narrow);
      const next = ahead.find(id => ids.includes(id));
      if (next) return next;
      if (prev) narrow([prev]);
      if (ids.length > 1) ids = ids.filter(id => id !== before);
      const p = byId.get(prev), far = id => Math.hypot(byId.get(id).x - p.x, byId.get(id).y - p.y);
      return p ? ids.reduce((best, id) => (far(id) < far(best) ? id : best)) : ids[0];
    }
    const others = said.flatMap(x => x.names).flatMap(x => x.ids).filter(id => !here.ids.includes(id));
    const id = pick(here.ids, [passed.at(-1)?.ids ?? [], others]), via = [];
    for (const { ids } of passed.toReversed()) {
      const around = pick(ids, [[via[0] ?? id]]);
      if (around !== id && around !== via[0]) via.unshift(around);
    }
    return { id, via };
  };
}
