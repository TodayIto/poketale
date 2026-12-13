import { findTags, hashKey } from './blocks.mjs';
import { IMPORT_VAR, SLOT_LOAD_KIND, inForce, readImports } from './import.mjs';
import { PROGRESS_VAR, progressMessage, readProgress } from './progress.mjs';
import { TABLE_VAR, readTable, tableStatus } from './state.mjs';
import { SAVE_VAR, readSave } from './save.mjs';
import { LAST_VAR, readLast } from './chat.mjs';
import { BATTLE_RULE_VAR } from './battle-rule.mjs';
import { CHAT_RULES_VAR } from './chat-rules.mjs';
import { BATTLES_OFF_VAR } from './battles-off.mjs';
import { GAME_WORLD_VAR } from './game-world.mjs';
import { SETTING_CHANGES_VAR } from './setting-changes.mjs';
import { isRecord, isUnreadable, readStored } from './stored.mjs';
import { slotProblem, SLOT_KIND, SLOT_VERSION } from './slots.mjs';
import { failed } from './failure.mjs';

const rules = [BATTLE_RULE_VAR, CHAT_RULES_VAR, BATTLES_OFF_VAR, GAME_WORLD_VAR, SETTING_CHANGES_VAR];
const records = [IMPORT_VAR, PROGRESS_VAR, TABLE_VAR, LAST_VAR, SAVE_VAR, ...rules];
const keyOf = mark => `pkb_slot_load_${encodeURIComponent(mark.chat)}:${mark.id}`;
const scope = chat => chat.id || chat.pkbSlotChatId;
const last = chat => chat.message?.findLast(progressMessage);
const stamp = chat => hashKey(chat.scriptstate?.[PROGRESS_VAR] ?? '');

export function markSlotLoad(chat, record) {
  if (!chat.id && !chat.pkbSlotChatId) chat.pkbSlotChatId = crypto.randomUUID();
  const message = last(chat);
  const at = message?.chatId ?? null;
  (message ?? chat).pkbSlotLoad = { chat: scope(chat), id: record.id, at, on: at };
}

export function slotAnchor(chat) {
  const valid = (mark, on) => mark && mark.chat === scope(chat) && mark.on === on && typeof mark.id === 'string';
  const message = chat.message?.findLast(m => progressMessage(m) && valid(m.pkbSlotLoad, m.chatId));
  if (message) return message.pkbSlotLoad;
  return valid(chat.pkbSlotLoad, null) ? chat.pkbSlotLoad : null;
}

const results = chat => (chat.message ?? []).flatMap(m => findTags(String(m.data ?? '')).map(({ key }) => [m.chatId, key]));
const loadOf = (imports, mark) => imports.find(i => i.id === mark.id && i.kind === SLOT_LOAD_KIND && i.at.chatId === mark.at);

export async function saveAnchor(storage, chat) {
  const mark = slotAnchor(chat);
  if (!mark || !inForceRecord(readImports(chat).imports, mark)) return;
  const end = last(chat);
  const next = { ...mark, on: end?.chatId ?? null, revision: stamp(chat) };

  for (let i = (chat.message?.length ?? 0) - 1; i >= 0; i--) {
    const message = chat.message[i];
    if (message.chatId === mark.on) break;
    if (progressMessage(message) && message.chatId) message.pkbSlotLoad = { ...next, on: message.chatId };
  }
  (end ?? chat).pkbSlotLoad = next;
  const vars = Object.fromEntries(records.map(key => [key, chat.scriptstate[key]]));
  const table = readTable(chat);
  const tags = results(chat).filter(([, key]) => Object.hasOwn(table.snaps, key));
  const text = JSON.stringify({ v: 1, mark: next, vars, tags });
  const key = keyOf(mark);
  await storage.setItem(key, text);
  return { mark: next, key, text };
}

function inForceRecord(imports, mark) {
  const record = loadOf(imports, mark);
  return record && inForce(record);
}

const indexKey = chat => `pkb_slot_index_${encodeURIComponent(chat)}`;
async function readIndex(storage, chat) {
  const raw = await storage.getItem(indexKey(chat));
  const { status, value } = readStored(raw, { shape: index => index.chat === chat && Array.isArray(index.loads)
    && index.loads.every(load => typeof load?.id === 'string' && (load.at === null || typeof load.at === 'string')) });
  if (isUnreadable(status)) throw failed('unreadable');
  return value?.loads ?? null;
}

export async function indexAnchor(storage, chat, actual, pending) { // -> verified (the chat read back holds this load)
  const { mark, text } = pending;
  // On upgrade the import history also identifies copies made before the index.
  const previous = await readIndex(storage, mark.chat) ?? readImports(chat).imports
    .filter(i => i.kind === SLOT_LOAD_KIND && i.anchored).map(i => ({ id: i.id, at: i.at.chatId }));
  const loads = [...previous.filter(i => i.id !== mark.id), { id: mark.id, at: mark.at }];
  const live = actual && slotAnchor(actual);
  const verified = live?.chat === mark.chat && live.id === mark.id && live.at === mark.at
    && live.on === mark.on && live.revision === mark.revision
    && records.every(key => actual.scriptstate?.[key] === chat.scriptstate[key])
    && await storage.getItem(pending.key) === text;
  const discard = new Set();
  if (verified) {
    const keep = new Set();
    const unmarked = new Set();
    const visit = (witness, on) => {
      if (witness?.chat === mark.chat && witness.on === on) keep.add(witness.id);
      else if (on) unmarked.add(on); // a missing mark on an earlier load may still be repaired
    };
    visit(actual.pkbSlotLoad, null);
    for (const message of actual.message ?? []) visit(message.pkbSlotLoad, message.chatId);
    // Only the newest copy per unmarked position can be offered.
    for (let i = loads.length - 1; i >= 0; i--) {
      const { id, at } = loads[i];
      if (unmarked.delete(at)) keep.add(id);
      if (!keep.has(id)) discard.add(id);
    }
  }
  const next = JSON.stringify({ v: 1, chat: mark.chat, loads: loads.filter(load => !discard.has(load.id)) });
  await storage.setItem(indexKey(mark.chat), next);
  if (discard.size && await storage.getItem(indexKey(mark.chat)) === next) {
    for (const id of discard) {
      try { await storage.removeItem(keyOf({ chat: mark.chat, id })); }
      catch (error) { console.warn('[poke-battle] 이전 저장 슬롯 사본을 지우지 못함', error); }
    }
  }
  return verified;
}

async function missingMark(storage, chat) {

  if (!chat.id) return null;
  const loads = await readIndex(storage, chat.id);
  if (!loads) return null;
  const messages = (chat.message ?? []).filter(progressMessage);
  const ids = new Set(messages.map(m => m.chatId));

  const current = slotAnchor(chat);
  const load = loads.findLast(i => i.id === current?.id || i.at && ids.has(i.at));
  if (!load || load.id === current?.id || messages.filter(m => m.chatId === load.at).length !== 1) return null;
  return { chat: chat.id, id: load.id, at: load.at, on: load.at };
}

async function readRepair(storage, chat, mark, manual) {
  const { status, imports } = readImports(chat);
  const current = loadOf(imports, mark);
  if (isUnreadable(status) || current && !inForce(current) || isUnreadable(tableStatus(chat))
    || isUnreadable(readProgress(chat).status)) return false;

  const table = readTable(chat);
  const live = results(chat);
  const missing = live.filter(([, key]) => !Object.hasOwn(table.snaps, key));
  if (!manual && current && !missing.length && mark.revision === stamp(chat)) return false;

  let raw, saved;
  try { raw = await storage.getItem(keyOf(mark)); saved = JSON.parse(raw); }
  catch (error) {
    if (manual) throw failed('unreadable');
    console.warn('[poke-battle] 저장 슬롯 사본을 읽지 못함', error);
    return false;
  }
  if (saved?.v !== 1 || saved.mark?.chat !== mark.chat || saved.mark.id !== mark.id || saved.mark.at !== mark.at
    || !isRecord(saved.vars) || !Array.isArray(saved.tags)
    || !saved.tags.every(pair => Array.isArray(pair) && typeof pair[1] === 'string')) return false;
  const copy = { scriptstate: saved.vars };
  const original = readImports(copy).imports;
  const record = loadOf(original, mark);
  if (!record || !inForce(record) || isUnreadable(tableStatus(copy)) || isUnreadable(readProgress(copy).status)
    || slotProblem({ ...record.slot, kind: SLOT_KIND, v: SLOT_VERSION, state: record.state })) return false;
  // A cancellation or an independent import is not a late copy.
  if (imports.some((entry, i) => !(manual && entry === current && entry.id === original[i]?.id)
    && JSON.stringify(entry) !== JSON.stringify(original[i]))) return false;

  const matches = (id, key) => live.some(([on, tag]) => tag === key && on === id);
  const lost = missing.some(([id, key]) => saved.tags.some(([on, tag]) => id === on && key === tag));
  const behind = mark.on === saved.mark.on && mark.revision === saved.mark.revision && mark.revision !== stamp(chat);
  if (!manual && current && !lost && !behind) return false;

  const ids = new Set(chat.message?.map(m => m.chatId));
  if (saved.tags.some(([id, key]) => (ids.has(id) || live.some(([, tag]) => tag === key)) && !matches(id, key))) return false;
  const archived = readTable(copy);
  if (live.some(([, key]) => Object.hasOwn(table.snaps, key) && !Object.hasOwn(archived.snaps, key))) return false;

  return { raw, record, saved, copy, table, archived, current, matches, live };
}

/** Validate the same copy and conflicts for the question and the write. */
export async function anchorOffer(storage, chat) {
  const mark = await missingMark(storage, chat);
  if (!mark) return null;
  const repair = await readRepair(storage, chat, mark, true);
  if (!repair) return null;
  const { record, raw } = repair;
  return { mark, raw, slot: { ...record.slot, state: record.state } };
}

export async function restoreAnchor(storage, chat, { manual = false, offer = null } = {}) {
  if (offer && !manual) return false;
  const mark = offer ? await missingMark(storage, chat) : slotAnchor(chat);
  if (!mark || offer && (mark.chat !== offer.mark.chat || mark.id !== offer.mark.id || mark.at !== offer.mark.at)) return false;
  const repair = await readRepair(storage, chat, mark, manual);
  if (!repair || offer && repair.raw !== offer.raw) return false;
  const { saved, copy, table, archived, current, matches, live } = repair;
  if (offer) chat.message.find(m => m.chatId === mark.at && progressMessage(m)).pkbSlotLoad = mark;
  const vars = chat.scriptstate ??= {};
  vars[IMPORT_VAR] = saved.vars[IMPORT_VAR];
  for (const key of rules) {
    if ((!current || vars[key] == null) && saved.vars[key] !== undefined) vars[key] = saved.vars[key];
  }
  if (saved.vars[PROGRESS_VAR]) vars[PROGRESS_VAR] = saved.vars[PROGRESS_VAR];
  for (const [id, key] of saved.tags) {
    if (!matches(id, key)) continue;
    for (const part of ['snaps', 'meta', 'acts']) {
      if (Object.hasOwn(archived[part], key)) table[part][key] = archived[part][key];
    }
  }
  if (saved.vars[TABLE_VAR]) {
    table.fills = { ...archived.fills, ...table.fills };
    vars[TABLE_VAR] = JSON.stringify(table);
  }
  const lastTag = readLast(copy)?.tag;
  if (lastTag && live.some(([, key]) => key === lastTag)) {
    vars[LAST_VAR] = saved.vars[LAST_VAR];
    const completed = readSave(copy);
    const attempt = readSave(chat)?.attempt;
    if (completed?.record && !completed.attempt && (!attempt || attempt.blockKey === completed.record.blockKey)) {
      vars[SAVE_VAR] = saved.vars[SAVE_VAR];
    }
  }
  return true;
}
