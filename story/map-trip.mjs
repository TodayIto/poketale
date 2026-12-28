// A trip chosen on the map, as it stands in the chat, and what getting through a crossing proves.
//
// The trip's own story tag names the places it goes through, and the Status Windows after it say how far it really got.
// That tells two things:
//  - Which of several places with one name the story means: the end of Diglett's Cave the trip was for, not the other.
//  - What has opened. Some roads open for good once you have been through them: Rusturf Tunnel once its rocks are
//    smashed, Victory Road once its boulders are moved. The map data says so on the crossing itself (`sets`), and the bot
//    is not asked to record it.
// So the record lives in the messages: a reply that is deleted or written again takes it back, and a trip that only
// reached the entrance, was given up or went another way opens nothing.

export const TRAVEL_FORM = 'travel';                             // the form of a trip's story tag

// What the tag of a trip says. `path` is its way on the ground (route() of story/map.mjs), none for a flight:
//   path   the places in order, from where you stand; only the two ends of a flight
//   opens  <n>:<condition> for each crossing that opens something new, n = the first place past it
export function tripTag(from, to, path, opened = []) {
  const opens = (path?.steps ?? []).flatMap((step, i) => (step.e.sets ?? []).filter(id => !opened.includes(id)).map(id => `${i + 1}:${id}`));
  return { path: [from, ...(path?.ids ?? [to])].join(','), ...(opens.length ? { opens: opens.join(',') } : {}) };
}

const TAG_RE = new RegExp(`<pkb-story(?=[^>]*\\sform="${TRAVEL_FORM}")([^>]*)>`, 'g');
const list = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? '').split(',').filter(Boolean);

// The newest trip in a message of ours, null without one. A ride (its line comes from a timetable, not from the map) has
// an empty path: it still puts an end to the trip before it.
export function tripIn(message) {
  const text = message?.role === 'user' ? String(message.data ?? '') : '';
  const tag = text.includes('<pkb-story') ? [...text.matchAll(TAG_RE)].at(-1)?.[1] : undefined;
  if (tag === undefined) return null;
  return { at: 0, path: list(tag, 'path'), opens: list(tag, 'opens').map(entry => {
    const colon = entry.indexOf(':');
    return { from: Number(entry.slice(0, colon)), id: entry.slice(colon + 1) };
  }) };
}

// A Status Window puts you at `id`, in the places `via`, while `trip` is under way. Returns the conditions the crossings
// behind it now open, and the trip as it goes on: null once it has arrived, left its path or turned back.
export function followTrip(trip, id, via = []) {
  const at = [id, ...via].map(place => trip.path.indexOf(place)).find(n => n >= trip.at) ?? -1;
  if (at < 0) return { trip: null, opened: [] };
  return { trip: at === trip.path.length - 1 ? null : { ...trip, at }, opened: trip.opens.filter(x => at >= x.from).map(x => x.id) };
}
