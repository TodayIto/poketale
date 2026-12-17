import { GUIDE_FIRST, GUIDE_TRAINERS, GUIDE_LENGTHS, GUIDE_EVENTS } from './first-person.mjs';
import { GUIDE_TRAINER, GUIDE_AT, GUIDE_HEAD, GUIDE_CORE, GUIDE_SUMMARY, GUIDE_ENDED, GUIDE_ONGOING, GUIDE_AMOUNT, GUIDE_SHOWS } from './guide-prompts.mjs';

const FORMS = ['summary', 'scenes', 'key', 'log'];

export function guideLines(info, mode = true) {
  if (!mode) return null;
  if (!FORMS.includes(info?.form)) return null;
  const count = info.turns ? info.turns[1] - info.turns[0] + 1 : 0;
  const guarded = mode === 'guarded';
  const lines = guarded ? [GUIDE_FIRST] : [];
  if (info.form === 'summary') lines.push(...GUIDE_SUMMARY);
  else {
    const scenes = info.form === 'scenes';
    for (const [i, line] of GUIDE_CORE.entries()) {
      if (scenes && i === 5) continue; // C6
      if (scenes && i === 1) {
        lines.push(info.lines >= 21 ? GUIDE_AMOUNT[2].text : 'Make each line its own vivid moment.');
        if (info.lines <= 8) lines.push('Build the scene around these lines, using only the moves they name.');
      } else lines.push(guarded && line === GUIDE_TRAINER ? GUIDE_TRAINERS : line);
    }
    if (!scenes && count > 0) {
      const tier = GUIDE_AMOUNT.find(t => count <= t.upTo);
      lines.push(guarded ? GUIDE_LENGTHS[tier.upTo] ?? tier.text : tier.text);
    }
  }
  return [...lines, ...shownLines(info.shows, guarded), ...(info.result ? GUIDE_ENDED : GUIDE_ONGOING)];
}

/** The happenings a guide line is for (GUIDE_SHOWS), in its order */
export const SHOWS = Object.freeze(Object.keys(GUIDE_SHOWS));

const shownLines = (shows, guarded) => {
  const said = new Set(String(shows ?? '').split(/\s+/));
  return SHOWS.filter(key => said.has(key)).map(key => guarded ? GUIDE_EVENTS[key] ?? GUIDE_SHOWS[key] : GUIDE_SHOWS[key]);
};

export function guideShows(read, { raid = false } = {}) {
  const found = new Set();
  for (const e of (read?.turns ?? []).flatMap(t => t.events)) {
    if (e.type === 'tool' && !e.failed && SHOWS.includes(e.tag)) found.add(e.tag);
    else if (e.type === 'move' && e.z) found.add('zmove');
    else if (['mega', 'burst', 'dynamax', 'tera'].includes(e.type)) found.add(e.type);
  }
  if (raid) found.add(raid === 'tera' ? 'teraRaid' : 'raid'); // a Tera raid (public PR #85): its own line
  return SHOWS.filter(key => found.has(key)).join(' ');
}

export function withGuide(ooc, info, mode = true) {
  const lines = guideLines(info, mode);
  if (!lines) return ooc;
  const guide = [GUIDE_HEAD, ...lines.map(line => `- ${line}`)].join('\n');
  if (GUIDE_AT === 'before') return `(OOC: ${guide})\n${ooc}`;
  if (GUIDE_AT === 'after') return `${ooc}\n(OOC: ${guide})`;
  return ooc.endsWith(')') ? `${ooc.slice(0, -1)}\n${guide})` : `${ooc}\n${guide}`;
}
