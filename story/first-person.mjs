export const GUIDE_FIRST = "For {{user}}'s words and actions, go by {{user}}'s own message.";
export const GUIDE_TRAINERS = 'Include every trainer besides {{user}} in the battle, and let their feelings show at the key moments.';
export const GUIDE_LENGTHS = {
  3: "Show every move in order, as it happens: other Trainers' commands, the move in action, the impact, and how the target and everyone watching react.",
  10: 'In each face-off, pick the one or two moves that decided it and show them in full, from the move to the reactions. Keep the exchanges in between to a line or two. Give at least a sentence to each Pokémon that faints or comes out.',
};
export const GUIDE_EVENTS = {
  cheer: "A keepsake raised a Pokémon's stats in this battle: in a few lines, show the keepsake in the scene, carried by the Pokémon itself, then the bond between them resonating and the Pokémon growing stronger with fresh resolve.",
  zmove: "When a Z-Move is used, show Z-Power glowing as it surges into the Pokémon, and the move unleashed on a far grander scale than usual. For another Trainer's Z-Move, show the Trainer and the Pokémon striking the Z-Move pose together first.",
  raid: "This was a Max Raid: show it as a dramatic clash, with the den's beam of light, the towering Dynamax boss and the Pokémon taking it on together.",
  teraRaid: 'This was a Tera Raid: show it as a dramatic clash, with the gleaming Terastallized boss and its crystal crown, and the Pokémon taking it on together.',
};

export const USER = '{{user}}';
const named = Object.freeze({ subj: USER, obj: USER, poss: `${USER}'s` });
const first = Object.freeze({ subj: 'I', obj: 'me', poss: 'my' });
export const factPerson = firstPerson => firstPerson === true ? first : named;
export const initialPoss = ({ poss }) => poss[0].toUpperCase() + poss.slice(1);
