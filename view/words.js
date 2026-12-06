import ko from './text-ko.json' with { type: 'json' };
import en from './text-en.json' with { type: 'json' };
import { checkLang } from '../director/lang.js';
import { interpolate } from '../director/text.js';

const OWN = {
  ko: {
  "own.cheer": "응원",
  "own.cheerAttack": "공격 응원",
  "own.cheerDefend": "방어 응원",
  "own.cheerHeal": "회복 응원",
  "own.noCheers": "남은 응원이 없습니다.",
  "own.cheerAttackHelp": "3턴 동안 아군 데미지 ×1.5\n남은 응원 {{n}}회",
  "own.cheerDefendHelp": "3턴 동안 아군 받는 데미지 ×2/3\n남은 응원 {{n}}회",
  "own.cheerHealHelp": "아군 HP 30% 회복 및 상태 회복\n남은 응원 {{n}}회",
  "own.cheerHelp": "아군 전체 남은 응원 {{n}}회",
  "own.teraRaidTitle": "테라 레이드  {{n}}★",
  "own.teraRaidTurns": "남은 턴 {{n}}   기절 {{f}}/4",
  "own.teraRaidCheers": "응원 {{n}}/3   실드",
  "own.teraOrbCharge": "테라오브 {{n}}/3",
  "own.teraOrbUsed": "테라오브 사용 완료",
  "own.teraCheckpoints": "남은 HP 제한 {{n}}/{{total}}",

    'own.onlyFightParty': '지금은 싸운다와 포켓몬만\n사용할 수 있습니다.',
    'own.onlyFight': '지금은 싸운다만\n사용할 수 있습니다.',
    'own.noMove': '기술 없음',
    'own.noPp': 'PP가 없습니다',
    'own.moveDisabled': '사용 불가',
    'own.back': '뒤로 (X)',
    'own.noItem': '없음',
    'own.bag': '가방',
    'own.win': '배틀에서 이겼다!',
    'own.lose': '배틀에서 졌다…',
    'own.tie': '무승부!',
    'own.openFailed': '화면을 열지 못했습니다.\n다시 시도해 주십시오.',
    'own.loadFailed': '그림을 불러오지 못했습니다.\n다시 시도해 주십시오.',
    'own.renameFailed': '닉네임을 바꾸지 못했습니다.\n다시 시도해 주십시오.',
    'own.evolveLockFailed': '진화 잠금을 바꾸지 못했습니다.\n다시 시도해 주십시오.',
    'own.partnerMon': '{{trainerName}}의 포켓몬',
    'own.partner': '동료', // party screen button (tag battle) -> the partner's Pokemon
    'own.dynamaxLevel': '다이맥스 레벨', // summary stats page line
  },
  en: {
  "own.cheer": "Cheer",
  "own.cheerAttack": "Attack!",
  "own.cheerDefend": "Defend!",
  "own.cheerHeal": "Heal!",
  "own.noCheers": "No cheers remaining.",
  "own.cheerAttackHelp": "Team damage ×1.5 for 3 turns.\n{{n}} cheers left.",
  "own.cheerDefendHelp": "Team damage taken ×2/3 for 3 turns.\n{{n}} cheers left.",
  "own.cheerHealHelp": "Heal team 30% and cure status.\n{{n}} cheers left.",
  "own.cheerHelp": "{{n}} cheers left for the team.",
  "own.teraRaidTitle": "TERA RAID  {{n}}★",
  "own.teraRaidTurns": "Turns {{n}}   Faints {{f}}/4",
  "own.teraRaidCheers": "Cheers {{n}}/3   Shield",
  "own.teraOrbCharge": "Tera Orb {{n}}/3",
  "own.teraOrbUsed": "Tera Orb used",
  "own.teraCheckpoints": "HP locks left {{n}}/{{total}}",

    'own.onlyFightParty': 'Only Fight and Pokémon\ncan be used now.',
    'own.onlyFight': 'Only Fight\ncan be used now.',
    'own.noMove': 'No move',
    'own.noPp': 'No PP left',
    'own.moveDisabled': 'Disabled',
    'own.back': 'Back (X)',
    'own.noItem': 'None',
    'own.bag': 'Bag',
    'own.win': 'You won the battle!',
    'own.lose': 'You lost the battle…',
    'own.tie': 'It’s a draw!',
    'own.openFailed': 'Couldn’t open the screen.\nPlease try again.',
    'own.loadFailed': 'Couldn’t load the pictures.\nPlease try again.',
    'own.renameFailed': 'Couldn’t change the nickname.\nPlease try again.',
    'own.evolveLockFailed': 'Couldn’t change the evolution lock.\nPlease try again.',
    'own.partnerMon': '{{trainerName}}’s Pokémon',
    'own.partner': 'Partner',
    'own.dynamaxLevel': 'Dynamax Level',
  },
};
export const VIEW_TEXT = Object.freeze({ ko: { ...ko, ...OWN.ko }, en: { ...en, ...OWN.en } });

/** The view's words in lang: (key, values) -> text */
export function viewWords(lang) {
  const table = VIEW_TEXT[checkLang(lang)];
  return (key, values = {}) => {
    if (key === '_source' || !Object.hasOwn(table, key)) throw new Error(`Unknown view text key: ${key}`);
    return interpolate(table[key], values, lang);
  };
}
