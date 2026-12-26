import { sceneLines } from './scenes.mjs';
import { factPerson, initialPoss } from './first-person.mjs';
import { TERA_RAID_FIELD, ZONE_TERA } from './raid-texts.mjs';
import { battleItemName, battleKind, createNamer, trainerName, secondName, partnerName, stageTrainer, ownLabel } from './ai-names.mjs';
import { outcomeOf } from './outcome.mjs';
import { OGERPON_MASKS } from '../engine/ogerpon.mjs';
import { STATS } from '../engine/mon.mjs';
import { keyLines, summaryLine, endFacts, turnSpan, endReveals, withAllies } from './narrate.mjs';
import { customText } from './custom-items.mjs';
import { OUTSIDE_ITEMS, REPELS } from './items.mjs';

export const OUTCOME_EN = { win: 'Win', lose: 'Loss', forfeit: 'Forfeit (loss)', run: 'Ran away', capture: 'Caught', stop: 'Stopped' };

export const outcomeText = outcome => OUTCOME_EN[outcome] ?? outcome;

const wildMons = battle => (battle.team?.length ? battle.team : [{ species: 'Pokémon' }]);

const trainersText = (battle, join) => (battle?.foePartner ? `${trainerName(battle)}${join}${secondName(battle)}` : trainerName(battle));

export function opponentText(battle, namer) {
  if (battle?.wild) return wildMons(battle).map(mon => `Wild ${namer.species(mon.species)}${mon.level ? ` Lv${mon.level}` : ''}`).join(' & ');
  return trainersText(battle, ' & ');
}

export function partnerField(battle, kind, mons, presence = 'appeared') {
  if (kind !== 'tag' && kind !== 'titan') return [];
  const first = battle?.partner?.name;

  if (!battle?.terapagosBoss || !mons?.some(mon => mon.owner)) return first ? [`Partner: ${first}`] : [];
  const owners = new Set(mons.filter(mon => mon[presence]).map(mon => mon.owner));

  const names = owners.delete(first) ? [first, ...owners] : [...owners];

  return names.length > 1 ? [`Partners: ${names.join(', ')}`] : names.length ? [`Partner: ${names[0]}`] : [];
}

export const BACK_TO_BACK = {

  resultField: (battle, outcomes) => `Battles: ${outcomes.map((outcome, i) => `${outcomeText(outcome)} against ${stageTrainer(battle, i + 1)}`).join(', ')}`,

  defeatedLine: (battle, stage) => `[Won against ${Array.from({ length: stage - 1 }, (_, i) => stageTrainer(battle, i + 1)).join(', ')} | Now battling ${stageTrainer(battle, stage)}]`,

  oocLine: (battle, person = factPerson()) => `${person.subj} won the first battle against ${stageTrainer(battle, 1)} one-on-one. What follows is the second battle, against ${stageTrainer(battle, 2)}.`,
};

// -- Result line -----------------------------------------

export const RAID_FIELD = ({ kind, stars, gigantamax }) => (kind === 'tera' ? TERA_RAID_FIELD(stars) : `Max Raid: ${stars}★${gigantamax ? ' (Gigantamax)' : ''}`);

export const raidOpponent = (battle, namer) => (battle?.team ?? []).slice(0, 1).map(mon => `${namer.species(mon.species)}${mon.level ? ` Lv${mon.level}` : ''}`).join('');
export const RAID_PARTNERS_FIELD = battle => {
  const names = (battle?.partners?.length > 1 ? battle.partners : battle?.partner ? [battle.partner] : []).filter(p => p?.team?.length).map(p => p.name).filter(Boolean);
  return names.length ? [`Partners: ${names.join(', ')}`] : [];
};

export function resultLine({ outcome, battle, result, kind = battleKind(result), caught = null, evolutions = [], stages = null, prize = null, lang = 'ko', en = null, raid = null, money = null }) {
  const namer = createNamer({ lang, en });
  const parts = [`Opponent: ${raid ? raidOpponent(battle, namer) : opponentText(battle, namer)}`, ...(raid ? [RAID_FIELD(raid), ...RAID_PARTNERS_FIELD(battle)] : []),
    ...(raid ? [] : partnerField(battle, kind, result?.partner)), ...(stages ? [BACK_TO_BACK.resultField(battle, stages)] : []),
    `Outcome: ${outcomeText(outcome)}`];

  if (money) parts.push(money);
  else if (prize && outcome === 'win' && !battle?.wild) parts.push(`Prize Money: doubled by ${namer.items(prize)}`);
  if (caught?.species) parts.push(`Caught: ${namer.species(caught.species)} → ${caught.storage ? 'Storage' : 'Party'}`);
  if (battle?.ogerponBoss && caught?.species) parts.push('Got: ' + OGERPON_MASKS.map(id => namer.items(id)).join(', '));
  const evolved = (evolutions ?? []).filter(e => e?.evolved === true);
  if (evolved.length) parts.push(`Evolved: ${evolved.map(e => `${namer.species(e.from)} → ${namer.species(e.to)}`).join(', ')}`);
  return `[Battle Result | ${parts.join(' | ')}]`;
}

export const PRIZE_ITEMS = ['amuletcoin', 'luckincense'];

export function prizeItem(results) {
  for (const result of results ?? []) {
    const held = (result?.sides?.[0]?.team ?? []).find(mon => mon?.appeared === true && PRIZE_ITEMS.includes(mon.originalItem));
    if (held) return held.originalItem;
  }
  return null;
}

export const RESULT_LINE_RE = /\[Battle (?:Result \||result:)[^\]\n]*\]/;

const resultHead = (opponent, outcome) => `The battle against ${opponent} is over. Skip the battle itself and continue the story from right after it. Result: ${outcomeText(outcome)}.`;

export const sentFormat = (format, ended) => (format === 'result' && !ended ? 'summary' : format);

const turnsText = span => (span.fromTurn === span.toTurn ? `turn ${span.fromTurn}` : `turns ${span.fromTurn}–${span.toTurn}`);

export function storyOoc(format, { battle, own = null, result = null, ended = false, first = true, read, whole = null, previous = null, onScenes = null, stage = 1, lang = 'ko', en = null, firstPerson = false, over = null }) {
  const namer = createNamer({ lang, en });
  const opponent = battle?.wild ? `the wild ${wildMons(battle).map(mon => namer.species(mon.species)).join(' and ')}` : trainersText(battle, ' and ');
  format = sentFormat(format, ended);
  const sides = { firstPerson, theirs: stageTrainer(battle, stage), wild: !!battle?.wild, partner: battle?.partner ? partnerName(battle) : null,
    second: battle?.foePartner && stage === 1 ? secondName(battle) : null, ...(over && first && stage === 1 ? { over } : {}) };
  if (format === 'result') {
    const facts = endFacts(whole ?? read, namer, { evolutions: result?.evolutions ?? [], sides: withAllies(sides, whole ?? read, battle), ended: true });
    return `(OOC: ${[resultHead(opponent, outcomeOf(result)), ...(facts ? [facts] : [])].join('\n')})`;
  }
  const scenes = format === 'scenes' ? sceneLines(read, namer, sides, { battle, previous }) : [];
  if (format === 'scenes') {
    onScenes?.(scenes.filter(Boolean).length);
    if (!scenes.length) format = 'summary';
  }
  const summary = format === 'summary';
  const span = turnSpan(read, format);
  const outcome = ended ? ` Result: ${outcomeText(outcomeOf(result))}.` : '';
  const below = summary ? '' : ' below';
  const facts = (summary ? '. Fill in the details yourself, keeping to these facts' : ', keeping to the facts')
    + (ended ? '.' : ", and stop there. The battle isn't over yet.")
    + (scenes.length ? ' The lines are its main moments in the order of the face-offs, and one line may cover several turns.' : '');
  const resume = 'Continue from your last narration';
  let head;
  if (ended && first) head = `Narrate the battle against ${opponent}${below} as story${facts}${outcome}`;
  else if (ended) {
    head = scenes.length ? `${resume}: narrate the rest of the battle against ${opponent}${below}${facts}${outcome}` : span
      ? `${resume}: narrate ${turnsText(span)} of the battle against ${opponent}${below}${facts}${outcome}`
      : `${resume} and narrate how the battle against ${opponent} ends.${outcome}`;
  } else {
    const what = span && !scenes.length ? turnsText(span) : 'the battle so far';
    const narrate = first ? `Narrate ${what}${below} as story` : `${resume}: narrate ${what}${below}`;
    head = `The battle against ${opponent} is still going on. ${narrate}${facts}`;
  }

  const body = scenes.length ? [...scenes, ...(ended ? [endReveals(read, namer, sides).join(' ')].filter(Boolean) : [])].join('\n') : summary ? summaryLine(read, namer, { evolutions: ended ? result?.evolutions : [], sides, ended, battle })
    : [...keyLines(read, namer, sides, { battle, own }), ...(ended ? [endReveals(read, namer, sides).join(' ')].filter(Boolean) : [])].join('\n');
  if (!body) return `(OOC: ${head})`;
  const told = stage > 1 && first ? [BACK_TO_BACK.oocLine(battle, factPerson(firstPerson))] : [];
  return `(OOC: ${[head, ...told, body].join('\n')})`;
}

export { USER } from './first-person.mjs';

const STAT_EN = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const STAT_FULL = { hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed' };
const signed = n => `${n > 0 ? '+' : ''}${n}`;
const EV_RESET = 'its base stats were reset';

const yen = n => `¥${Number(n).toLocaleString('en-US')}`;
const signedYen = (n, plus = '+') => `${n < 0 ? '-' : plus}${yen(Math.abs(n))}`;
const itemList = (lines, name) => lines.map(l => `${name(l.item)} ×${l.count}`).join(', ');
export const SHOP_LOG = {

  shop: ({ buy = [], bonus = [], sell = [], spent = 0, got = 0 }, name, money = null, person = factPerson()) => {
    const parts = [buy.length && `bought ${itemList(buy, name)} for ${yen(spent)}`, bonus.length && `got ${itemList(bonus, name)} free`,
      sell.length && `sold ${itemList(sell, name)} for ${yen(got)}`].filter(Boolean);
    const said = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}` : parts[0] ?? 'bought nothing';
    const now = Number.isFinite(money) ? `, money now ${signedYen(money, '')}` : '';
    return `${person.subj} ${said} (net ${signedYen(got - spent)}${now})`;
  },
};

const REVIVED_LOG = (mon, person) => `${person.subj} received ${mon}, restored from a fossil at the lab, and took it into the party`;

const andList = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export const FISH_LOG = ({ items }, person = factPerson()) => `${person.subj} fished up ${andList(items.map(i => `${i.name}${i.count > 1 ? ` ×${i.count}` : ''}`))}`;

export function fishGroups(events) {
  let group = null;
  const out = [];
  for (const e of events ?? []) {
    if (!(e?.kind === 'item' && e.fished && e.delta > 0)) { out.push(e); continue; }
    if (!group) { group = { kind: 'fished', items: [] }; out.push(group); }
    const line = group.items.find(i => i.item === e.item);
    if (line) line.count += e.delta; else group.items.push({ item: e.item, count: e.delta });
  }
  return out;
}

const ZONE_LOG = Object.freeze({
  // the head: land, surf, a field pick-up alone
  land: (terrain, person) => `Off-screen, ${person.subj} looked around ${terrain ? `the ${terrain} ` : ''}nearby`,
  surf: (terrain, person) => `Off-screen, ${person.subj} surfed around ${terrain ? `the ${terrain} ` : ''}nearby`,
  pickedOnly: (items, terrain, person) => `Off-screen, ${person.subj} picked up ${items}${terrain ? ` in the ${terrain}` : ''} nearby`,
  met: n => `met ${n} wild Pokémon`,
  caught: mons => `caught ${mons}`,
  beat: n => `defeated ${n}`,
  ran: n => `ran from ${n}`,
  lost: n => `lost to ${n}`,
  picked: items => `picked up ${items}`,
  repel: (item, person) => `${person.subj} used ${item}: wild Pokémon stay away for a while`,
});

const terrainWord = terrain => (typeof terrain === 'string' && terrain ? terrain.replaceAll('_', ' ') : '');

const LOST = new Set(['lose', 'forfeit']);
const countedItems = (ids, namer) => {
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return andList([...counts].map(([id, n]) => `${namer.items(id)}${n > 1 ? ` ×${n}` : ''}`));
};

export function zoneLogLine({ terrain = '', tries, surf = false, results = [], told = [], picked = [] }, namer, person = factPerson()) {
  const L = ZONE_LOG, word = terrainWord(terrain);
  const out = new Set(told);
  const left = results.filter(r => !out.has(r));
  const mon = r => `${namer.species(r.species)} Lv${r.level}${r.teraType ? ZONE_TERA(r.teraType) : ''}`;
  const battles = left.filter(r => r.got === 'battle' && r.outcome && r.outcome !== 'cancelled');
  const count = test => battles.filter(test).length;
  const caught = battles.filter(r => r.outcome === 'capture');
  const beat = count(r => r.outcome === 'win'), ran = count(r => r.outcome === 'run'), lost = count(r => LOST.has(r.outcome));
  const detail = [caught.length && L.caught(andList(caught.map(mon))), beat && L.beat(beat), ran && L.ran(ran), lost && L.lost(lost)].filter(Boolean);
  const pick = picked.length ? countedItems(picked, namer) : '';
  if (!tries) return pick ? L.pickedOnly(pick, word, person) : null;
  if (tries - told.length <= 0 && !pick) return null;
  const said = [battles.length && `${L.met(battles.length)}${detail.length ? `, ${andList(detail)}` : ''}`, pick && L.picked(pick)].filter(Boolean);
  const head = surf ? L.surf(word, person) : L.land(word, person);
  return said.length ? `${head}: ${said.join('; ')}` : head;
}

export function zoneGroups(events) {
  const groups = new Map(), out = [];
  for (const e of events ?? []) {
    if (e?.kind === 'item' && e.zone && e.delta > 0) continue;
    if (e?.kind !== 'zone') { out.push(e); continue; }
    if (e.got === 'den' || e.got === 'denwish') continue;
    const key = e.key ?? e.at;
    let group = groups.get(key);
    if (!group) { group = { kind: 'zoned', place: e.place ?? '', terrain: e.terrain ?? '', tries: 0, results: [], tells: new Map(), picked: [] }; groups.set(key, group); out.push(group); }
    if (!group.terrain && e.terrain) group.terrain = e.terrain;
    if (e.got === 'tell') { group.tells.set(e.n, e.on !== false); continue; }
    if (e.got === 'pick') { if (!group.place && e.place) group.place = e.place; if (e.item) group.picked.push(e.item); continue; } // the field's item: not a try
    if (!group.place && e.place) group.place = e.place;
    group.tries++;
    if (e.surf) group.surf = true;
    if (e.got !== 'none') group.results.push(e);
  }
  for (const group of groups.values()) {
    group.told = group.results.filter(r => r.told ?? group.tells.get(r.n) ?? false);
    delete group.tells;
  }
  return out.filter(e => e?.kind !== 'zoned' || e.tries > 0 || e.picked.length > 0);
}

export const EVOLVE_LOCK_LOG = ({ mon, locked }, person = factPerson()) => (locked ? `${person.subj} chose to keep ${mon} from evolving` : `${person.subj} chose to let ${mon} evolve again`);

export function lockGroups(events) {
  const list = events ?? [];
  const key = e => e.who?.uid ?? JSON.stringify(e.who ?? null);
  const presses = new Map();
  for (const e of list) if (e?.kind === 'evolvelock') presses.set(key(e), [...presses.get(key(e)) ?? [], e]);
  return list.filter(e => {
    if (e?.kind !== 'evolvelock') return true;
    const mine = presses.get(key(e));
    if (e !== mine.at(-1)) return false;
    const first = mine[0];
    const was = typeof first.was === 'boolean' ? first.was : first.locked !== true;
    return (e.locked === true) !== was;
  });
}

export function logLine(event, namer = createNamer({ lang: 'en' }), money = null, fishLog = FISH_LOG, person = factPerson()) {

  const monEn = w => (w?.egg ? 'Egg' : w?.name ? w.name : w?.species ? namer.species(w.species) : w?.ref ?? 'Pokémon');

  const itemEn = id => customText(event, id) ?? namer.items(id);
  const effectEn = e => {
    if (e.kind === 'heal') {
      if (e.revivedAll) return 'revived all fainted';
      if (e.revived) return 'revived';
      if (e.cured) return 'status healed';
      if (e.hpFrom != null && e.hpTo != null && e.hpFrom !== e.hpTo) return `HP ${e.hpFrom}% → ${e.hpTo}%`;
      return '';
    }
    if (e.kind === 'level') return `Lv${e.from} → ${e.to}`;
    if (e.kind === 'evolve') return `evolved into ${namer.species(e.species)}`;
    if (e.kind === 'teach') return `learned ${namer.moves(e.move)}`;
    // Out-of-battle items
    if (e.kind === 'evs') return e.hidden || e.to === e.from ? '' : `its base ${STAT_FULL[e.stat] ?? e.stat} ${e.to > e.from ? 'rose' : 'fell'}`; // no effect: the item name only
    if (e.kind === 'exp') return `+${e.amount} EXP${e.to > e.from ? `, Lv${e.from} → ${e.to}` : ''}`;
    if (e.kind === 'ability') return `ability ${namer.abilities(e.from)} → ${namer.abilities(e.to)}`;
    if (e.kind === 'nature') return `stats now grow as ${e.nature} nature`;
    if (e.kind === 'hypertrain') return `hyper trained ${(e.stats ?? []).length === STATS.length ? 'all stats' : (e.stats ?? []).map(s => STAT_EN[s] ?? s).join('/')}`;
    if (e.kind === 'ppup') return `${namer.moves(e.move)} max PP ${e.from ?? '?'} → ${e.to ?? '?'}`;

    if (e.kind === 'tera') return e.type ? `its Tera Type became ${e.type}` : '';
    if (e.kind === 'form') return e.species ? `it changed into ${namer.species(e.species)}` : '';
    if (e.kind === 'fuse') return `it fused with ${monEn(e.other)} into ${namer.species(e.species)}`;
    if (e.kind === 'unfuse') return `${monEn(e.other)} separated from it and returned to the party`;

    return '';
  };
  switch (event?.kind) {
    case 'battleSpent': return 'Used in this battle (already taken from the bag): ' + event.items.map(({ item, label, count }) =>
      (label ?? battleItemName(namer, item)) + (count > 1 ? ` ×${count}` : '')).join(', ');
    case 'use': {
      const item = namer.items(event.item);
      if (REPELS[event.item]) return ZONE_LOG.repel(item, person);
      const who = event.who ? ` on ${monEn(event.who)}` : '';

      const effects = OUTSIDE_ITEMS[event.item]?.evReset && (event.effects ?? []).some(e => e.kind === 'evs' && e.to !== e.from)
        ? [EV_RESET, ...(event.effects ?? []).filter(e => e.kind !== 'evs').map(effectEn)] : (event.effects ?? []).map(effectEn);
      const effect = effects.filter(Boolean).join(', ');
      return `${person.subj} used ${item}${who}${effect ? `: ${effect}` : ''}`;
    }
    case 'swap': {
      const [a, b] = event.at ?? [];
      if (a?.party && b?.party) return `${person.subj} swapped party #${a.party} and #${b.party}`;
      const swapped = `${person.subj} swapped ${monEn(event.a)} ${a?.party ? '(party)' : '(box)'} with ${monEn(event.b)} ${b?.party ? '(party)' : '(box)'}`;
      const revived = [event.a, event.b].find(w => w?.uid && w.uid === event.revived);
      return revived ? `${swapped}. ${REVIVED_LOG(monEn(revived), person)}` : swapped;
    }
    case 'hold': return event.item ? `${person.subj} gave ${itemEn(event.item)} to ${monEn(event.who)}` : `${person.subj} took ${itemEn(event.prev)} from ${monEn(event.who)}`;
    case 'deposit': return `${person.subj} moved ${monEn(event.who)} to the box`;

    case 'withdraw': return event.revived ? REVIVED_LOG(monEn(event.who), person) : `${person.subj} moved ${monEn(event.who)} to the party`;
    case 'release': return `${person.subj} released ${monEn(event.who)}`;
    case 'evolvelock': return EVOLVE_LOCK_LOG({ mon: monEn(event.who), locked: event.locked === true }, person); // pkbLog tells only what changed (lockGroups)
    case 'points': return null;
    case 'nickname': return `${person.subj} nicknamed ${event.who?.species ? namer.species(event.who.species) : monEn(event.who)} "${event.name}"`;
    case 'teach': {
      const who = monEn(event.who), move = namer.moves(event.move);
      if (event.forget) return `${who} learned ${move} (forgot ${namer.moves(event.forget)})`;
      return event.learned ? `${who} learned ${move}` : `${who} can learn ${move}`; // learned: panel level-up wrap-up
    }

    case 'evolve': return [`${monEn(event.who)} evolved into ${namer.species(event.species)}`,
      ...(event.joined ?? []).map(j => `${namer.species(j.species)} came from the empty shell and joined ${person.obj}`)].join('. ');
    case 'level': return `${monEn(event.who)} Lv${event.from ?? '?'} → ${event.to ?? '?'}`;
    case 'heal': {
      if (event.all) return event.revivedAll ? 'All fainted Pokémon revived' : 'Party healed';
      const effect = effectEn(event);
      return `${monEn(event.who)} healed${effect ? `: ${effect}` : ''}`;
    }
    case 'evs': case 'exp': case 'ability': case 'nature': case 'hypertrain': case 'ppup': case 'tera': case 'form': { const effect = effectEn(event); return effect ? `${monEn(event.who)}: ${effect}` : null; }

    case 'feed': return event.item ? `${person.subj} used ${itemEn(event.item)} on ${monEn(event.who)}` : null;

    case 'egg': {
      const parents = (event.parents ?? []).map(ownLabel);
      return `An Egg was found${parents.length === 2 ? ` with ${parents.join(' and ')}` : ''} (${event.box ? 'sent to storage' : event.slot ? `party #${event.slot}` : 'party'})`;
    }
    case 'hatch': return `${event.slot ? `The Egg in party #${event.slot}` : 'An Egg'} hatched into ${namer.species(event.who?.species)}`;
    case 'item': return `${itemEn(event.item)} ${signed(event.delta)}`;
    // the message's catches gathered (fishGroups - FISH_LOG)
    case 'fished': return fishLog ? fishLog({ items: event.items.map(i => ({ name: namer.items(i.item), count: i.count })) }, person) : null;
    case 'shop': return SHOP_LOG.shop(event, id => namer.items(id), money, person);
    case 'zoned': return zoneLogLine(event, namer, person);
    case 'add': return `${person.subj} got ${namer.species(event.who?.species)} Lv${event.level}${event.box ? ', sent to storage' : ''}`;

    case 'rest': return `${initialPoss(person)} party took a short rest and regained half of their max HP and PP`;
    default: return null;
  }
}

export function pkbLog(events, { lang = 'ko', en = null, money = null, fishLog = FISH_LOG, firstPerson = false } = {}) {
  const person = factPerson(firstPerson);
  const namer = createNamer({ lang, en });
  let balance = Number.isFinite(money) ? money : null;

  const parts = lockGroups(zoneGroups(fishLog ? fishGroups(events) : events ?? [])).map(e => {
    if (e?.kind !== 'shop' || balance === null) return logLine(e, namer, null, fishLog, person);
    balance += (e.got ?? 0) - (e.spent ?? 0);
    return logLine(e, namer, balance >= 0 ? balance : null, fishLog, person);
  }).filter(Boolean);
  if (!parts.length) return '';
  return `<pkb-log>${parts.join('. ')}.</pkb-log>`;
}

export function zoneAfterLog({ tries = [], late = [] } = {}, { lang = 'ko', en = null, firstPerson = false } = {}) {
  const person = factPerson(firstPerson);
  const namer = createNamer({ lang, en });
  const ended = late.filter(r => r.outcome && r.outcome !== 'cancelled').map(r => ({ ...r, kind: 'zone', got: 'battle' }));
  const parts = zoneGroups([...tries, ...ended]).filter(e => e?.kind === 'zoned' && e.tries > 0).map(g => zoneLogLine(g, namer, person)).filter(Boolean);
  return parts.length ? `<pkb-log>${parts.join('. ')}.</pkb-log>` : '';
}
