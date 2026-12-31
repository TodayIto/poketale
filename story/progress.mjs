import { findBlocks, findMarks, findTags, hashKey } from './blocks.mjs';
import { CHAT_RULES_VAR, progressVersionOf, recordProgressVersion } from './chat-rules.mjs';
import { statusWindows } from './compat.mjs';
import { isRecord, readKept, readStored } from './stored.mjs';

export const PROGRESS_VAR = '$pkb_progress';
export const PROGRESS_BACKUP_VAR = '$pkb_progress_backup';
export const PROGRESS_VERSION = 1;

const validId = id => typeof id === 'string' && id.trim() !== '';
const isPath = path => Array.isArray(path) && path.length > 0
  && path.every(key => typeof key === 'string' || Number.isSafeInteger(key) && key >= 0);
const isChange = change => Array.isArray(change) && (change.length === 1 || change.length === 2) && isPath(change[0]);
const isPoint = point => isRecord(point) && isRecord(point.state) && point.state.v === 1
  && Array.isArray(point.state.party) && Array.isArray(point.state.box) && isRecord(point.state.bag) && isRecord(point.state.dex)
  && Array.isArray(point.state.dex.seen) && Array.isArray(point.state.dex.caught) && (point.scene === null || isRecord(point.scene));
const isStep = step => isRecord(step) && validId(step.id) && typeof step.stamp === 'string'
  && Array.isArray(step.changes) && step.changes.every(isChange) && (step.source === undefined || typeof step.source === 'string')
  && (step.time === undefined || Number.isFinite(step.time));
const progressShape = value => isPoint(value.base) && Array.isArray(value.steps) && value.steps.every(isStep)
  && new Set(value.steps.map(step => step.id)).size === value.steps.length
  && (value.inputs === undefined || typeof value.inputs === 'string') && (value.table === undefined || isRecord(value.table))
  && (value.ruleOrigin013 === undefined || validId(value.ruleOrigin013?.id) && typeof value.ruleOrigin013.stamp === 'string')
  && (value.ruleEnd013 == null || validId(value.ruleEnd013))
  && (value.dormant === undefined || Array.isArray(value.dormant) && value.dormant.every(validId))
  && (value.prefix === undefined || Array.isArray(value.prefix) && value.prefix.every(row => Array.isArray(row) && validId(row[0])
    && (row[1] === 'char' || row[1] === 'user') && typeof row[2] === 'string'));

const readRecord = readKept(raw => {
  const parsed = readStored(raw, { v: PROGRESS_VERSION, shape: progressShape });
  if (parsed.status !== 'ok') return parsed;
  const { table, steps } = parsed.value;
  return table && !readProgressTable(table) || !progressPoint(parsed.value, steps.length - 1) ? { status: 'corrupt', value: null } : parsed;
}, 2); // the record and its backup

const progressReadCache = new WeakMap();
export function readProgress(chat) {
  const raw = chat?.scriptstate?.[PROGRESS_VAR], marker = chat?.scriptstate?.[CHAT_RULES_VAR];
  const cached = progressReadCache.get(chat);
  if (cached && cached.raw === raw && cached.marker === marker) return cached.result;
  let result = readRecord(raw);
  if (result.status === 'none' && progressVersionOf(chat) !== null) result = { status: 'lost', value: null };
  if (chat && typeof chat === 'object') progressReadCache.set(chat, { raw, marker, result });
  return result;
}

function recordNewProgress(chat, progress, keepBackup = false) {
  if (progress?.v !== PROGRESS_VERSION || !progressShape(progress)) return false;
  if (progressOf(chat, progress).status !== 'ok') return false;
  const text = JSON.stringify(progress);
  if (progressVersionOf(chat) !== PROGRESS_VERSION && !recordProgressVersion(chat, PROGRESS_VERSION)) return false;
  // Keep a single raw record, never a chain of nested backups.
  if (!keepBackup && readProgress(chat).status === 'ok') chat.scriptstate[PROGRESS_BACKUP_VAR] = chat.scriptstate[PROGRESS_VAR];
  chat.scriptstate[PROGRESS_VAR] = text;
  return true;
}

/** The caller persists both fields in the same chat write. */
export function recordInitialProgress(chat, progress) {
  return readProgress(chat).status === 'none' && recordNewProgress(chat, progress);
}

export function returningProgress(chat, current) {
  const first = chat.message?.find(progressMessage);
  if (!first || !current.dormant?.includes(first.chatId) || current.steps.some(step => step.id === first.chatId)) return null;
  const raw = chat.scriptstate?.[PROGRESS_BACKUP_VAR];
  if (!raw) return null;
  const { status, value } = readProgress({ scriptstate: { [PROGRESS_VAR]: raw } });
  if (status !== 'ok' || progressOf(chat, value).status !== 'ok' || !progressTimeline(chat, value)) return null;
  const dormant = new Set([...(value.dormant ?? []), ...current.dormant, ...current.steps.map(step => step.id),
    ...(current.prefix ?? []).map(row => row[0])]);
  for (const step of value.steps) dormant.delete(step.id);
  for (const [id] of value.prefix ?? []) dormant.delete(id);
  return { ...value, dormant: [...dormant] };
}

export function canRebuildProgress(chat) {
  const { status, value } = readProgress(chat);
  if (progressVersionOf(chat) !== PROGRESS_VERSION) return false;
  return status === 'lost' || status === 'corrupt'
    || status === 'ok' && !!chat.message?.some(progressMessage) && !progressTimeline(chat, value) && !returningProgress(chat, value);
}

export function recordRebuiltProgress(chat, progress) {
  return canRebuildProgress(chat) && recordNewProgress(chat, progress);
}

export function recordProgress(chat, progress) {
  const { status, value } = readProgress(chat);
  if (status === 'none') return recordInitialProgress(chat, progress);
  if (status !== 'ok') return false;

  if (progress.steps[0]?.id !== value.steps[0]?.id) {
    if (returningProgress(chat, value)) return recordNewProgress(chat, progress);
    if (replacedProgressIds(chat, value)) {

      const raw = chat.scriptstate[PROGRESS_BACKUP_VAR];
      const backup = raw && value.steps.length === 1 && !value.prefix
        && readProgress({ scriptstate: { [PROGRESS_VAR]: raw } }).value;
      const keep = backup && (backup.steps.length > 1 || backup.prefix)
        && value.dormant?.includes(backup.steps.at(-1)?.id);
      return recordNewProgress(chat, progress, keep);
    }
  }
  const text = JSON.stringify(progress);
  if (chat.scriptstate[PROGRESS_VAR] === text) return false;
  if (progressVersionOf(chat) !== PROGRESS_VERSION && !recordProgressVersion(chat, PROGRESS_VERSION)) return false;
  chat.scriptstate[PROGRESS_VAR] = text;
  return true;
}

export function progressAfterWrite(chat, expected, previous) {
  const { status, value } = readProgress(chat);
  if (status !== 'ok') return status;
  if (progressVersionOf(chat) !== expected.v) return 'conflict';
  if (previous && chat.scriptstate[PROGRESS_VAR] === previous && previous !== JSON.stringify(expected)) return 'behind';
  if (progressChanges({ prefix: value.prefix ?? [], table: value.table ?? null },
    { prefix: expected.prefix ?? [], table: expected.table ?? null }).length) return 'conflict';
  if (progressChanges(value.base, expected.base).length || value.steps.length > expected.steps.length) return 'conflict';
  if (value.steps.some((step, index) => progressChanges(step, expected.steps[index]).length)) return 'conflict';
  if ((value.dormant ?? []).some(id => !expected.dormant?.includes(id))) return 'conflict';
  if (value.steps.length < expected.steps.length) return 'behind';
  return progressChanges(value, expected).length ? 'conflict' : 'confirmed';
}

export const progressMessage = message => message && !message.isComment && (message.role === 'char' || message.role === 'user');

const stamps = new WeakMap(); // message -> its stamp while it holds the same text, time and role
export function progressStamp(message) {
  const { data, time, role, disabled } = message, kept = stamps.get(message);
  if (kept && kept.data === data && kept.time === time && kept.role === role && kept.disabled === disabled) return kept.stamp;
  const stamp = stampOf(message);
  stamps.set(message, { data, time, role, disabled, stamp });
  return stamp;
}
function stampOf(message) {
  const text = String(message.data ?? '');
  const time = Number.isFinite(message.time) ? message.time : '';
  return `${message.role}:${Number(!!message.disabled)}:${time}:${text.length}:${hashKey(text)}`;
}

export function progressSource(message, reading, mentions) {
  const text = String(message.data ?? '');
  const spans = [...findBlocks(text, reading), ...findTags(text), ...findMarks(text), ...statusWindows(text)]
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const kept = [...mentions];
  let end = 0;
  for (const span of spans) {
    if (span.end > end) kept.push(text.slice(Math.max(end, span.start), span.end));
    end = Math.max(end, span.end);
  }
  return kept.join('\n');
}

export function replacedProgressIds(chat, progress) {
  const known = new Set([...progress.steps.map(step => step.id), ...(progress.dormant ?? []),
    ...(progress.prefix ?? []).map(row => row[0])]);
  const seen = new Set();
  for (const message of chat.message ?? []) {
    if (!progressMessage(message)) continue;
    const id = message.chatId;
    if (!validId(id) || known.has(id) || seen.has(id)) return null;
    seen.add(id);
  }
  return seen.size ? known : null;
}

/** The message a saved step stands for: its game-bearing text under its ID */
export const archivedMessage = step => ({ chatId: step.id, role: step.stamp.split(':', 1)[0], data: step.source ?? '', ...(Number.isFinite(step.time) ? { time: step.time } : {}) });
export const prefixMessages = progress => (progress.prefix ?? []).map(([chatId, role, data]) => ({ chatId, role, data }));

export function progressTimeline(chat, progress) {
  const ids = new Map(progress.steps.map((step, index) => [step.id, index]));
  const messages = prefixMessages(progress);
  const indices = new Map(), archived = new Map(), seen = new Set(messages.map(message => message.chatId));
  let at = -1, fork = false;
  for (const [index, message] of (chat.message ?? []).entries()) {
    if (!progressMessage(message)) continue;
    const id = message.chatId;
    if (!validId(id) || seen.has(id)) return null;
    seen.add(id);
    const next = ids.get(id);
    if (next === undefined) {
      if (at < 0) return null;
      fork = true;
    } else {
      if (fork || next <= at) return null;
      for (let i = at + 1; i < next; i++) {
        const row = progress.steps[i];
        messages.push(archivedMessage(row));
        archived.set(row.id, row);
      }
      at = next;
    }
    indices.set(index, messages.length);
    messages.push(message);
  }
  if (at < 0) return null;
  return { messages, indices, archived, at, fork };
}

export function progressChanges(before, after) {
  const changes = [], path = []; // one path, walked in place: copied only into a change
  const deeper = (left, right, key) => { path.push(key); find(left, right); path.pop(); };
  function find(left, right) {
    if (left === right) return;
    if (Array.isArray(left) && Array.isArray(right)) {
      const shared = Math.min(left.length, right.length);
      for (let index = 0; index < shared; index++) deeper(left[index], right[index], index);
      for (let index = shared; index < right.length; index++) changes.push([[...path, index], right[index]]);
      if (shared < left.length) changes.push([[...path, 'length'], shared]);
    } else if (isRecord(left) && isRecord(right)) {
      for (const key of Object.keys(left)) if (!Object.hasOwn(right, key)) changes.push([[...path, key]]);
      for (const key of Object.keys(right)) {
        if (Object.hasOwn(left, key)) deeper(left[key], right[key], key);
        else changes.push([[...path, key], right[key]]);
      }
    } else {
      changes.push([[...path], right]);
    }
  }
  find(before, after);
  return changes;
}

const own = value => (value && typeof value === 'object' ? structuredClone(value) : value);
function applyChanges(point, changes) {
  for (const [path, value] of changes) {
    const last = path.length - 1, key = path[last];
    let into = point;
    for (let i = 0; i < last; i++) {
      if (!Object.hasOwn(into, path[i])) return false;
      into = into[path[i]];
      if (!isRecord(into) && !Array.isArray(into)) return false;
    }
    if (Array.isArray(into)) {
      if (key === 'length') {
        if (!Number.isSafeInteger(value) || value < 0 || value > into.length) return false;
        into.length = value;
      } else {
        if (typeof key !== 'number' || key > into.length || value === undefined) return false;
        into[key] = own(value);
      }
    } else if (value === undefined) {
      if (!Object.hasOwn(into, key)) return false;
      delete into[key];
    } else {
      Object.defineProperty(into, key, { value: own(value), configurable: true, writable: true, enumerable: true });
    }
  }
  return true;
}

const isEmpty = state => Object.keys(state).length === 0;
const keepsNone = (acts, tag, changes) => changes.length === 0 && acts[tag]?.v === 2;

export function archiveProgressTable({ snaps, ...table }) {
  let before = {};
  const snapshots = Object.entries(snaps).map(([tag, state]) => {
    if (isEmpty(state) && keepsNone(table.acts, tag, [])) return [tag, []];
    const changes = progressChanges(before, state);
    before = state;
    return [tag, changes];
  });
  return { ...table, snapshots };
}

function eachSnapshot(snapshots, visit) {
  const state = {};
  for (const row of snapshots) {
    if (!Array.isArray(row) || !validId(row[0]) || !Array.isArray(row[1]) || !row[1].every(isChange) || !applyChanges(state, row[1])) return false;
    visit(row[0], state, row[1]);
  }
  return true;
}

const tablesOk = new WeakMap();
function readProgressTable(archive) {
  if (!tablesOk.has(archive)) {
    const { snapshots, fills, meta, acts } = archive;
    tablesOk.set(archive, Array.isArray(snapshots) && [fills, meta, acts].every(isRecord) && eachSnapshot(snapshots, () => {}));
  }
  return tablesOk.get(archive) ? archive : null;
}

const mergedTables = new WeakMap();

export function progressTable(progress, live) {
  if (!progress.table) return live;
  const saved = readProgressTable(progress.table);
  if (!saved) return null;
  const kept = mergedTables.get(saved);
  if (kept && kept.live === live) return kept.table;

  const snaps = Object.create(null);
  eachSnapshot(saved.snapshots, (tag, state, changes) => { snaps[tag] = Object.hasOwn(live.snaps, tag) ? live.snaps[tag] : keepsNone(saved.acts, tag, changes) ? {} : structuredClone(state); });
  const table = { v: 1, snaps: { ...snaps, ...live.snaps }, fills: { ...saved.fills, ...live.fills }, meta: { ...saved.meta, ...live.meta }, acts: { ...saved.acts, ...live.acts } };
  mergedTables.set(saved, { live, table });
  return table;
}

const POINT_BACK = 30;
const pointsOf = new WeakMap();

export function progressPoint(progress, index) {
  if (!Number.isSafeInteger(index) || index < -1 || index >= progress.steps.length || !isPoint(progress.base)) return null;
  const { base, steps } = progress, was = pointsOf.get(progress);
  const from = was && was.base === base && was.steps === steps && was.index <= index ? was : { index: -1, point: base };
  const point = structuredClone(from.point), keep = index - POINT_BACK;
  for (let i = from.index + 1; i <= index; i++) {
    if (!applyChanges(point, steps[i].changes) || !isPoint(point)) return null;
    if (i === keep) pointsOf.set(progress, { base, steps, index: i, point: structuredClone(point) });
  }
  return point;
}

export function progressOf(chat, progress, { uptoIndex } = {}) {
  const ids = new Map(progress.steps.map((step, index) => [step.id, index]));
  const messages = chat?.message ?? [];
  const end = Math.min(uptoIndex ?? messages.length - 1, messages.length - 1);
  let matched = -1, at = -1, changed = null;
  for (let i = 0; i <= end; i++) {
    const message = messages[i];
    if (!progressMessage(message)) continue;
    if (!validId(message.chatId)) return { status: 'ambiguous' };
    const next = ids.get(message.chatId);
    if (next !== undefined && next <= at) return { status: 'ambiguous' };
    if (next === undefined || progress.steps[next].stamp !== progressStamp(message)) {
      changed = i;
      if (next !== undefined) at = next - 1;
      break;
    }
    matched = i;
    at = next;
  }
  if (matched < 0 && changed === null && uptoIndex === undefined) return { status: 'ambiguous' };
  if (matched < 0 && at < 0 && changed !== null && progress.steps.length && !ids.has(messages[changed].chatId)) return { status: 'ambiguous' };
  const point = progressPoint(progress, at);
  return point ? { status: changed === null ? 'ok' : 'changed', at, matched, changed, ...point } : { status: 'corrupt' };
}

export function compactProgress(chat, progress, limit) {
  if (JSON.stringify(progress).length <= limit) return null;
  const first = chat.message?.find(progressMessage);
  if (!first) return null;
  const start = progress.steps.findIndex(step => step.id === first.chatId && step.stamp === progressStamp(first));
  if (start <= 0) return null;

  const before = progressOf(chat, progress);
  if (before.status !== 'ok') return null;
  const base = progressPoint(progress, start - 1);
  if (!base) return null;
  const candidate = { ...progress, base, steps: progress.steps.slice(start) };
  const after = progressOf(chat, candidate);
  return after.status === 'ok' && progressChanges(before.state, after.state).length === 0
    && progressChanges({ scene: before.scene }, { scene: after.scene }).length === 0 ? candidate : null;
}
