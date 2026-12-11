// Videos + music from Art/ → public/ (web formats) and src/data/music.json (titles, durations, waveform peaks).
// Run: npm run media   (needs ffmpeg). Re-run whenever Art/ gets new animations or tracks.
//
// videos: out name → source. Each becomes public/video/<name>.{mp4,webm,jpg} (poster = first frame).
// music : every .mp3 / .ogg in Art/game becomes public/audio/<slug>.mp3 (one format plays everywhere),
//         titled after its file name.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 30 });
const fresh = (out, src) => fs.existsSync(out) && fs.statSync(out).mtimeMs > fs.statSync(src).mtimeMs;

const videos = {
  'snowbunny': 'Art/game/Snowbunny animations.mp4',
  'vs-monsters': 'Art/game/sprites monster animation showcase.mp4',
  'vs-victory': 'Art/game/victory screen.mp4',
  'vs-vine-attack': 'Art/game/sprite character animations.avi',
  'fifr-bird': 'Art/work/Game 1 The Final Frontier/chara1.avi',
  'fifr-fox': 'Art/work/Game 1 The Final Frontier/chara2.avi',
  'fifr-lion': 'Art/work/Game 1 The Final Frontier/chara3.avi',
};

for (const [name, src] of Object.entries(videos)) {
  const out = `public/video/${name}`;
  if (fresh(`${out}.webm`, src)) continue;
  ff('-i', src, '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', '-an', `${out}.mp4`);
  ff('-i', src, '-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-an', `${out}.webm`);
  ff('-i', src, '-frames:v', '1', '-q:v', '2', `${out}.jpg`);
  console.log('✓ video', name);
}

// ── music ──────────────────────────────────────────────
const slug = (s) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const tracks = fs.readdirSync('Art/game').filter((f) => /\.(mp3|ogg)$/i.test(f)).sort();
const old = fs.existsSync('src/data/music.json') ? JSON.parse(fs.readFileSync('src/data/music.json', 'utf8')) : [];
const music = [];
for (const f of tracks) {
  const src = path.join('Art/game', f);
  const base = path.parse(f).name;
  const file = `${slug(base)}.mp3`;
  const out = `public/audio/${file}`;
  if (!fresh(out, src)) {
    ff('-i', src, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', out);
    console.log('✓ audio', file);
  }
  // waveform: 64 peak buckets from a 4 kHz mono decode
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', out, '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
  const samples = new Int16Array(raw.buffer, raw.byteOffset, raw.length >> 1);
  const n = 64, size = Math.floor(samples.length / n), vals = [];
  for (let b = 0; b < n; b++) { let m = 0; for (let i = b * size; i < (b + 1) * size; i++) m = Math.max(m, Math.abs(samples[i])); vals.push(m); }
  const max = Math.max(...vals) || 1;
  // keep hand-edited titles from an earlier run
  const prev = old.find((t) => t.file === file);
  music.push({
    file,
    title: prev?.title ?? { en: title(base), de: title(base) },
    peaks: vals.map((v) => +(v / max).toFixed(3)),
    duration: Math.round(samples.length / 4000),
  });
}
if (music.length) {
  fs.writeFileSync('src/data/music.json', JSON.stringify(music, null, 2) + '\n');
  console.log(`✓ music.json: ${music.length} tracks`);
}
