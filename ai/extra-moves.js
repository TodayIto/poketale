import { hpRatio, typeEffectiveness } from './matchup.js';

const groups = {
  hazard: 'spikes stealthrock stickyweb toxicspikes ceaselessedge stoneaxe',
  screen: 'reflect lightscreen auroraveil safeguard mist',
  weather: 'raindance sunnyday sandstorm snowscape',
  speed: 'tailwind trickroom speedswap',
  priority: 'accelerock aquajet bulletpunch extremespeed feint grassyglide iceshard jetpunch machpunch quickattack shadowsneak suckerpunch thunderclap vacuumwave',
  counter: 'comeuppance counter metalburst mirrorcoat',
  charge: 'dig dive fly phantomforce shadowforce meteorbeam electroshot solarbeam solarblade focuspunch beakblast avalanche',
  damage: 'nightshade seismictoss endeavor guillotine horndrill sheercold',
  item: 'switcheroo trick recycle teatime bugbite pluck fling poltergeist',
  stats: 'acupressure guardsplit guardswap haze heartswap powersplit powerswap psychup topsyturvy clearsmog',
  support: 'afteryou allyswitch quash quickguard wideguard grasspledge waterpledge round orderup',
  field: 'courtchange gravity magicroom wonderroom brickbreak psychicfangs ragingbull icespinner steelroller',
  ability: 'doodle entrainment gastroacid roleplay simplebeam skillswap worryseed',
  type: 'conversion conversion2 forestscurse magicpowder reflecttype soak',
  copy: 'copycat metronome mimic sketch transform',
  sustain: 'curse destinybond healbell painsplit wish',
  restrict: 'fairylock imprison uproar',
  attack: 'belch doomdesire echoedvoice fellstinger freezedry furycutter futuresight highjumpkick hyperspacehole lastresort rollout spitup',
  idle: 'celebrate happyhour splash',
};
export const EXTRA_MOVES = Object.fromEntries(Object.entries(groups).flatMap(([kind, ids]) =>
  ids.split(' ').map(id => [id, kind])));

const alive = p => p && !p.fainted && p.hp > 0;
const moves = p => p.moveSlots.filter(s => s.pp && !s.disabled).map(s => p.battle.dex.moves.get(s.id));
const attacks = p => moves(p).filter(m => m.category !== 'Status');
const stages = (p, keys = Object.keys(p.boosts)) => keys.reduce((n, k) => n + p.boosts[k], 0);
const bounded = n => Math.max(-12, Math.min(12, n));
const hazards = ['stealthrock', 'spikes', 'stickyweb', 'toxicspikes'];
const screens = ['reflect', 'lightscreen', 'auroraveil'];
const weatherTypes = { sunnyday: 'Fire', raindance: 'Water', sandstorm: 'Rock', snowscape: 'Ice' };
const badItem = p => ['flameorb', 'toxicorb', 'laggingtail', 'ironball', 'stickybarb'].includes(p.item);
const dangerous = p => ['hugepower', 'purepower', 'speedboost', 'wonderguard', 'multiscale', 'goodasgold'].includes(p.ability);
const boosted = p => ['simple', 'contrary', 'defiant', 'competitive'].includes(p.ability);

export function extraScore({ user, move, battle, roll }, target) {
  const id = move.id, group = EXTRA_MOVES[id];
  if (!group) return 0;
  const side = user.side, field = battle.field, ours = side.sideConditions;
  const foe = user.isAlly(target) ? user.foes().find(alive) : target;
  if (!foe) return 0;
  const theirs = foe.side.sideConditions;
  const slow = user.getStat('spe') < foe.getStat('spe');
  const room = !!field.pseudoWeather.trickroom;
  const late = room ? user.getStat('spe') > foe.getStat('spe') : slow;
  const ally = side.active.find(p => p !== user && alive(p));
  const weather = field.effectiveWeather();
  const hp = hpRatio(user);
  switch (group) {
  case 'hazard': {
    const trap = id === 'ceaselessedge' ? 'spikes' : id === 'stoneaxe' ? 'stealthrock' : id;
    const bench = foe.side.pokemon.filter(p => alive(p) && !p.isActive).length;
    if (theirs[trap] || !bench) return move.category === 'Status' ? -6 : 0;
    return Math.min(10, 2 + 2 * bench);
  }
  case 'screen': {
    if (ours[id]) return -6;
    const category = { reflect: 'Physical', lightscreen: 'Special', safeguard: 'Status', mist: 'Status' }[id];
    const pool = user.foes().flatMap(moves);
    const relevant = pool.filter(m => id === 'mist' ? Object.values(m.boosts ?? {}).some(n => n < 0)
      : id === 'safeguard' ? m.status || m.secondary?.status : category ? m.category === category : m.category !== 'Status');
    return Math.round(8 * relevant.length / (pool.length || 1));
  }
  case 'weather': {
    if (weather === id) return -6;
    const type = weatherTypes[id];
    const benefits = p => p.hasType(type) || attacks(p).some(m => m.type === type) ||
      p.hasAbility({ raindance: 'swiftswim', sunnyday: 'chlorophyll', snowscape: 'slushrush', sandstorm: 'sandrush' }[id]);
    return (side.pokemon.some(p => alive(p) && benefits(p)) ? 6 : 0) - (benefits(foe) ? 4 : 0);
  }
  case 'speed':
    if (id === 'tailwind') return ours[id] ? -6 : !room && slow && user.getStat('spe') * 2 > foe.getStat('spe') ? 8 : 0;
    return user.getStat('spe') === foe.getStat('spe') ? 0 : late ? 6 : -6;
  case 'priority':
    if (id === 'grassyglide' && (field.terrain !== 'grassyterrain' || !user.isGrounded())) return 0;
    if (['suckerpunch', 'thunderclap'].includes(id) && !attacks(foe).length) return -20;
    return late ? (roll?.ko ? 6 : 2) : 0;
  case 'counter': {
    const pool = attacks(foe);
    const category = { counter: 'Physical', mirrorcoat: 'Special' }[id];
    if (!pool.length || (!category && !late)) return -20;
    const hits = pool.filter(m => (!category || m.category === category) && typeEffectiveness(battle, m.type, user));
    return hits.length && hp > 0.25 ? Math.round(16 * hits.length / pool.length) : -5;
  }
  case 'charge':
    if (id === 'avalanche') return attacks(foe).length ? 4 : -4;
    if (id === 'beakblast') return attacks(foe).some(m => m.flags.contact) && !foe.status ? 5 : 0;
    if (id === 'focuspunch') return user.volatiles.substitute || !attacks(foe).length ? 0 : -12;
    if (user.item === 'powerherb' || (id.startsWith('solar') && weather === 'sunnyday') ||
        (id === 'electroshot' && weather === 'raindance')) return 0;
    return ['dig', 'dive', 'fly', 'phantomforce', 'shadowforce'].includes(id) ? (foe.status === 'tox' ? 3 : -3) : -6;
  case 'damage':
    if (move.ohko) return user.level < foe.level ? -20 : 5;
    return roll?.damage ? Math.min(20, Math.round(20 * roll.damage / foe.hp)) : -5;
  case 'item':
    if (id === 'recycle') return !user.item && user.lastItem ? 5 : -5;
    if (id === 'teatime') return user.getItem().isBerry && !foe.getItem().isBerry ? 4 : -2;
    if (id === 'bugbite' || id === 'pluck') return foe.getItem().isBerry ? 5 : 0;
    if (id === 'fling') return badItem(user) ? 5 : user.item ? -2 : -20;
    if (id === 'poltergeist') return foe.item ? 0 : -20;
    if (user.item === foe.item) return -5;
    return (badItem(user) || user.item.startsWith('choice') ? 6 : user.item ? -3 : 0) + (badItem(foe) ? -6 : foe.item ? 5 : 0);
  case 'stats': {
    if (id === 'acupressure') return stages(target) < 12 ? 6 : 2;
    if (id === 'haze') return bounded(4 * (stages(foe) - stages(user)));
    if (id === 'topsyturvy' || id === 'clearsmog') return bounded(stages(foe) * 4);
    const keys = id.startsWith('power') ? ['atk', 'spa'] : id.startsWith('guard') ? ['def', 'spd'] : undefined;
    if (id.endsWith('split')) return bounded(Math.round(keys.reduce((n, k) => n + foe.storedStats[k] - user.storedStats[k], 0) / 20));
    return bounded(4 * (stages(foe, keys) - stages(user, keys)));
  }
  case 'support':
    if (id === 'quickguard' || id === 'wideguard') return user.foes().flatMap(attacks).some(m =>
      id === 'quickguard' ? m.priority > 0 : ['allAdjacent', 'allAdjacentFoes'].includes(m.target)) ? 5 : -5;
    if (id === 'orderup') return user.volatiles.commanded ? 2 : 0;
    if (id === 'round' || id.endsWith('pledge')) return ally && moves(ally).some(m =>
      id === 'round' ? m.id === id : m.id !== id && m.id.endsWith('pledge')) ? 5 : 0;
    return ally && (id === 'allyswitch' ? hp > hpRatio(ally) : ally.getStat('spe') < foe.getStat('spe')) ? 5 : -5;
  case 'field': {
    if (id === 'courtchange') {
      const gain = (list, a, b) => list.reduce((n, k) => n + Number(!!a[k]) - Number(!!b[k]), 0);
      return bounded(6 * (gain(hazards, ours, theirs) + gain(screens, theirs, ours)));
    }
    if (id === 'gravity') return field.pseudoWeather[id] ? -6 : attacks(user).some(m => m.accuracy < 90 && m.accuracy !== true) ? 6 : 0;
    if (id === 'magicroom') return (field.pseudoWeather[id] ? -1 : 1) * 5 * (Number(!!foe.item) - Number(!!user.item));
    if (id === 'wonderroom') {
      const physical = attacks(foe).some(m => m.category === 'Physical');
      return (physical === (user.storedStats.spd > user.storedStats.def) ? 5 : -5) * (field.pseudoWeather[id] ? -1 : 1);
    }
    if (id === 'icespinner' || id === 'steelroller') return field.terrain ? (foe.isGrounded() && !user.isGrounded() ? 5 : -1) : 0;
    return screens.some(k => theirs[k]) ? 6 : 0;
  }
  case 'ability':
    if (id === 'worryseed' && foe.status === 'slp') return -5;
    if (id === 'simplebeam' && moves(foe).some(m => m.boosts && m.target === 'self')) return -5;
    if (id === 'entrainment' && user.hasAbility(['truant', 'slowstart'])) return 10;
    return dangerous(foe) || boosted(foe) ? 6 : user.ability === foe.ability ? -5 : 1;
  case 'type': {
    const type = { soak: 'Water', magicpowder: 'Psychic', forestscurse: 'Grass' }[id];
    if (type) return foe.hasType(type) ? -5 : attacks(user).some(m => battle.dex.getEffectiveness(m.type, type) > 0) ? 6 : 1;
    if (id === 'conversion2') return foe.lastMove && typeEffectiveness(battle, foe.lastMove.type, user) >= 1 ? 5 : 0;
    const next = id === 'conversion' ? moves(user)[0]?.type : foe.getTypes()[0];
    return !next || user.hasType(next) ? -5 : attacks(user).some(m => m.type === next) ? 5 : 1;
  }
  case 'copy':
    if (id === 'transform') return bounded(4 + 3 * (stages(foe) - stages(user)));
    if (id === 'metronome') return attacks(user).length ? 1 : 4;
    return (id === 'copycat' ? battle.lastMove : foe.lastMove)?.basePower >= 80 ? 6 : 0;
  case 'sustain':
    if (id === 'destinybond') return user.volatiles.destinybond ? -20 : hp <= 0.35 && !late && attacks(foe).length ? 14 : -5;
    if (id === 'curse') return user.hasType('Ghost') ? hp > 0.5 && !foe.volatiles.curse ? 6 : -6 : (late || room ? 6 : 2);
    if (id === 'healbell') return side.pokemon.some(p => alive(p) && p.status) ? 10 : -5;
    if (id === 'painsplit') return bounded(Math.round(10 * (foe.hp - user.hp) / user.maxhp));
    return Math.round(20 * (1 - hp) - 5);
  case 'restrict':
    if (id === 'imprison') return Math.min(10, moves(user).filter(m => moves(foe).includes(m)).length * 4);
    if (id === 'fairylock') return foe.side.pokemon.some(p => alive(p) && !p.isActive) && hp < 0.3 ? 5 : -3;
    return foe.status === 'slp' ? -5 : user.status === 'slp' ? 5 : -2;
  case 'attack':
    switch (id) {
    case 'doomdesire': case 'futuresight': return foe.side.pokemonLeft > 1 ? -3 : -8;
    case 'fellstinger': return roll?.ko && foe.side.pokemonLeft > 1 ? 10 : 0;
    case 'freezedry': return foe.status ? 0 : 1;
    case 'highjumpkick': return hp <= 0.5 ? -5 : -2;
    case 'hyperspacehole': return moves(foe).some(m => m.flags.protect === undefined && m.stallingMove) ? 4 : 0;
    case 'spitup': return user.volatiles.stockpile ? -2 : -20;
    case 'belch': return user.ateBerry ? 0 : -20;
    case 'lastresort': return user.moveSlots.every(m => m.id === id || m.used) ? 0 : -20;
    default: return hp > 0.5 && !late ? 3 : -2; // successive hits (Echoed Voice, Fury Cutter, Rollout)
    }
  case 'idle': return -5;
  }
}
