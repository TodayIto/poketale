import { readStored, isUnreadable, isRecord } from './stored.mjs';
import { readProgress } from './progress.mjs';

export const MAP_HISTORY = '$pkb_map_history';
const KEEP_LOST = 20; // the newest rows stay also while they are taken back

const read = chat => readStored(chat?.scriptstate?.[MAP_HISTORY], { shape: data => Array.isArray(data.rows) && data.rows.every(isRecord) });
const rowsOf = chat => (chat?.scriptstate?.[MAP_HISTORY] ? read(chat).value?.rows ?? [] : []);
const isStart = row => Object.hasOwn(row, 'start');

const nameOf = (m, i) => (m?.chatId != null ? `${m.chatId}|${Number.isFinite(m.time) ? m.time : ''}` : Number.isFinite(m?.time) ? `|${m.time}` : `#${i}`);
const timeOf = name => parseFloat(/[^|]*$/.exec(name)[0]); // NaN: none
const namesOf = chat => (chat?.message ?? []).map(nameOf);
const placesOf = names => new Map(names.map((name, i) => [name, i]));

const seenNames = new Map();
const SEEN_CHATS = 4;

const orderOf = chat => seenNames.get(chat.id) ?? readProgress(chat).value?.steps.map((step, i) => nameOf({ chatId: step.id, time: step.time }, i));

const cutOff = (row, name, names) => name !== row.first && names.length > 0 && names.every(left => timeOf(left) > timeOf(name));

function settled(row, names, places, order) {
  const on = row.on ?? null, at = on === null ? -1 : places.get(on);
  if (on === null) return row;
  if (at !== undefined) {
    const next = places.get(row.next) > at ? row.next : names[at + 1], first = places.has(row.first) ? row.first : names[0];
    if (next === row.next && first === row.first && !('alt' in row) && !row.back) return row;
    const { alt, back, next: _, ...rest } = row, after = alt || back ? names[at + 1] : next;
    return { ...rest, first, ...(after !== undefined ? { next: after } : {}) };
  }
  if (row.back) { const { back, ...rest } = row; return row.alt && places.has(row.alt.name) ? rest : row; }
  if (row.alt?.name === null) return row;
  if (row.alt && places.has(row.alt.name)) {
    const next = names[places.get(row.alt.name) + 1];
    return next === undefined || places.has(row.next) && row.next !== row.alt.name ? row : { ...row, next };
  }
  const lost = row.alt?.name ?? on, seen = order(), was = seen?.indexOf(lost) ?? -1;
  const to = (name, before) => {
    const { next: _, ...rest } = row, next = names[(places.get(name) ?? -1) + 1];
    return { ...rest, alt: { name, ...(before ? { before: true } : {}) }, ...(next !== undefined ? { next } : {}) };
  };

  const takenBack = last => (isStart(row) ? to(last ?? null) : { ...row, back: true });
  if (was >= 0) {
    const after = seen.slice(was + 1).find(name => places.has(name));
    if (after !== undefined) return to(after, true);
    const left = seen.slice(0, was).findLast(name => places.has(name));
    return left === undefined && cutOff(row, lost, names) ? to(null) : takenBack(left);
  }
  if (places.has(row.next)) return to(row.next, true);
  if (places.has(row.first)) return takenBack(names.slice(0, row.index).findLast(name => !(timeOf(name) >= timeOf(on))));
  return row.next !== undefined || cutOff(row, lost, names) ? to(null) : takenBack(null);
}
const settledRows = chat => {
  const rows = rowsOf(chat);
  if (!rows.length) return { rows, now: rows, names: [], places: null };
  const names = namesOf(chat), places = placesOf(names), order = () => orderOf(chat);
  return { rows, now: rows.map(row => settled(row, names, places, order)), names, places };
};

function placeOf(row, places) {
  if (!row.on) return -1;
  if (row.back) return undefined;
  if (!row.alt) return places.get(row.on);
  return row.alt.name === null ? -1 : places.get(row.alt.name) - (row.alt.before ? 1 : 0);
}

export function mapHistory(chat) {
  const { now, places } = settledRows(chat);
  return now.flatMap(row => {
    const at = placeOf(row, places), { on, index, next, first, alt, back, ...event } = row;
    return at === undefined ? [] : [{ ...event, at }];
  });
}

export const mapSession = rows => rows.findLast(isStart);

function write(chat, rows) {
  chat.scriptstate ??= {};
  chat.scriptstate[MAP_HISTORY] = JSON.stringify({ v: 1, rows });
}
const madeAt = (names, at) => (at < 0 ? { on: null } : { on: names[at], index: at, first: names[0], ...(names[at + 1] !== undefined ? { next: names[at + 1] } : {}) });

export function recordMap(chat, event, at = (chat.message?.length ?? 0) - 1) {
  if (isUnreadable(read(chat).status)) throw new Error('unreadable map history');
  const { now } = settledRows(chat);
  write(chat, [...now.filter((row, i) => !row.back || i >= now.length - KEEP_LOST), { ...event, ...madeAt(namesOf(chat), at) }]);
}

export function beforeTrip(chat) {
  const { now, places, names } = settledRows(chat), at = names.length - 1;
  if (chat?.message?.[at]?.role !== 'user') return;
  const here = row => row.on !== null && placeOf(row, places) === at;
  if (now.some(here)) write(chat, now.map(row => { if (!here(row)) return row; const { on, index, next, first, alt, back, ...event } = row; return { ...event, ...madeAt(names, at - 1), next: undefined }; }));
}

export function mapDue(chat) {
  const { rows, now, names } = settledRows(chat);
  if (now.some((row, i) => row !== rows[i])) return true;
  if (rows.length && chat.id != null) {
    seenNames.delete(chat.id);
    seenNames.set(chat.id, names);
    if (seenNames.size > SEEN_CHATS) seenNames.delete(seenNames.keys().next().value);
  }
  return false;
}
export function keepMap(chat) {
  const { rows, now } = settledRows(chat);
  if (now.some((row, i) => row !== rows[i])) write(chat, now);
}

export function mapRequest(chat, now, regions) {
  const messages = chat.message ?? [], at = messages.length - 1;
  const first = regions.filter(region => {
    if (!region || now.tracked.includes(region)) return false;
    const entry = now.entered[region];
    // The invitation is requested in Kanto, before setting foot on the islands.
    if (entry === undefined) return region === 'sevii' && now.here?.region === 'kanto';

    if (now.startedAt === entry && messages.slice(0, entry + 1).filter(m => m.role === 'char').length > 1) return false;
    return !messages.slice(entry + 1).some(m => m.role === 'char');
  });
  if (!first.length || at < 0) return null;
  const name = nameOf(messages[at], at);
  return fresh => {
    if (nameOf(fresh.message?.[at], at) !== name) return false;
    const known = new Set(mapHistory(fresh).flatMap(row => row.tracked ?? [])), left = first.filter(region => !known.has(region)); // two requests before the first was written
    if (!left.length) return false;
    recordMap(fresh, { tracked: left }, at);
    return true;
  };
}
