// Display-only settlement tags. The bot's own display rules render its buttons and its Lua handles clicks.
import { battlesIn } from './blocks.mjs';
import { rulesAt } from './setting-changes.mjs';
import { readBattleAt } from './chat.mjs';
import { SETTLEMENT_BOT, hasSettlement } from './compat.mjs';
import { opponentGender } from './trainer-look.mjs';

const V = SETTLEMENT_BOT.vars;

// mine / opponent: 'M' | 'F' | null (unknown)
const alternativeAllowed = (vars, mine, opponent) => {
  if (String(vars[V.winInstruction]) !== '1') return false;
  const mode = Number(vars[V.mode]);
  if (mode === 2) return true;
  if (!mine) return false;

  if ((mode === 8 && mine === 'F') || (mode === 9 && mine === 'M')) return true;
  if (!opponent) return false;
  switch (mode) {
    case 3: return mine === 'M' && opponent === 'M';
    case 4: return mine === 'F' && opponent === 'F';
    case 5: return mine !== opponent;
    case 6: return mine === 'M' && opponent === 'F';
    case 7: return mine === 'F' && opponent === 'M';
    case 8: return mine !== 'M' || opponent !== 'M';
    case 9: return mine !== 'F' || opponent !== 'F';
    default: return false;
  }
};

async function playerGender(vars, myGender) {
  const value = String(vars[V.gender] ?? '').trim();
  if (value) return { 1: 'M', 2: 'F' }[Number(value)] ?? null;
  return (await myGender?.()) ?? null;
}

export async function victoryChoices({ chat, index, survey, place = 'result', myGender = null }) {
  if (!hasSettlement(chat)) return '';
  const info = survey?.battles.get(survey.lastBattleKey);
  if (info?.phase !== 'done' || info.result?.outcome !== 'win') return '';
  const messages = chat?.message ?? [];
  const result = info.result.index;
  if (index < messages.length - 2 || index < result) return '';
  let target = result;
  if (place === 'next') {
    for (let i = result + 1; i < messages.length; i++) {
      if (messages[i]?.role === 'char') { target = i; break; }
    }
  }
  if (index !== target) return '';

  const since = from => messages.slice(from).map(m => String(m?.data ?? '')).join('\n');
  if (/\[(?:Settlement Outcome\s*\||Select (?:Money|Sexual Forfeit)(?:\s*\||\]))/.test(since(result))) return '';
  if (/\[Settlement Choice\s*\|/.test(since(index))) return '';
  const block = battlesIn(messages[info.index], info.index, rulesAt(chat)(info.index)).find(b => b.key === info.key);
  const battle = block && readBattleAt(chat, info.index, block.body).spec;
  if (!battle || battle.wild) return '';
  const vars = chat.scriptstate ?? {};
  const choices = ['Money'];
  if (alternativeAllowed(vars, await playerGender(vars, myGender), opponentGender(battle, chat))) choices.push('Sexual Forfeit');
  return '\n\n' + choices.map(type => `[Settlement Choice | Type: ${type}]`).join('\n') + '\n\n';
}
