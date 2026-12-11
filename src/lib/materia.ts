// One materia per section of the site, in FF7's own colour code (our own drawing, no game assets):
// yellow = command, green = magic, red = summon, blue = support.
export const MATERIA = {
  casino: { h: 88 },          // yellow: the gold of the reels
  illustration: { h: 152 },   // green: magic, and the site's mako accent
  'valiant-souls': { h: 28 }, // red: summon, his own creatures
  about: { h: 252 },          // blue: support, the person behind it
} as const;
export type MateriaKey = keyof typeof MATERIA;
