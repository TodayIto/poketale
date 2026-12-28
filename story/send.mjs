import { wrapOoc, findOocs } from './chat.mjs';
import { readLog, turnSpan, hasEvents } from './narrate.mjs';
import { storyOoc, sentFormat, RESULT_LINE_RE } from './prompts.mjs';
import { outcomeOf } from './outcome.mjs';
import { hashKey, findTags, findMarks } from './blocks.mjs';
import { say } from './screen-text.mjs';
import { BAG_ITEMS } from '../engine/bag.mjs';
import { guideShows } from './guide.mjs';
import { TRAVEL_FORM } from './map-trip.mjs';
export { TRAVEL_FORM };

// What the plugin puts in a message besides OOC: action tags, marks, and a result line with its tag
const RESULT_WITH_TAG = new RegExp(String.raw`${RESULT_LINE_RE.source}(?=\s*<pkb#)`, 'g');
const ourParts = text => [...findOocs(text), ...findTags(text), ...findMarks(text)].sort((a, b) => b.start - a.start);
/** The text left when our parts are taken out (my own words) */
function ownWords(text) {
  let out = String(text ?? '').replace(RESULT_WITH_TAG, '');
  for (const part of ourParts(out)) out = out.slice(0, part.start) + out.slice(part.end);
  return out.trim();
}

export const sendWait = lang => ({ text: say(lang, 'notice.sendWait'), kind: 'info' });

export const isOurOoc = message => message?.role === 'user' && findOocs(message?.data ?? '').length > 0 && !ownWords(message.data);

function legacyEnd(log, upto) {
  if (!Number.isInteger(upto) || upto < 0) return 0;
  const next = log.findIndex(line => line === `|turn|${upto + 1}`);
  return next < 0 ? log.length : next;
}

export function sendRange({ sent = { upto: -1 }, log = [], to = log.length, ended = false, dex = null, illusions = null, format = 'key' }) {
  const first = !(sent?.count > 0 || sent?.upto >= 0);
  const from = first ? 0 : Number.isInteger(sent?.logEnd) ? sent.logEnd : legacyEnd(log, sent?.upto);
  const end = Math.min(Math.max(to ?? 0, 0), log.length);
  if (ended && sent?.ended && from >= end) return null; // everything already sent
  const read = readLog(log, { from, to: end, dex, illusions });
  if (!hasEvents(read, format) && !(ended && !sent?.ended)) return null; // the end (result) of a finished battle is sent once even with no new events
  const previous = format === 'scenes' && from > 0 ? readLog(log, { to: from, dex, illusions }) : null;
  return { from, to: end, first, read, ...(previous ? { previous } : {}) };
}

export const ownStarts = spec => (Array.isArray(spec?.p1?.team) ? spec.p1.team : [])
  .map(member => ({ species: String(member?.set?.species ?? ''), ability: String(member?.set?.ability ?? '') }));

export const illusionsOf = source => source?.illusions ?? source?.result?.illusions ?? null;

export function battleSpent(format, read) {
  if (!['scenes', 'summary', 'result'].includes(format)) return [];
  const spent = new Map();
  for (const t of read.turns) for (const e of t.events) {
    const ball = e.type === 'ball' && e.result !== 'blocked';
    const used = e.type === 'item' && e.mon.player === 'p1' && !e.failed && !BAG_ITEMS[e.item]?.reusable;
    if (!ball && !used) continue;
    const item = e.ball ?? e.item;
    if (!spent.has(item)) spent.set(item, { item, count: 0, ...(e.label ? { label: e.label } : {}) });
    spent.get(item).count++;
  }
  return [...spent.values()];
}

export function buildOoc(format, source, range, { lang = 'ko', en = null, guide = false, firstPerson = false } = {}) {
  const ended = !!source.result;
  let form = sentFormat(format, ended), lines = 0;

  const whole = form === 'result' && Array.isArray(source.log) ? readLog(source.log, { illusions: illusionsOf(source) }) : null;
  const text = storyOoc(form, { battle: source.battle, own: source.own ?? null, result: source.result, ended, first: range.first, read: range.read, whole,
    previous: range.previous, onScenes: count => { lines = count; if (!count) form = 'summary'; },
    stage: source.stage, over: source.over ?? null, lang, en, firstPerson });
  const span = turnSpan(range.read, form);

  const raid = format === 'scenes' && range.read.encounter === 'tera' ? 'tera' : source.raid;
  const shows = guide ? guideShows(range.read, { raid: ended && raid ? raid : false }) : '';
  return { text, info: { battle: source.key ?? '', turns: span ? [span.fromTurn, span.toTurn] : null, result: ended ? outcomeOf(source.result) : '', ...(guide ? { form } : {}),
    ...(guide && lines ? { lines } : {}), ...(shows ? { shows } : {}) } };
}

export function newUuid(crypto = globalThis.crypto) {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function markOoc(text, info = {}, newId = () => newUuid()) {
  const mark = hashKey(newId());
  return { wrapped: wrapOoc(text, { ...info, mark }), mark };
}

export const oocAhead = (wrapped, text) => `${wrapped}\n\n${String(text ?? '').replace(/^\s+/, '')}`;

export function insertOoc(chat, { text, info = {}, tail = '', newId = () => newUuid(), now = Date.now() }) {
  chat.message ??= [];
  const messages = chat.message;
  const { wrapped, mark } = markOoc(text, info, newId);
  const end = tail ? `\n${tail}` : '';
  const last = messages.at(-1);
  if (isOurOoc(last)) {
    last.data = `${String(last.data).replace(/\s+$/, '')}\n\n${wrapped}${end}`;
    last.chatId ??= newId();
    return { index: messages.length - 1, chatId: last.chatId, appended: true, mark };
  }
  const message = { role: 'user', data: `${wrapped}${end}`, chatId: newId(), time: now };
  messages.push(message);
  return { index: messages.length - 1, chatId: message.chatId, appended: false, mark };
}

// A trip chosen on the map waits in our last message as a story block of form "travel". Taking those out again lets
// a newer choice replace it; returns how many were removed. A message left empty is dropped.
export function dropWaitingTravel(chat) {
  const messages = chat?.message ?? [], last = messages.at(-1);
  if (!last || last.role !== 'user') return 0;
  const text = String(last.data ?? ''), trips = findOocs(text).filter(ooc => ooc.info.form === TRAVEL_FORM);
  if (!trips.length) return 0;
  let out = text;
  for (const trip of trips.reverse()) out = out.slice(0, trip.start) + out.slice(trip.end);
  out = out.replace(/\n{3,}/g, '\n\n').trim();
  if (out) last.data = out; else messages.pop();
  return trips.length;
}

export function replyTo(messages, mark) {
  const at = (messages ?? []).findIndex(m => findOocs(String(m?.data ?? '')).some(ooc => ooc.info.mark === mark));
  if (at < 0) return 'over';
  const below = messages[at + 1];
  if (!below) return 'waiting';
  return below.role === 'char' ? 'reply' : 'over';
}
