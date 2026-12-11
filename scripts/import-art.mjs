// Turns the originals in Art/ into web-ready, aligned files in src/assets/art/<slug>/.
// Run: npm run art   (re-run whenever Art/ changes; output is committed, Art/ is not)
//
// Each entry: out file → { src, crop?, flatten?, pixel? }
//   crop    = { left, top, width, height } in source px (used to line stages up)
//   flatten = background colour for transparent images that must be opaque
//   pixel   = upscale factor with nearest-neighbour (pixel-art sprites)
//   keyBg   = make the solid background colour transparent (flood fill from the edges, exact colour ± 3)
//   trim    = cut the empty transparent margin (symbols: so every game's symbols fill their cells the same way)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const MAX = 3000; // long edge
const OUT = 'src/assets/art';
const A = (p) => path.join('Art', p);
// casino: everything but the banner / screens / key-art panel is a cut-out symbol → trimmed
const game = (slug, dir, files) =>
  Object.fromEntries(Object.entries(files).map(([out, f]) => [`${slug}/${out}`, { src: A(`work/${dir}/${f}`), trim: !/^(banner|screen|panel)/.test(out) }]));

/** flood-fill the edge-connected background (colour of the top-left pixel) to transparent */
async function keyBackground(input) {
  const { data, info } = await sharp(input, { limitInputPixels: false }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const [r0, g0, b0] = [data[0], data[1], data[2]];
  const same = (i) => Math.abs(data[i] - r0) <= 3 && Math.abs(data[i + 1] - g0) <= 3 && Math.abs(data[i + 2] - b0) <= 3;
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p] || !same(p * 4)) continue;
    seen[p] = 1; data[p * 4 + 3] = 0;
    const x = p % w;
    if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w); if (p < w * (h - 1)) stack.push(p + w);
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

/** bounding box of the pixels with alpha > 24 (sharp's own trim also keeps faint fringe pixels) */
async function opaqueBox(file) { // file: path or buffer
  const { data, info } = await sharp(file, { limitInputPixels: false }).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++)
    if (data[y * info.width + x] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

// FFVII: stages were exported from different canvases; the crops below line them up with the final
// (lines/finished = reference, colour sits 40px lower, the sketch scan 210px lower). All cropped to the shared area.
const ff = { left: 0, width: 4800, height: 6836 };

const manifest = {
  // ── Illustration ─────────────────────────────────────────
  'ffvii-party/1-sketch': { src: A('fanart/FFVII sketch.png'), flatten: '#ffffff' },
  'ffvii-party/2-lines': { src: A('fanart/FFVII outlines.png'), crop: { ...ff, top: 210 }, flatten: '#ffffff' },
  'ffvii-party/3-colour': { src: A('fanart/FFVII color.png'), crop: { ...ff, top: 170 } },
  'ffvii-party/4-final': { src: A('fanart/FFVII finished.png'), crop: { ...ff, top: 210 }, flatten: '#ffffff' },

  'pokesaurs/1-concept': { src: A('fanart/pokesaurs concept.png'), flatten: '#ffffff' },
  'pokesaurs/2-sketch': { src: A('fanart/pokesaurs sketch.png'), flatten: '#ffffff' },
  'pokesaurs/3-lines': { src: A('fanart/pokesaurs outlines.png'), flatten: '#ffffff' },
  'pokesaurs/4-final': { src: A('fanart/pokesaurs finished.png'), flatten: '#ffffff' },

  'smash-poster/1-sketch': { src: A('fanart/smash bros sketch.png'), flatten: '#ffffff' },
  'smash-poster/2-colour': { src: A('fanart/smash bros progress.png'), flatten: '#ffffff' },
  // home door: the dense top-right corner of the poster (Bowser, Rosalina, Kirby, Sonic, Mario …)
  'home/smash-cut': { src: A('smash_cut.jpg') },
  // About: portrait photo
  'about/ryo': { src: A('ryo.jpg') },
  'smash-detail/1-sketch': { src: A('fanart/smash group detail sketch.png'), flatten: '#ffffff' },
  'smash-detail/2-final': { src: A('fanart/smash group detail finished.png'), flatten: '#ffffff' },

  // more illustrations + sketchbook (closing walls of the Illustration page)
  ...Object.fromEntries(Object.entries({
    'costa-del-sol': 'Rebirth launch alt.jpg', 'your-name': 'your name.png', 'curry': 'curry2.png', 'tsuyu': 'EmVCe3N.jpg',
    'soi': 'Soi.png', 'fallen-caleb': 'Fallen Caleb.jpg', 'ice-landscape': 'ice landscape.png', 'print-5': 'Mario Posch - Print5.jpg',
    'vienna-story': 'Vienna Story0008.png', 'cast-side': 'f5 cast side.png', 'isaac': 'Isaac.png',
    'one-piece-1': 'one piece1.png', 'one-piece-2': 'one piece2.png',
  }).map(([out, f]) => [`ill-more/${out}`, { src: A(`fanart/${f}`), flatten: '#ffffff' }])),

  // ── Valiant Souls ────────────────────────────────────────
  // party: the 7 in filename order (name is in the filename). NOT trimmed: the originals share one scale,
  // the page places them by face position (stage `focus:` in vs-party.yaml, in original pixels)
  ...Object.fromEntries([['1', 'Vine'], ['2', 'Ryanda'], ['3', 'Raidow'], ['4', 'Lynne'], ['5', 'Cara'], ['6', 'Yo'], ['7', 'rezo']]
    .map(([n, name]) => [`vs-party/${n}-${name.toLowerCase()}`, { src: A(`game/Chara ${n} ${name}.png`) }])),
  'vs-shots/battle': { src: A('game/Screenshot 2026-12-10 012623.jpg') },
  'vs-shots/forest': { src: A('game/Screenshot 2026-12-10 012514.jpg') },
  'vs-shots/ice-cave': { src: A('game/Screenshot 2025-06-11 20_55_55.png') },
  // battle graphics: shown as they are, grey backgrounds included (Mario, 2026-12-11)
  'vs-battle/monsters': { src: A('game/sprites monsters3.jpg') },
  'vs-battle/lynne-special-attack': { src: A('game/sprites lynne special attack.png') },
  'vs-battle/yo-poses': { src: A('game/sprites yo poses.png') },
  'vs-battle/cara-poses': { src: A('game/sprites cara poses2.png') },
  'vs-battle/giant-grub': { src: A('game/giant grub color.png') },
  'vs-battle/snowbunny': { src: A('game/Snowbunny color.png'), flatten: '#7f7f7f' },
  'vs-misc/elements': { src: A('game/misc elements.png') },
  'vs-misc/inventor': { src: A('game/misc inventor headshot.jpg') },
  'vs-misc/spell-storyboard': { src: A('game/misc spell storyboard.png'), flatten: '#ffffff' },
  'vs-misc/plant-tiles': { src: A('game/sprite plant tiles.png') },
  'vs-misc/vine-walkcycle': { src: A('game/sprite vine walkcycle.png'), pixel: 3 },
  'vs-sketch/fireplace-group': { src: A('game/key art fireplace group2.jpg') },
  'snowbunny/1-sketch': { src: A('game/Snowbunny sketch.png'), flatten: '#7d7d7d' },
  'snowbunny/2-lines': { src: A('game/Snowbunny outlines.png'), flatten: '#7d7d7d' },
  'snowbunny/3-colour': { src: A('game/Snowbunny color.png'), flatten: '#7d7d7d' },
  'vs-bg/baarmers-grotto': { src: A('game/baarmers grotto.png') },
  'vs-bg/limenas-ruins-night': { src: A('game/bbg_limenasruins_night.png') },
  'vs-bg/ufrir-forest': { src: A('game/bbg_ufrir_forest.png'), flatten: '#0b0d14' },
  'vs-sprites/selrand-npcs': { src: A('game/misc Selrand NPCs.png'), pixel: 3 },
  'vs-sketch/lynne-emotions': { src: A('game/misc Lynne emotions 1.png') },
  'vs-sketch/rune-knights-key-art': { src: A('game/misc rune knights key art.png') },

  // ── Casino & slots (Titan Gaming): the 4 games in Art/work, folder order ──
  ...game('the-final-frontier', 'Game 1 The Final Frontier', {
    banner: 'FIFR_online_panel.png', screen: 'FIFR_Basegame.png',
    'sym-flower': 'FIFR_SYM_lv1.png', 'sym-crystal': 'FIFR_SYM_lv2.png',
    'sym-r1': 'FIFR_SYM_r1.png', 'sym-r2': 'FIFR_SYM_r2.png', 'sym-r3': 'FIFR_SYM_r3.png', 'sym-r4': 'FIFR_SYM_r4.png',
  }),
  // win animations: chara1–3.avi → public/video/fifr-*.{mp4,webm,jpg} (ffmpeg, see README); the poster becomes the still
  ...Object.fromEntries(['bird', 'fox', 'lion'].map((a) => [`the-final-frontier/anim-${a}`, { src: `public/video/fifr-${a}.jpg` }])),
  ...game('daring-darlings', 'Game 2 Daring Darlings', {
    logo: 'Logo 1.png', panel: 'DADA_Panel3.png',
    'lady-1': 'DADA_Lady_1.png', 'lady-2': 'DADA_Lady_2.png', 'lady-3': 'DADA_Lady_3.png', scatter: 'DADA_SYM_Scatter.png',
    'jewel-heart': 'real jewelry1.png', 'jewel-clover': 'real jewelry2.png', 'jewel-ruby': 'real jewelry3.png',
    cherry: 'cherry.png', strawberry: 'erdbeere.png', mandarin: 'mandarine.png',
  }),
  ...game('mystic-dew', 'Game 3 Mystic Dew', {
    banner: 'MYDE_OnlinePanel.png', screen: 'MYDE_Basegame.png', 'screen-free-games': 'MYDE_Feature4.png',
    elf: 'MYDE_Elf.png', sylphe: 'MYDE_Sylphe.png', undine: 'MYDE_Undine.png',
    salamander: 'MYDE_Salamander.png', gnome: 'MYDE_Gnome.png', wild: 'MYDE_WILD.png',
  }),
  ...game('fruits-tastylicious', 'Game 4 Fruits Tastylicious', {
    banner: 'frta_header.png', screen: 'FRTA_screenshot_Base.png',
    ...Object.fromEntries(['seven', 'star', 'bell', 'melon', 'grape', 'plum', 'orange', 'lemon', 'cherry'].map((n) => [n, `frta_sym_${n}.png`])),
  }),
};

let n = 0;
for (const [out, o] of Object.entries(manifest)) {
  const dest = path.join(OUT, `${out}.webp`);
  if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs > fs.statSync(o.src).mtimeMs && fs.statSync(dest).mtimeMs > fs.statSync(new URL(import.meta.url)).mtimeMs) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const input = o.keyBg ? await keyBackground(o.src) : o.src;
  let img = sharp(input, { limitInputPixels: false });
  const crop = o.crop ?? (o.trim ? await opaqueBox(input) : null);
  if (crop) img = sharp(await img.extract(crop).png().toBuffer());
  if (o.flatten) img = img.flatten({ background: o.flatten });
  const meta = await sharp(await img.clone().png().toBuffer()).metadata();
  if (o.pixel) img = img.resize(meta.width * o.pixel, meta.height * o.pixel, { kernel: 'nearest' });
  else if (Math.max(meta.width, meta.height) > MAX) img = img.resize({ width: meta.width >= meta.height ? MAX : undefined, height: meta.height > meta.width ? MAX : undefined });
  await img.webp(o.pixel ? { lossless: true } : { quality: 92, alphaQuality: 100, effort: 5 }).toFile(dest);
  n++;
  console.log('✓', dest);
}
console.log(n ? `${n} files written` : 'up to date');
