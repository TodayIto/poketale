import { ownText } from './text.js';
import { positionOf } from './read.js';
import { pokemonName } from './bag.js';
import { DEFAULT_LANG } from './lang.js';

/** Lines this module's steps handle (director/steps.js dispatch table) */
export const RAID_KINDS = ['-story-raid'];

const STORM = { 2: 'own.raidStorm3', 1: 'own.raidStorm1' };

const faintStorm = (raid, n) => (n >= raid.stormFaint ? 'own.raidStorm1' : 'own.raidStorm');

export function createRaidSteps({ battle, view, names, ledger, lang = DEFAULT_LANG, affix }) {
  const raid = battle.storyRaid;
  if (!raid) return null;
  const say = (key, values = {}, options = {}) => view.message(ownText(key, values, lang), options);
  const named = ident => {
    const name = affix(ledger.get(ident).name, positionOf(ident));
    return { pokemonName: name, pokemonNameWithAffix: name };
  };
  let bars = 0, turn = 0, faints = 0;

  const tera = raid.kind === 'tera';
  let shield = raid.shield ?? 0, shieldMax = raid.shieldMax ?? 0, cheersLeft = raid.cheersLeft ?? 0, teraCharge = raid.teraCharge ?? 0, teraUsed = !!raid.teraUsed;
  const status = () => ({ ...(tera ? { kind: 'tera', shield, shieldMax, cheersLeft, teraCharge, teraUsed, orbCharges: raid.orbCharges, faintLimit: raid.faintLimit } : { bars }),
    turnsLeft: Math.max(0, raid.turnLimit - Math.max(turn, 1) + 1), turnLimit: raid.turnLimit, stars: raid.stars, faints });
  const show = () => view.raidStatus?.(status());
  async function teraLine(a) {
    switch (a[0]) {
    case 'tera': case 'checkpoint': await show(); return true;
    case 'charge': teraCharge = Number(a[1]) || 0; if (a[2] === 'used') teraUsed = true; await show(); return true;
    case 'shield': shield = Number(a[2]) || 0; shieldMax = Number(a[3]) || 0; await show(); await say('own.teraShield', named(a[1])); return true;
    case 'shieldhp': shield = Number(a[2]) || 0; shieldMax = Number(a[3]) || shieldMax; await show(); return true;
    case 'shieldbreak': shield = 0; await show(); await say('own.teraShieldBreak', named(a[1])); return true;
    case 'reset': await say('own.teraBossReset', named(a[1])); return true;
    case 'cleanse': await say('own.teraBossCleanse', named(a[1])); return true;
    case 'steal': await say('own.teraBossSteal', named(a[1])); return true;
    case 'cheer': cheersLeft = Number(a[3]) || 0; await show(); await say(`own.teraCheer${a[2]}`, named(a[1])); return true;
    case 'block': await say('own.teraBlock', named(a[1])); return true;
    case 'extra': await say('own.teraExtraMove', named(a[1])); return true;
    case 'storm': // turns left (a line at 2 and 1), or one of ours fainted (the status only)
      if (a[1] === 'turns') { turn = raid.turnLimit - Number(a[2]) + 1; await show(); await say('own.teraTurns', { n: Number(a[2]) }, { wait: true }); }
      else { faints = Number(a[2]) || faints; await show(); }
      return true;
    default: return false;
    }
  }

  return {
    /** '|turn|N': the turns left */
    turn: event => { turn = Number(event.args[0]) || turn; return show(); },
    async present({ args: a }) {
      if (tera && a[0] !== 'end' && await teraLine(a)) return;
      switch (a[0]) {
      case 'barrier': bars = Number(a[2]) || 0; await show(); await say('own.raidBarrier', named(a[1]), { wait: true }); break;
      case 'bars': bars = Number(a[2]) || 0; await show(); break;
      case 'heavy': await say('own.raidHeavyHit'); break;
      case 'break': bars = 0; await show(); await say('own.raidBarrierBreak', named(a[1])); break;
      case 'block': await say('own.raidBarrierBlock', named(a[1])); break;
      case 'aura': await say('own.raidAura', named(a[1])); break;
      case 'extra': await say('own.raidExtraMove', named(a[1])); break;
      case 'storm':
        if (a[1] === 'turns') { turn = raid.turnLimit - Number(a[2]) + 1; await show(); } // end of a turn: the turns after it
        else { faints = Number(a[2]) || faints; await show(); } // one of ours fainted: a faint ball
        await say(a[1] === 'turns' ? STORM[a[2]] ?? 'own.raidStorm1' : faintStorm(raid, Number(a[2]) || faints), {}, { wait: true }); break;
      case 'end':
        if (a[1] === 'faints') { faints = Math.min(raid.faintLimit ?? 4, battle.sides[0].totalFainted ?? faints + 1); await show(); }
        break;
      }
    },

    endText(outcome) {
      if (outcome === 'win') return ownText('own.raidWin', { pokemonName: pokemonName(names, battle.sides[1].pokemon[0]) }, lang);
      if (outcome === 'lose') return tera ? ownText('own.teraRaidLost', {}, lang) : ownText('own.raidBlownOut', { trainerName: battle.sides[0].name }, lang);
      return null;
    },
    restoreState: () => status(),
  };
}
