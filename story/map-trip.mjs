export const TRAVEL_FORM = 'travel';

export function tripTag(from, to, path, opened = []) {
  const opens = (path?.steps ?? []).flatMap((step, i) => (step.e.sets ?? []).filter(id => !opened.includes(id)).map(id => `${i + 1}:${id}`));
  return { path: [from, ...(path?.ids ?? [to])].join(','), ...(opens.length ? { opens: opens.join(',') } : {}) };
}

const TAG_RE = new RegExp(`<pkb-story(?=[^>]*\\sform="${TRAVEL_FORM}")([^>]*)>`, 'g');
const list = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? '').split(',').filter(Boolean);

export function tripIn(message) {
  const text = message?.role === 'user' ? String(message.data ?? '') : '';
  const tag = text.includes('<pkb-story') ? [...text.matchAll(TAG_RE)].at(-1)?.[1] : undefined;
  if (tag === undefined) return null;
  return { at: 0, arrival: list(tag, 'arrival')[0], path: list(tag, 'path'), opens: list(tag, 'opens').map(entry => {
    const colon = entry.indexOf(':');
    return { from: Number(entry.slice(0, colon)), id: entry.slice(colon + 1) };
  }) };
}

export function followTrip(trip, id, via = []) {
  const at = [id, ...via].map(place => trip.path.indexOf(place)).find(n => n >= trip.at) ?? -1;
  if (at < 0) return { trip: null, opened: [] };
  return { trip: at === trip.path.length - 1 ? null : { ...trip, at }, opened: trip.opens.filter(x => at >= x.from).map(x => x.id) };
}

export function ro(word) {
  const c = word.replace(/[)）\s]+$/, '').slice(-1).charCodeAt(0) - 0xac00;
  return !(c >= 0 && c <= 11171) || c % 28 === 0 || c % 28 === 8 ? `${word}로` : `${word}으로`;
}

export function eul(word) {
  const code = word.replace(/[)）\s]+$/, '').slice(-1).charCodeAt(0) - 0xac00;
  return `${word}${code >= 0 && code <= 11171 && code % 28 ? '을' : '를'}`;
}
export function rideLine(a, b, ride, lang) {
  return lang === 'ko' ? `${a}에서 ${eul(ride.ko)} 타고 ${ro(b)} 이동` : `Take ${ride.aboard} from ${a} to ${b}`;
}

export function travelPrompt(inner, { region, place, event }) {
  const lines = [];
  if (region && place) lines.push(`On arrival write Region: ${region} and Location: ${place} in the Status Window.`);
  if (event === 'dream') lines.push('Once {{user}} is awake on the island, record sinnoh: journey-dream in a Change Block.');
  if (event === 'wake') lines.push('Once {{user}} is back at the inn, record sinnoh: journey-returned in a Change Block.');
  if (event === 'camping') lines.push('Once {{user}} has the Camping Gear, record item: 🏕️ Camping Gear +1 in a Change Block.');
  return lines.length ? inner.replace(/\)$/, () => ' ' + lines.join(' ') + ')') : inner;
}
