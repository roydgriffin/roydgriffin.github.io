// Render each set page to a print-styled PDF (A4 landscape, src/styles/print.css).
//   npm run pdf                       (both languages; expects `npm run dev` or `npm run preview` running)
//   npm run pdf -- http://localhost:4321 de     (only German; `en` for only English)
// English → public/pdf/Mario-Posch-<Set>.pdf, German → …-<Set>-DE.pdf (the pages link the one in their language)
import { chromium } from 'playwright';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4321';
const langs = process.argv[3] ? [process.argv[3]] : ['en', 'de'];
const sets = { casino: 'Casino', illustration: 'Illustration', 'valiant-souls': 'Valiant-Souls' };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
// Every image goes in at full resolution (the largest file the site has, up to 3000 px), so the artwork can be zoomed
// into like the originals. Chromium would store webp/png losslessly (huge) but embeds JPEG as is: opaque images
// become JPEG at quality 92 (no visible difference), transparent cut-outs stay lossless.
const cache = new Map();
await page.route('**/*', async (route) => {
  if (route.request().resourceType() !== 'image') return route.continue();
  const url = route.request().url();
  if (!cache.has(url)) {
    const res = await route.fetch();
    const body = await res.body();
    let out = { body, contentType: res.headers()['content-type'] };
    try {
      const img = sharp(body);
      const [meta, stats] = await Promise.all([img.metadata(), img.stats()]);
      if (meta.format !== 'svg' && stats.isOpaque) {
        out = { body: await sharp(body).jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer(), contentType: 'image/jpeg' };
      }
    } catch { /* not a raster image: pass through */ }
    cache.set(url, out);
  }
  await route.fulfill({ status: 200, ...cache.get(url) });
});
for (const lang of langs) for (const [slug, name] of Object.entries(sets)) {
  const url = `${base}${lang === 'de' ? '/de' : ''}/${slug}`;
  await page.goto(url, { waitUntil: 'networkidle' });
  // load every lazy image before printing
  await page.evaluate(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => (img.loading = 'eager'));
    // full resolution: an image that opens in the lightbox uses that file, any other the largest of its srcset
    document.querySelectorAll('img').forEach((img) => {
      const full = img.closest('a[data-pswp-width]')?.getAttribute('href');
      if (full) { img.removeAttribute('srcset'); img.closest('picture')?.querySelectorAll('source').forEach((s) => s.remove()); img.src = full; }
      else if (img.srcset) img.sizes = '4000px';
    });
    await Promise.all([...document.images].map((img) => img.complete || new Promise((r) => (img.onload = img.onerror = r))));
  });
  // links to this server (image lightbox, other pages) would point at localhost in the PDF, with the local
  // file path in dev image URLs: drop them. Links to other sites and mailto stay clickable.
  await page.evaluate(() => {
    document.querySelectorAll('a[href]').forEach((a) => {
      const u = new URL(a.href, location.href);
      if (u.protocol === 'mailto:') return;
      if (u.origin === location.origin) a.removeAttribute('href');
    });
  });
  await page.emulateMedia({ media: 'print' });
  const file = `public/pdf/Mario-Posch-${name}${lang === 'de' ? '-DE' : ''}.pdf`;
  await page.pdf({ path: file, printBackground: true, preferCSSPageSize: true });
  if (/localhost|%40fs|\/@fs\//.test(readFileSync(file).toString('latin1'))) throw new Error(`${file} still contains local links`);
  await page.emulateMedia({ media: 'screen' });
  console.log('✓', file);
}
await browser.close();
