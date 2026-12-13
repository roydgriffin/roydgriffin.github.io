import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const i18n = z.object({ en: z.string(), de: z.string() });

export const STAGE_KINDS = ['idea', 'sketch', 'lineart', 'flats', 'shaded', 'final', 'animation'] as const;
export const SETS = ['home', 'casino', 'illustration', 'valiant-souls'] as const;

const works = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/works' }),
  schema: ({ image }) =>
    z.object({
      title: i18n,
      year: z.number().optional(),
      /** where the piece comes from: shown as a tag on the card */
      context: z.enum(['titan', 'valiant-souls', 'personal', 'commission', 'fanart']),
      /** fan art: the game it's based on, shown next to the tag */
      fandom: z.string().optional(),
      /** which pages show it: home = "selected work" on the hub */
      sets: z.array(z.enum(SETS)).min(1),
      /** lower = earlier on the page */
      order: z.number().default(100),
      /** 1 stage = plain artwork card; 2+ = sketch → finished reveal */
      stages: z
        .array(z.object({
          kind: z.enum(STAGE_KINDS),
          image: image(),
          /** optional own label, e.g. a character name (lineup) */
          label: i18n.optional(),
          caption: i18n.optional(),
          /** animation stage: basename in public/video. `image` is then the still/poster */
          video: z.string().optional(),
          /** override the work's transition for the step INTO this stage (e.g. fade for a misaligned scan) */
          transition: z.enum(['fade', 'wipe']).optional(),
          /** game: paytable rank, sets the symbol size (high = characters, low = fruits) */
          tier: z.enum(['high', 'mid', 'low']).optional(),
          /** party: centre of the face in the ORIGINAL image's pixels [x, y]; portraits are placed by it */
          focus: z.tuple([z.number(), z.number()]).optional(),
          /** party: the bust's visible area in the original [x, y, w, h] (alpha bounds): centres it horizontally */
          box: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
        }))
        .min(1),
      /** wipe needs aligned stages (same canvas); fade is forgiving */
      transition: z.enum(['fade', 'wipe']).default('fade'),
      /** AE loop: basename in public/video, e.g. "golem-idle" */
      video: z
        .object({
          name: z.string(),
          alpha: z.boolean().default(false),
          /** auto = plays when on screen; hover = still until hovered / tapped */
          play: z.enum(['auto', 'hover']).default('auto'),
        })
        .optional(),
      /** one line about the game itself (casino games), above the caption */
      tagline: i18n.optional(),
      /** 1–2 lines: what HE did. ≤ 30 words. */
      caption: i18n.optional(),
      /** the caption as printed (PDF), when the screen one asks for an interaction ("drag to compare…") */
      captionPrint: i18n.optional(),
      tools: z.array(z.string()).default([]),
      /** lineup: images are cards with their own background, not cut-outs */
      framed: z.boolean().default(false),
      /** game: banner / logo in the left column */
      cover: image().optional(),
      /** the piece's own hue (0–360, picked from its art): tints its section band on set pages */
      hue: z.number().min(0).max(360).optional(),
      /** game: assembled screens (or key art when there is no screen), 1–2 with a switch */
      screens: z.array(z.object({ image: image(), label: i18n })).default([]),
      /** grid size on overview pages */
      size: z.enum(['normal', 'wide', 'full']).default('normal'),
      /** how the piece is presented:
       *  auto    = 2+ stages → stepper, 1 stage → card
       *  feature = scroll-scrub wipe (max 2–3 per page)
       *  stepper = click / tap / swipe through stages, no extra page height
       *  row       = all stages side by side (small pieces such as sprites), lit one after another while scrolling
       *  card      = final image only
       *  compare   = drag a handle between first and last stage
       *  lineup    = every stage is a character, side by side like a party menu
       *  wall      = closing wall of the set page (finished → 'More …', sketch → Sketchbook)
       *  game      = slot game: banner + text | screen(s), symbols below as one paytable row by tier */
      display: z.enum(['auto', 'feature', 'stepper', 'row', 'card', 'compare', 'lineup', 'game', 'wall']).default('auto'),
      draft: z.boolean().default(false),
    }),
});

export const collections = { works };
