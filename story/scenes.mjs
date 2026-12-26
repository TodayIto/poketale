import { battleItemName } from './ai-names.mjs';
import { sceneNames } from './narrate.mjs';

const STAT = { atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed', accuracy: 'accuracy', evasion: 'evasiveness' };
const STATUS = { frz: 'frozen', slp: 'put to sleep', par: 'paralyzed', attract: 'infatuated', confusion: 'confused' };

const ON_HIT = { brn: 'burned', psn: 'poisoned', tox: 'badly poisoned' };
const TRAPS = ['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'];
const LATE_HEALS = ['Wish', 'Healing Wish', 'Lunar Dance'];

const SELF_KO = ['Explosion', 'Self-Destruct', 'Misty Explosion', 'Healing Wish', 'Lunar Dance', 'Memento', 'Final Gambit'];
const ALWAYS_KO = new Set(['Explosion', 'Self-Destruct', 'Misty Explosion']);
const selfKO = e => SELF_KO.includes(e.move) && (ALWAYS_KO.has(e.move)
  || !(e.failed || e.miss || e.effects.some(f => f.kind === 'tag' && ['failed', 'missed', 'no effect'].includes(f.tag))));
const WALLS = ['Reflect', 'Light Screen', 'Aurora Veil'];

const key = m => m && JSON.stringify([m.player, m.seat, m.species, m.nick, m.real?.species, ...(m.latePartner ? ['late'] : [])]);
const cap = s => s[0].toUpperCase() + s.slice(1);
const hp = x => `HP ${x.before}% → ${x.hp}%`;
const times = n => n > 1 ? ' several times' : '';
const article = s => /^[aeiou]/i.test(s) ? 'an' : 'a';
const list = stats => {
  const names = [...new Set(stats)].map(s => STAT[s]);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
};

const crashMoves = new Set(['High Jump Kick', 'Jump Kick', 'Axe Kick', 'Supercell Slam']);
const boostCosts = new Set(['Belly Drum', 'Fillet Away']);
const fixedCosts = new Set(['Curse', 'Mind Blown', 'Steel Beam', 'Chloroblast', ...boostCosts]);
function moveCost(events, i) {
  const e = events[i], id = key(e.mon);
  const selfCost = fixedCosts.has(e.move) || crashMoves.has(e.move);
  const direct = selfCost && e.effects.find(f => f.kind === 'hp' && key(f.mon) === id && f.delta < 0);
  if (direct) return direct;
  const moveId = e.move.toLowerCase().replace(/ /g, '');
  for (let j = i + 1; j < events.length && events[j].type !== 'move'; j++) {
    const f = events[j];
    if (f.type !== 'damage' || key(f.mon) !== id) continue;
    const source = f.from?.name.toLowerCase().replace(/ /g, '');
    if (source === 'recoil' || (selfCost && source === moveId)) return f;
  }
}

function changes(effects) {
  const targets = new Map();
  for (const f of effects) {
    if (f.kind !== 'hp' || f.from) continue;
    const k = key(f.mon);
    const x = targets.get(k) ?? { ...f, delta: 0 };
    x.delta += f.delta;
    x.hp = f.hp;
    targets.set(k, x);
  }
  return targets;
}

export function sceneLines(read, namer, sides = {}, { battle = null, previous = null } = {}) {
  const { name, boss, switchIn, person, owner, weather, cheer, reset, singleItem } = sceneNames(read, namer, sides, battle);
  const actor = m => name(m, true);
  const move = e => namer.moves(e.move);
  const action = e => `${actor(e.mon)} used ${move(e)}`;
  const cause = e => `${actor(e.mon)}'s ${move(e)}`;
  const rows = [], actors = new Set(), immune = new Set(), crossed = new Set();
  const stays = new Map(), sources = new Map(), lastMove = new Map(), wishers = new Map(), moveRows = new Map();
  const repeats = new Map(), uses = new Map();
  let seq = 0, chunk = 0, earlier = false;
  const add = (render, user, at = seq, group = chunk) => {
    const row = { render, at, group, count: 1, tail: [] };
    if (user) actors.add(key(user));
    if (!earlier) rows.push(row);
    return row;
  };
  const repeat = (id, render, user) => {
    const row = repeats.get(id);
    if (row) row.count++;
    else repeats.set(id, add(render, user));
  };
  function boosts(e, broken = false, cost = null) {

    for (const f of e.effects ?? []) {
      if (f.kind !== 'clear' && f.kind !== 'invert') continue;
      const all = f.kind === 'clear' && (f.which === 'all' || !f.mon);
      for (const stay of all ? stays.values() : [stays.get(key(f.mon))].filter(Boolean)) {
        if (f.kind === 'invert') { for (const stat in stay.stats) stay.stats[stat] = -stay.stats[stat]; continue; }
        for (const stat in stay.stats) {
          const v = stay.stats[stat];
          if (f.which === 'negative' ? v < 0 : f.which === 'positive' ? v > 0 : true) stay.stats[stat] = 0;
        }
        if (f.which !== 'negative' && f.which !== 'positive') stay.boosts.clear();
      }
    }
    const groups = new Map();
    for (const f of e.effects) {
      const drum = e.move === 'Belly Drum' && f.kind === 'setboost';
      if ((!drum && f.kind !== 'boost') || !f.mon || (broken && boss(f.mon))) continue;
      const id = key(f.mon);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(f);
    }
    for (const [id, parts] of groups) {
      const stay = stays.get(id);
      if (!stay) continue;
      const up = [], down = [];
      let amount = 0, reaches = false, fresh = false;
      for (const f of parts) for (const stat of f.stats) {

        const before = stay.stats[stat] ?? 0;
        const after = f.to ?? before + (f.up ? f.by : -f.by);
        (after > before ? up : down).push(stat);
        stay.stats[stat] = after;
        if (Math.abs(before) < 2) {
          fresh = true;
          if (Math.abs(after) >= 2) reaches = true;
        }
        amount += Math.abs(after - before);
      }
      // An ability also changes the running total, but is not a move.
      if (!e.move) continue;
      const idMove = `${key(e.mon)}|${e.move}`;
      const same = stay.boosts.get(idMove) ?? { count: 0 };
      stay.boosts.set(idMove, same);
      same.count++;
      if (same.row) { same.row.count++; continue; }
      if (!reaches && !(fresh && amount >= 2)) continue;
      const target = parts[0].mon, self = id === key(e.mon);
      same.row = add(n => {
        const start = action(e) + times(n) + (self ? '' : ` on ${name(target)}`);
        const whose = self ? 'its' : `${name(target)}'s`;
        const what = [up.length && `${whose} ${list(up)} rose`, down.length && `${up.length ? 'its' : whose} ${list(down)} fell`];
        return `${start} → ${what.filter(Boolean).join(' and ')}`;
      }, e.mon);
      same.row.count = same.count;
      if (!moveRows.has(e)) moveRows.set(e, same.row);
      if (self && cost) same.row.tail.push(() => `, and ${name(e.mon)} ${hp(cost)}`);
    }
  }

  function faintOn(row, mon, self = false) {
    if (!row.fainted) {
      const fainted = row.fainted = [];
      row.tail.push(() => {
        const names = [...fainted].sort((a, b) => a.self - b.self).map(f => name(f.mon));
        return `, and ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} fainted`;
      });
    }
    row.fainted.push({ mon, self });
  }

  function attack(e, x, big, at = seq) {
    const tags = e.effects.filter(f => f.kind === 'tag' && key(f.mon) === key(x.mon)).map(f => f.tag);
    const count = e.hitCount > 1 ? `, hitting ${e.hitCount} times` : '';
    const row = add(() => action(e) + count + ` → ${name(x.mon)} ${hp(x)}`
      + (big && tags.includes('critical hit') ? ', critical hit' : '')
      + (big && tags.includes('super effective') ? ', super effective' : ''), e.mon, at);
    if (!moveRows.has(e)) moveRows.set(e, row);
    return row;
  }

  function play(range) {
    let sendOut = null, fallen = null;
    for (const turn of range.turns) {
      const hits = new Map(), moves = [], costRows = new Map();
      for (const [i, e] of turn.events.entries()) {
        seq++;
        const m = e.mon, id = key(m), stay = stays.get(id);
        const next = turn.events[i + 1];
        if (e.type !== 'switch') sendOut = null;
        switch (e.type) {
        case 'switch': {
          stays.set(id, { stats: {}, boosts: new Map(), moved: false, hits: 0 });
          hits.delete(id);
          if (!sendOut) {
            const group = sendOut = [];
            chunk++;
            add(() => group.map(switchIn).filter(Boolean).join('. '));
          }
          sendOut.push(m);
          break;
        }
        case 'ability': case 'enditem': {
          if (e.effects) boosts(e);
          const reason = e.ability === 'Sturdy' ? e.ability : e.item === 'Focus Sash' && e.how === 'used' ? e.item : null;
          const h = hits.get(id);
          if (reason && h?.e) {
            h.row ??= attack(h.e, h.x, false, h.at);
            h.row.tail.push(() => `, and ${name(m)} held on (${reason})`);
          }
          break;
        }
        case 'move': {

          if (LATE_HEALS.includes(e.move)) wishers.set(`${m.player}:${m.seat}:${e.move}`, m);

          for (const r of e.reveal ?? []) add(() => `${actor(r.was)} was really ${name(r.mon)}, disguised by ${namer.abilities('Illusion')}`, m);
          moves.push(e);
          if (e.attract) sources.set(`${key(e.attract)}:attract`, { from: e, earlier });
          lastMove.set(id, e);
          if (stay) stay.moved = true;
          if (!uses.has(id)) uses.set(id, new Map());
          const choices = uses.get(id);
          if (!choices.has(e.move)) choices.set(e.move, { e, seq, chunk, damage: 0, count: 0 });
          const use = choices.get(e.move);
          use.count++;
          const tags = e.effects.filter(f => f.kind === 'tag');
          const targets = changes(e.effects);
          const loss = moveCost(turn.events, i);
          if (loss && loss.kind === 'hp') targets.delete(id);
          const cost = loss?.delta <= -50 ? loss : null;
          const recoil = cost && !fixedCosts.has(e.move) && cost.from?.name === 'recoil';
          let costRow;
          const hit = [...targets.values()].some(x => x.delta < 0);
          const failed = e.failed || tags.some(f => f.tag === 'failed');
          const missed = e.miss || tags.some(f => f.tag === 'missed');

          const guard = !hit && cost && crashMoves.has(e.move) ? tags.find(f => f.tag === 'blocked' && f.by?.kind === 'moves') : null;
          if (!hit && missed && cost) {
            costRow = add(() => `${cause(e)} missed`, m);
          } else if (guard && e.target) {
            costRow = add(() => `${cause(e)} was blocked by ${name(e.target)}'s ${namer.moves(guard.by.name)}`, m);
          } else if (!hit && (failed || missed)) {
            repeat(`miss:${id}`, n => n > 1 ? `${actor(m)}'s moves missed or failed several times` : `${cause(e)} ${failed ? 'failed' : 'missed'}`, m);
          }
          for (const f of tags) if (['no effect', 'absorbed'].includes(f.tag)) {
            const target = f.mon ?? f.byMon ?? e.target, pair = `${id}>${key(target)}`;
            const crash = cost && !costRow && !hit && crashMoves.has(e.move);
            if (!target || (immune.has(pair) && !crash)) continue;
            immune.add(pair);
            const why = f.by ?? f.from;
            const row = add(() => `${cause(e)} had no effect on ${name(target)}` + (why?.kind ? ` (${namer[why.kind](why.name)})` : ''), m);

            if (crash) costRow = row;
          }
          let broken = false;
          for (const [k, x] of targets) {
            if (x.delta >= 50) add(() => `${action(e)} → ${name(x.mon)} ${hp(x)}`, m);
            if (x.delta >= 0) continue;
            use.damage -= x.delta;
            const victim = stays.get(k);
            if (victim) victim.hits++;
            let big = -x.delta >= 50;
            if (boss(x.mon)) {
              const cuts = [75, 50, 25].filter(limit => !crossed.has(limit) && x.before > limit && x.hp <= limit);
              cuts.forEach(limit => crossed.add(limit));
              big = -x.delta > 20 || cuts.length > 0;
              broken = next?.type === 'raid' && next.what === 'break';
            }
            const h = { e, x, at: seq, row: big ? attack(e, x, true) : null };
            if (cost && !costRow && (big || recoil)) {
              h.recoilOnly = !big;
              h.row ??= attack(e, x, big);
              costRow = h.row;
            }
            hits.set(k, h);
            const reason = e.survived?.find(s => key(s.mon) === k)?.reason;
            if (reason) {
              h.row ??= attack(e, x, false);
              h.row.tail.push(() => `, and ${name(x.mon)} held on (${reason})`);
            }
          }
          if (TRAPS.includes(e.sideStart) || WALLS.includes(e.sideStart)) add(() => action(e), m);
          if (cost && !boostCosts.has(e.move)) {
            if (costRow) {
              const why = recoil ? ' was hurt by the recoil →' : crashMoves.has(e.move) ? ' crashed →' : '';
              costRow.tail.push(() => `, and ${name(m)}${why} ${hp(cost)}`);
            } else if (fixedCosts.has(e.move) && e.target) {
              costRow = add(() => `${action(e)} on ${name(e.target)} → ${name(m)} ${hp(cost)}`, m);
            }
            if (costRow) {
              if (cost.kind === 'hp') hits.set(id, { row: costRow });
              else costRows.set(cost, costRow);
            }
          }
          boosts(e, broken, boostCosts.has(e.move) ? cost : null);
          break;
        }
        case 'status': case 'confusion': {
          const why = e.status ?? e.type, sourceKey = `${id}:${why}`;
          if (ON_HIT[why] && !e.ended) {
            if (e.by) break;
            const from = moves.findLast(a => key(a.target) === id || a.effects.some(f => key(f.mon) === id)), h = hits.get(id);
            if (h?.e === from && h?.row && !h.recoilOnly) h.row.tail.push(() => `, and ${name(m)} was ${ON_HIT[why]}`);
            break;
          }
          if (!STATUS[why]) break;
          if (e.ended) { sources.delete(sourceKey); break; }
          if (e.by) break;
          const from = moves.findLast(a => key(a.target) === id || a.effects.some(f => key(f.mon) === id));
          const h = hits.get(id);
          const shown = h?.e === from && h?.row;
          if (shown) shown.tail.push(() => `, and ${name(m)} was ${STATUS[why]}`);
          sources.set(sourceKey, { from, shown, earlier });
          break;
        }
        case 'cure': sources.delete(`${id}:${e.status}`); break;
        case 'cant': {
          const why = e.reason;
          if (why === 'flinch') {
            const h = hits.get(id);
            if (h?.e) {
              h.row ??= attack(h.e, h.x, false);
              h.row.tail.push(() => `, and ${name(m)} flinched and couldn't move`);
            }
          } else if (why === 'recharge') {
            const prior = lastMove.get(id);
            if (prior) repeat(`rest:${id}`, () => `${name(m)} had to recharge after ${move(prior)} and couldn't move`);
          } else if (STATUS[why] && why !== 'confusion') {
            const source = sources.get(`${id}:${why}`);
            repeat(`cant:${id}:${why}`, n => {
              const end = `couldn't move${n > 1 ? ' for several turns' : ''}`;
              if (source?.earlier && source.from) {
                return `Still ${STATUS[why]} from ${cause(source.from)} earlier, ${name(m)} ${end}`;
              }
              const who = name(m);
              const by = source?.from && !source.shown ? ` by ${cause(source.from)}` : '';
              return `${who} was ${STATUS[why]}${by} and ${end}`;
            });
          }
          break;
        }
        case 'damage': {
          const from = e.from?.name;
          const faint = e.hp === 0 && turn.events.slice(i + 1).some(f => f.type === 'faint' && key(f.mon) === id);
          let row = costRows.get(e);
          if (['psn', 'tox'].includes(from) && -e.delta >= 50) {
            row = add(() => `${name(m)} was hurt by poison → ${hp(e)}`);
          } else if (from?.toLowerCase() === 'confusion') {
            const source = sources.get(`${id}:confusion`);
            const by = source?.from && !source.shown && !source.told;
            if (source) source.told = true;
            row = add(() => `${name(m)} was confused${by ? ` by ${cause(source.from)}` : ''} and hurt itself instead of moving → ${name(m)} ${hp(e)}`);
          } else if (TRAPS.includes(from)) {
            if (faint) row = add(() => `${name(m)} was knocked out by ${namer.moves(from)} as it came in`);
            else if (-e.delta >= 50) add(() => `${name(m)} was hurt by ${namer.moves(from)} as it came in → ${hp(e)}`);
          }
          if (faint) hits.set(id, { from: ['psn', 'tox'].includes(from) ? 'poison' : from, row, trap: TRAPS.includes(from) });
          break;
        }
        case 'faint': {
          const h = hits.get(id), last = lastMove.get(id);

          const survived = h?.e && moves.indexOf(last) > moves.indexOf(h.e);
          if ((!h || survived) && last && selfKO(last) && moves.includes(last)) {
            const row = moveRows.get(last);
            if (row) {
              fallen = row;
              faintOn(row, m, true);
            } else fallen = add(() => `${action(last)} and fainted`, m);
            break;
          }
          if (h?.row) {
            fallen = h.row;
            if (!h.trap) faintOn(fallen, m);
          } else if (h?.e) {
            const right = stay && !stay.moved && stay.hits <= 1;
            fallen = add(() => `${right ? 'Right after coming out, ' : ''}${name(m)} was knocked out by ${cause(h.e)}`, h.e.mon);
          } else if (h?.from) fallen = add(() => `${name(m)} fainted from ${h.from}`);
          else fallen = add(() => `${name(m)} fainted`);
          break;
        }
        case 'weather':
          if (weather(e.weather)) add(() => weather(e.weather) + (e.of && e.from ? ` (${name(e.of)}'s ${namer.abilities(e.from.name)})` : ''));
          break;
        case 'field':
          if (!e.ended) add(() => `${namer.moves(e.field)} covered the field`);
          break;
        case 'dynamax':
          if (!e.ended) add(() => `${actor(m)} ${e.gmax ? 'Gigantamaxed' : 'Dynamaxed'}`);
          break;
        case 'tera': add(() => `${actor(m)} Terastallized into the ${e.tera} type`); break;

        case 'mega': add(() => (e.into ? `${actor(m)} Mega Evolved into ${namer.species(e.into)}` : `${actor(m)} Mega Evolved`)); break;
        case 'primal': add(() => `${actor(m)} underwent Primal Reversion`); break;
        case 'burst': add(() => `${actor(m)} underwent Ultra Burst and became ${namer.species(e.into ?? 'Necrozma-Ultra')}`); break;
        case 'raid': {
          switch (e.what) {
          case 'storm':
            if (read.encounter === 'max') fallen?.tail.push(() => ' (the storm grew stronger)');
            break;
          case 'barrier': add(() => `${name(m)} put up a barrier`); break;
          case 'shield': add(() => `${name(m)} raised a Tera shield`); break;
          case 'break': case 'shieldbreak': {
            const h = hits.get(id);
            if (!h?.e) break;
            h.row ??= attack(h.e, h.x, false, h.at);
            const drop = h.e.effects.some(f => f.kind === 'boost' && !f.up && key(f.mon) === id && f.stats.includes('def') && f.stats.includes('spd'));
            h.row.tail.push(() => e.what === 'shieldbreak' ? ', and its Tera shield broke'
              : ', and its barrier broke' + (drop ? ', and its Defense and Sp. Def fell' : ''));
            break;
          }
          case 'reset': add(() => reset(name(m))); break;
          case 'aura': add(() => `${name(m)} wiped away everyone's stat changes`); break;
          case 'steal': add(() => `${name(m)} stole Tera Orb charge`); break;
          case 'cleanse': add(() => `${name(m)} cleared its bad effects`); break;
          case 'cheer': add(() => cheer(m, e.detail)); break;
          }
          break;
        }
        case 'ball':
          if (e.result === 'caught') add(() => {
            const who = name(m), ball = battleItemName(namer, e.ball);
            return `${person.subj} caught ${who} with ${article(ball)} ${ball}`;
          });
          else if (e.result !== 'blocked') repeat(`ball:${id}:${e.ball}`, n => {
            const ball = battleItemName(namer, e.ball);
            const thrown = n > 1 ? ball.replace(/(?=\(|$)/, 's') + times(n) : `${article(ball)} ${ball}`;
            return `${person.subj} threw ${thrown}, but ${name(m)} broke free`;
          });
          break;
        case 'item': {
          if (e.failed) break;
          if (e.effects) boosts(e);
          const used = () => {
            const item = e.label ?? namer.items(e.item);
            return `${owner(m)} used ${article(item)} ${item}`;
          };
          if (next?.type === 'heal' && key(next.mon) === id && next.delta >= 50) {
            add(() => `${used()} on ${name(m)} → ${hp(next)}`);
          } else {
            // A single small use retains 026 B-2's existing bag sentence.
            repeat(`item:${owner(m)}:${e.item}`, n => n > 1 ? used() + times(n) : singleItem(e));
          }
          break;
        }
        case 'levelup': add(() => `${name(m)} grew to Lv${e.level}`); break;

        case 'heal': {
          const by = e.from?.kind === 'moves' && LATE_HEALS.includes(e.from.name) ? e.from.name : null;
          if (!by || e.delta < 50) break;

          const here = wishers.get(`${m.player}:${m.seat}:${by}`);
          const sameName = x => (x.nick || x.species) === e.wisher;
          const others = e.wisher && by === 'Wish' && !(here && sameName(here))
            ? [...wishers.entries()].filter(([k, x]) => k.startsWith(`${m.player}:`) && k.endsWith(`:${by}`) && sameName(x)) : [];
          const w = others.length === 1 ? others[0][1] : here;
          if (!w) break;
          if (by === 'Wish') {
            add(() => `${actor(w)}'s ${namer.moves(by)} came true${key(w) === id ? '' : ` for ${name(m)}`} → ${name(m)} ${hp(e)}`, m);
            uses.get(key(w))?.delete(by);
          } else add(() => `${actor(w)}'s ${namer.moves(by)} restored ${name(m)} → ${name(m)} ${hp(e)}`, m);
          break;
        }
        }
      }
    }
    for (const [id, choices] of uses) {
      if (actors.has(id)) continue;
      const best = [...choices.values()].sort((a, b) => b.damage - a.damage || b.count - a.count)[0];
      if (!best) continue;
      add(() => action(best.e) + times(best.count), best.e.mon, best.seq, best.chunk);
    }
    uses.clear();
  }
  if (previous) {
    earlier = true;
    play(previous);
    earlier = false;
    // A repeated loss of action in a later send needs its own "earlier" line.
    for (const id of repeats.keys()) if (!id.startsWith('miss:')) repeats.delete(id);
  }
  play(read);
  const lines = [];
  let group;
  for (const row of rows.sort((a, b) => a.at - b.at)) {
    if (lines.length && group !== row.group) lines.push('');
    group = row.group;
    lines.push(cap(row.render(row.count)) + row.tail.map(f => f()).join('') + '.');
  }
  return lines;
}
