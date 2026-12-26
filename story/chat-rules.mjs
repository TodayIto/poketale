import { readStored, isRecord, isUnreadable } from './stored.mjs';
import { failed } from './failure.mjs';
import { anchorAtEnd } from './anchor.mjs';
import { isExpRate, isExpRateSetting, DEFAULT_EXP_RATE } from '../engine/exp.mjs';
import { TRADE_EVOLUTIONS, DEFAULT_TRADE_EVOLUTION_SETTING } from '../engine/evolution.mjs';
import { ERA_GIMMICK_MODES } from '../engine/era-gimmicks.mjs';
import { GENS, isGen, DEFAULT_GEN } from '../engine/rules.mjs';
import { BATTLE_STYLES } from '../engine/switch-style.mjs';

export const CHAT_RULES_VAR = '$pkb_chat_rules';

export const GIMMICK_MODE_IDS = Object.freeze(['gen', 'region', 'all']);

export const FOE_GIMMICK_MODE_IDS = Object.freeze([...GIMMICK_MODE_IDS, 'none']);

export const EXP_SHARE_IDS = Object.freeze(['always', 'gen']);
export const LEARN_MOVES_IDS = Object.freeze(['base', 'origin', 'location']);

const DIFFICULTY_IDS = Object.freeze(['easy', 'normal', 'hard', 'max']);
export const battleAiOf = values => DIFFICULTY_IDS.includes(values?.battleAi) ? values.battleAi
  : DIFFICULTY_IDS.includes(values?.difficulty) ? values.difficulty : 'normal';

export const LEVEL_IDS = Object.freeze(['base', 'original', 'match']);

export const levelChoices = ({ other = false, masked = false } = {}) => (other ? LEVEL_IDS.filter(id => id !== 'base') : masked ? LEVEL_IDS : []);

export const levelIn = (level, other = false) => (other && level === 'base' ? 'match' : LEVEL_IDS.includes(level) ? level : 'base');

export const CHAT_BATTLE_RULES = Object.freeze(['champions', 'auto', ...GENS]);
export const DEFAULT_CHAT_BATTLE_RULE = DEFAULT_GEN;

export const ZONE_TRIES = Object.freeze([0, 5, 10, 'unlimited']);
export const ZONE_TRIES_DEFAULT = 5;

const oneOf = ids => value => ids.includes(value);

const CHAT_ROWS = Object.freeze({
  difficulty: oneOf(DIFFICULTY_IDS),
  battleAi: oneOf(DIFFICULTY_IDS),
  level: oneOf(LEVEL_IDS),
  myGimmicks: oneOf(GIMMICK_MODE_IDS),

  myHeldGimmicks: oneOf([false, true]),
  foeGimmicks: oneOf(FOE_GIMMICK_MODE_IDS),
  eraGimmicks: oneOf(ERA_GIMMICK_MODES),
  expShare: oneOf(EXP_SHARE_IDS),
  learnMoves: oneOf(LEARN_MOVES_IDS),
  gameShop: oneOf([false, true]),
  tradeEvolution: oneOf(TRADE_EVOLUTIONS),
  expRate: isExpRateSetting,
  friendshipRate: isExpRate,
  hatchRate: isExpRate,
  iron: oneOf([false, true]),
  effectItems: oneOf([false, true]),
  battleStyle: oneOf(BATTLE_STYLES),
  firstPerson: oneOf([false, true]),

  zoneTries: oneOf(ZONE_TRIES),
});
export const CHAT_ROW_KEYS = Object.freeze(Object.keys(CHAT_ROWS));

export const isChatRow = (key, value) => Object.hasOwn(CHAT_ROWS, key) && CHAT_ROWS[key](value);

const LATER_ROWS = new Set(['level', 'myHeldGimmicks', 'battleAi', 'battleStyle', 'firstPerson', 'zoneTries']);

export const PRESET_ROWS = Object.freeze(['battleRule', 'battleAi', 'myGimmicks', 'myHeldGimmicks', 'foeGimmicks', 'eraGimmicks', 'expShare', 'learnMoves', 'gameShop', 'tradeEvolution']);

export const PRESETS = Object.freeze({
  casual: Object.freeze({ battleRule: 9, battleAi: 'normal', myGimmicks: 'all', myHeldGimmicks: true, foeGimmicks: 'region', eraGimmicks: 'enable', expShare: 'always', learnMoves: 'base', gameShop: false, tradeEvolution: 'level' }),
  classic: Object.freeze({ battleRule: 'auto', battleAi: 'normal', myGimmicks: 'gen', myHeldGimmicks: true, foeGimmicks: 'gen', eraGimmicks: 'disable', expShare: 'gen', learnMoves: 'origin', gameShop: true, tradeEvolution: 'cord' }),
});
export const PRESET_IDS = Object.freeze([...Object.keys(PRESETS), 'custom']);

export const withBattleAi = (spec, chatRows) => ({ ...spec, difficulty: battleAiOf(chatRows) });
export const presetOf = values => Object.keys(PRESETS).find(id => PRESET_ROWS.every(key => PRESETS[id][key] === (key === 'battleAi' ? battleAiOf(values) : values?.[key]))) ?? 'custom';

const isChatBattleRule = oneOf(CHAT_BATTLE_RULES);
const isGenRule = value => value === 'auto' || isGen(value);

const fillRows = (values, fallback) => {
  const rows = Object.fromEntries(CHAT_ROW_KEYS.map(key => [key, CHAT_ROWS[key](values?.[key]) ? values[key] : fallback[key]]));
  rows.battleAi = battleAiOf({ battleAi: values?.battleAi, difficulty: rows.difficulty });
  return rows;
};

export const CHAT_RULES_DEFAULT = Object.freeze({ difficulty: 'normal', level: 'base', ...Object.fromEntries(Object.entries(PRESETS.casual).filter(([key]) => key !== 'battleRule')),
  tradeEvolution: DEFAULT_TRADE_EVOLUTION_SETTING, expRate: DEFAULT_EXP_RATE, friendshipRate: DEFAULT_EXP_RATE, hatchRate: DEFAULT_EXP_RATE, iron: false, effectItems: false, battleStyle: 'set', firstPerson: false, zoneTries: ZONE_TRIES_DEFAULT });

export function legacyChatRules(settings, rule) {
  const s = settings ?? {};
  const gens = isGenRule(rule);
  const values = fillRows({
    difficulty: s.difficulty, tradeEvolution: s.tradeEvolution, expRate: s.expRate, friendshipRate: s.friendshipRate, hatchRate: s.hatchRate, iron: s.iron === true,
    effectItems: s.effectItems === true,
    myGimmicks: gens || rule === 'champions' ? 'gen' : 'all',
    foeGimmicks: s.foeGimmicks === 'pokerogue' ? 'all' : CHAT_ROWS.foeGimmicks(s.foeGimmicks) && s.foeGimmicks !== 'region' ? s.foeGimmicks : gens ? 'gen' : 'region',
    ...(gens ? { eraGimmicks: s.eraGimmicks, expShare: s.expShare, learnMoves: s.learnMoves, gameShop: s.gameShop } : {}),
  }, { ...CHAT_RULES_DEFAULT, eraGimmicks: gens ? 'disable' : PRESETS.casual.eraGimmicks });
  return { battleRule: isChatBattleRule(rule) ? rule : DEFAULT_CHAT_BATTLE_RULE, values };
}

export function chatStartOf(settings) {
  const stored = isRecord(settings?.chatStart) ? settings.chatStart : null;
  const legacy = legacyChatRules(settings, settings?.battleRule ?? settings?.rule ?? 'mainline');
  if (!stored) return { battleRule: legacy.battleRule, ...legacy.values };
  return { battleRule: isChatBattleRule(stored.battleRule) ? stored.battleRule : legacy.battleRule, ...fillRows(stored, legacy.values) };
}

const valuesShape = values => isRecord(values) && CHAT_ROW_KEYS.every(key => (LATER_ROWS.has(key) && values[key] === undefined) || CHAT_ROWS[key](values[key]));

const beforeShape = before => isRecord(before) && Object.entries(before).every(([key, value]) => !Object.hasOwn(CHAT_ROWS, key) || CHAT_ROWS[key](value));
const changeShape = change => isRecord(change) && typeof change.time === 'number' && isRecord(change.at) && beforeShape(change.before);
const knownOf = before => Object.fromEntries(Object.entries(before).filter(([key]) => Object.hasOwn(CHAT_ROWS, key)));

const readChatRulesRaw = chat => readStored(chat?.scriptstate?.[CHAT_RULES_VAR], {
  shape: v => valuesShape(v.values) && (v.changes === undefined || (Array.isArray(v.changes) && v.changes.every(changeShape))),
});

export function readChatRules(chat) {
  const { status, value } = readChatRulesRaw(chat);
  if (status !== 'ok') return { status, values: null, changes: [] };
  const changes = (value.changes ?? []).map(change => {
    const before = knownOf(change.before);
    if (value.values.battleAi === undefined && before.difficulty !== undefined) before.battleAi ??= before.difficulty;
    return { ...change, before };
  });
  return { status, values: fillRows(value.values, CHAT_RULES_DEFAULT), changes };
}

export const progressVersionOf = chat => readChatRulesRaw(chat).value?.progressVersion ?? null;

export function recordProgressVersion(chat, version) {
  const { value } = readChatRulesRaw(chat);
  if (!value || value.progressVersion === version) return false;
  chat.scriptstate[CHAT_RULES_VAR] = JSON.stringify({ ...value, progressVersion: version });
  return true;
}

export function withChatRules(chat, settings) {
  const { values } = readChatRules(chat);
  return values ? { ...settings, ...values } : settings;
}

export function recordChatRules(chat, patch, now, { time = Date.now(), active = null } = {}) {
  const { status, values, changes } = readChatRules(chat);
  if (isUnreadable(status)) throw failed('unreadable');
  const next = fillRows({ ...(values ?? now), ...patch }, CHAT_RULES_DEFAULT);
  const changed = values ? CHAT_ROW_KEYS.filter(key => values[key] !== next[key]
    || (active && Object.hasOwn(patch, key) && active[key] !== next[key])) : CHAT_ROW_KEYS;
  if (!changed.length) return false;
  const messages = chat?.message ?? [];

  const kept = values ? [...changes, { time, at: anchorAtEnd(messages), before: Object.fromEntries(changed.map(key => [key, values[key]])) }] : changes;
  const progressVersion = progressVersionOf(chat);
  chat.scriptstate ??= {};
  chat.scriptstate[CHAT_RULES_VAR] = JSON.stringify({ v: 1, values: next, ...(kept.length ? { changes: kept } : {}), ...(progressVersion === null ? {} : { progressVersion }) });
  return true;
}

