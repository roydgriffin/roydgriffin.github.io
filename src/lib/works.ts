import { getCollection, type CollectionEntry } from 'astro:content';
import { getImage } from 'astro:assets';
import type { Lang } from '../i18n/ui';
import { t } from '../i18n/ui';
import { asset } from './paths';

export type Work = CollectionEntry<'works'>;
export type Set = Work['data']['sets'][number];

export async function worksFor(set: Set) {
  const all = await getCollection('works', (w) => !w.data.draft && w.data.sets.includes(set));
  return all.sort((a, b) => a.data.order - b.data.order);
}

export type Display = 'feature' | 'stepper' | 'row' | 'card' | 'compare' | 'lineup' | 'game';
/** resolve "auto" into a concrete presentation */
export const displayOf = (w: Work): Display => {
  const d = w.data.display;
  if (w.data.stages.length < 2 && d !== 'game') return 'card';
  return d === 'auto' ? 'stepper' : d === 'wall' ? 'card' : d;
};
export const isProcess = (w: Work) => displayOf(w) !== 'card';
export const isSketchOnly = (w: Work) =>
  w.data.stages.length === 1 && w.data.stages[0].kind === 'sketch';
/** goes to the closing walls of a set page instead of its own block */
export const isWall = (w: Work) => w.data.display === 'wall' || isSketchOnly(w);

export type StageProp = {
  kind: string; label: string; src: string; srcSet: string;
  full: string; width: number; height: number;
  transition?: 'fade' | 'wipe';
  video?: { mp4: string; webm: string; poster: string };
};

/** Optimised, serialisable stage data for the React ProcessReveal island. */
export async function stageProps(w: Work, lang: Lang): Promise<StageProp[]> {
  return Promise.all(
    w.data.stages.map(async (s) => {
      const widths = [640, 960, 1400, 1920].filter((x) => x <= s.image.width);
      const img = await getImage({ src: s.image, widths: widths.length ? widths : [s.image.width], format: 'webp', quality: 82 });
      const full = await getImage({ src: s.image, format: 'webp', quality: 90 });
      return {
        kind: s.kind,
        label: s.label?.[lang] ?? t(lang, `stage.${s.kind}` as const),
        src: img.src,
        srcSet: img.srcSet.attribute,
        full: full.src,
        width: s.image.width,
        height: s.image.height,
        transition: s.transition,
        video: s.video
          ? { mp4: asset(`video/${s.video}.mp4`), webm: asset(`video/${s.video}.webm`), poster: asset(`video/${s.video}.jpg`) }
          : undefined,
      };
    }),
  );
}

/** "Titan Gaming", "Valiant Souls" or "Fan art · Final Fantasy VII" */
export const ctxLabel = (w: Work, lang: Lang) =>
  [t(lang, `ctx.${w.data.context}` as const), w.data.fandom].filter(Boolean).join(' · ');

/** Tool names are product names, except a few plain words that need translating. */
const TOOL_DE: Record<string, string> = { Pencil: 'Bleistift' };
export const toolName = (tool: string, lang: Lang) => (lang === 'de' ? TOOL_DE[tool] ?? tool : tool);
