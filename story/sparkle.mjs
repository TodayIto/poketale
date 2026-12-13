import { SHINY_ODDS } from '../engine/mon.mjs';

export const SPARKLE_MESSAGES = 3;
export const SPARKLE_ROLLS = 3;

export const sparkleRolls = (state, reading, { inMessage = false } = {}) => reading?.sparkle013 === true && Number.isInteger(state?.sparkle?.left)
  && (inMessage ? state.sparkle.left >= 0 : state.sparkle.left > 0) ? SPARKLE_ROLLS : 0;
export const shinyAt = (roll, draws) => draws > 0 && roll < 1 - (1 - 1 / SHINY_ODDS) ** draws;
export const shinyField = (shiny, decided) => shiny ? 'shiny' : decided ? 'shiny: no' : '';
