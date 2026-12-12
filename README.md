# Mario Posch · Portfolio

Static portfolio site in English (`/`) and German (`/de/`), built with Astro, React and GSAP and hosted on GitHub Pages.

## Run locally
```bash
npm ci
npm run dev                 # http://localhost:4321
npm run dev -- --host       # also reachable from a phone on the same Wi-Fi
npm run build               # production build in dist/
```

## Where things are
| | |
|---|---|
| `src/pages/[...locale]/` | the pages (each one EN + DE): home, casino, illustration, valiant-souls, about, impressum |
| `src/content/works/*.yaml` | one file per piece of work: titles, captions, stages, which page shows it |
| `src/assets/art/` | web copies of the artwork (made by `npm run art`) |
| `public/video`, `public/audio` | animations, music |
| `src/i18n/ui.ts` | short interface texts (menu, labels, footer) |
| `src/site.ts` | name, email, city |

Every text exists in English and German. The German is Mario's own; change both together.

## Add a piece of work
1. Put the originals in `Art/` (not in git). Export all stages of one piece (sketch, lines, colour) from the same file at the same canvas size, so the reveal lines up.
2. Add the files to the manifest in `scripts/import-art.mjs` and run `npm run art`. It writes web copies (max 3000 px, webp) to `src/assets/art/<slug>/`. Per file: `crop`, `flatten`, `trim`, `keyBg` (solid background → transparent), `pixel`.
3. Create `src/content/works/<slug>.yaml` (copy one next to it; the schema is in `src/content.config.ts`):
   - `sets: [home, casino, illustration, valiant-souls]`: the pages that show it
   - `context: titan | valiant-souls | personal | fanart` (+ `fandom:` for fan art)
   - `display:`
     - `feature`: the scroll reveal from sketch to colour (2–3 per page)
     - `stepper`: tap or swipe through the stages
     - `row`: all stages side by side for small pieces such as sprites
     - `compare`: drag a handle between the first and last stage
     - `lineup`: characters side by side, like a party menu
     - `game`: a slot game on the casino page (`cover`, `screens`, symbols by `tier`; a symbol with `video:` has a win animation)
     - `wall`: the closing gallery of a page (sketches go to the sketchbook automatically)
     - `auto` (default): 2+ stages → stepper, 1 → card
   - per stage: `label`, `caption` (en + de); `video:` plays an animation as the last stage
   - `draft: true` hides a piece
4. Check it with `npm run dev`.

## Videos and music
Add them to `Art/`, list videos in `scripts/import-media.mjs`, then `npm run media` (needs ffmpeg). It writes `public/video/<name>.{mp4,webm,jpg}`, `public/audio/*.mp3` and the track list with waveforms in `src/data/music.json`.

## PDFs
One file per language, the complete portfolio: front page with contents, then Illustration, Valiant Souls, Casino (`Mario-Posch-Portfolio[-DE].pdf`), from the print layout of the pages (A4 landscape, `src/styles/print.css`). Images are scaled to 200 dpi at their printed size; the process pictures (sketch, lines, colour, final) get more so they stay sharp when zoomed (`--pdf-dpi` in `src/components/ProcessReveal.css`). A file is about 11 MB. Anything with the class `screen-only` is left out of the PDF.

The deploy builds them (`npm run build && npm run pdf:dist` → `dist/pdf`); they are not in git. To look at them locally: with `npm run dev` running, `npm run pdf` writes them to `public/pdf/` (ignored). First time: `npx playwright install chromium`, or set `CHROME_PATH` to an installed Chrome.

## Deploy
Every push to `main` builds and publishes the site (`.github/workflows/deploy.yml`). In the repo: Settings → Pages → Source: GitHub Actions. For a repo not named `<user>.github.io`, add the Actions variable `BASE_PATH=/<repo>`.
