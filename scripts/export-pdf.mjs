// The complete portfolio as PDF (A4 landscape, src/styles/print.css): a front page with contents, then the set pages
// in PORTFOLIO order. Built during the deploy (.github/workflows/deploy.yml), never committed: public/pdf is in .gitignore.
//   npm run pdf                                       both languages; needs `npm run dev` or `npm run preview` running
//   npm run pdf -- http://localhost:4321 de           only German (`en` for only English)
//   npm run pdf -- http://localhost:4321 all combine  only redo the front page + merge (set PDFs from the last run)
// Output: <PDF_OUT, default public/pdf>/Mario-Posch-Portfolio.pdf and …-Portfolio-DE.pdf (each page links its language).
// The set PDFs are only steps on the way and stay in the system temp folder.
// Env: PDF_DPI (default 200) image resolution · PDF_OUT output folder · SITE_URL address on the front page ·
//      CHROME_PATH a local Chrome instead of Playwright's Chromium (`npx playwright install chromium`).
import { chromium } from 'playwright';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] ?? 'http://localhost:4321').replace(/\/$/, '');
const langs = process.argv[3] && process.argv[3] !== 'all' ? [process.argv[3]] : ['en', 'de'];
const combineOnly = process.argv[4] === 'combine';
// order of the complete portfolio (decided with Mario): illustration, his own game, then casino
const PORTFOLIO = ['illustration', 'valiant-souls', 'casino'];
// Images go in at the size they are printed at this resolution, not at their full size: 200 dpi is sharp on screen
// and paper and keeps the file small enough to email (guides for portfolio PDFs: under ~10 MB).
const DPI = Number(process.env.PDF_DPI ?? 200);
const OUT = process.env.PDF_OUT ?? 'public/pdf';
const TMP = join(tmpdir(), 'mario-posch-pdf');
// the public address printed on the front page (the local server's URL must never end up in a PDF)
const SITE_URL = process.env.SITE_URL ?? 'https://roydgriffin.github.io';
// the email from the one place it is kept (stored in two parts there, against scrapers)
const siteTs = readFileSync('src/site.ts', 'utf8');
const email = `${siteTs.match(/emailUser:\s*'([^']+)'/)[1]}@${siteTs.match(/emailDomain:\s*'([^']+)'/)[1]}`;
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });
const setFile = (slug, lang) => join(TMP, `${slug}-${lang}.pdf`);
const LOCAL = /localhost|127\.0\.0\.1|%40fs|\/@fs\//;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

// Images asked for with ?pdfw=<px> are scaled to that width: opaque ones become JPEG (Chromium embeds JPEG as is,
// anything else losslessly), transparent cut-outs stay PNG. Everything else passes through.
const cache = new Map();
await page.route('**/*', async (route) => {
  if (route.request().resourceType() !== 'image') return route.continue();
  const url = new URL(route.request().url());
  const want = Number(url.searchParams.get('pdfw'));
  if (!want) return route.continue();
  if (!cache.has(url.href)) {
    url.searchParams.delete('pdfw');
    const res = await route.fetch({ url: url.href });
    const body = await res.body();
    let out = { body, contentType: res.headers()['content-type'] };
    try {
      const meta = await sharp(body).metadata();
      if (meta.format !== 'svg') {
        const img = sharp(body).resize({ width: Math.min(want, meta.width), withoutEnlargement: true });
        const { isOpaque } = await sharp(body).stats();
        out = isOpaque
          ? { body: await img.jpeg({ quality: 84, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer(), contentType: 'image/jpeg' }
          : { body: await img.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(), contentType: 'image/png' };
      }
    } catch { /* not a raster image: pass through */ }
    cache.set(route.request().url(), out);
  }
  await route.fulfill({ status: 200, ...cache.get(route.request().url()) });
});

const loaded = () => page.evaluate(() => Promise.all([...document.images].map((img) => img.complete || new Promise((r) => (img.onload = img.onerror = r)))));

if (!combineOnly) for (const lang of langs) for (const slug of PORTFOLIO) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.emulateMedia({ media: 'screen' });
  await page.goto(`${base}${lang === 'de' ? '/de' : ''}/${slug}/`, { waitUntil: 'networkidle' });
  // 1. every image from its best source: the lightbox file, else the largest of its srcset
  await page.evaluate(() => {
    document.querySelectorAll('img').forEach((img) => {
      img.loading = 'eager';
      const full = img.closest('a[data-pswp-width]')?.getAttribute('href');
      const largest = img.srcset ? img.srcset.split(',').map((c) => c.trim().split(/\s+/)).sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]))[0][0] : null;
      img.dataset.best = new URL(full || largest || img.currentSrc || img.src, location.href).href;
      img.removeAttribute('srcset'); img.removeAttribute('sizes');
      img.closest('picture')?.querySelectorAll('source').forEach((s) => s.remove());
      img.src = img.dataset.best;
    });
  });
  await loaded();
  // 2. lay the page out as printed (A4 landscape minus margins = 269 × 186 mm) and measure what each image needs
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 1017, height: 703 });
  await page.waitForTimeout(300);
  await page.evaluate((dpi) => {
    document.querySelectorAll('img[data-best]').forEach((img) => {
      const r = img.getBoundingClientRect();
      const ar = img.naturalWidth / img.naturalHeight || 1;
      const fit = getComputedStyle(img).objectFit;
      const drawn = !r.width ? 0 : fit === 'contain' ? Math.min(r.width, r.height * ar) : fit === 'cover' ? Math.max(r.width, r.height * ar) : r.width;
      // a picture can ask for more than the default in CSS (--pdf-dpi: the process stages, which people zoom into)
      const own = Number(getComputedStyle(img).getPropertyValue('--pdf-dpi')) || 0;
      const px = Math.max(64, Math.ceil((drawn * Math.max(dpi, own)) / 96));
      const u = new URL(img.dataset.best); u.searchParams.set('pdfw', String(px));
      img.src = u.href;
    });
  }, DPI);
  await loaded();
  // 3. links to this server (lightbox, other pages) would point at localhost in the PDF: drop them.
  //    Links to other sites and mailto stay clickable.
  await page.evaluate(() => {
    document.querySelectorAll('a[href]').forEach((a) => {
      const u = new URL(a.href, location.href);
      if (u.protocol !== 'mailto:' && u.origin === location.origin) a.removeAttribute('href');
    });
  });
  await page.pdf({ path: setFile(slug, lang), printBackground: true, preferCSSPageSize: true });
  console.log('·', slug, lang);
}

// ---------- complete portfolio: front page + the sets, one file per language ----------
const T = {
  en: { role: 'Graphic designer and game artist · Wien', contents: 'Contents', page: 'Page', names: { illustration: 'Illustration', 'valiant-souls': 'Valiant Souls', casino: 'Casino & slots' } },
  de: { role: 'Grafikdesigner und Game Artist · Wien', contents: 'Inhalt', page: 'Seite', names: { illustration: 'Illustration', 'valiant-souls': 'Valiant Souls', casino: 'Casino & Slots' } },
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
await page.setViewportSize({ width: 1400, height: 900 });
for (const lang of langs) {
  const t = T[lang];
  const docs = await Promise.all(PORTFOLIO.map(async (slug) => PDFDocument.load(readFileSync(setFile(slug, lang)))));
  // contents: the front page is page 1, each set starts after the ones before it
  let at = 2;
  const rows = PORTFOLIO.map((slug, i) => { const r = { no: String(i + 1).padStart(2, '0'), name: t.names[slug], page: at }; at += docs[i].getPageCount(); return r; });
  // the front page is drawn with the site's own fonts and print colours: load a page of the site, replace its content
  await page.emulateMedia({ media: 'screen' });
  await page.goto(`${base}${lang === 'de' ? '/de' : ''}/`, { waitUntil: 'networkidle' });
  await page.evaluate(({ html, css }) => {
    document.body.innerHTML = html;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  }, {
    html: `<main class="pf">
      <div class="pf-top"><p class="mono">Portfolio · ${new Date().getFullYear()}</p></div>
      <div class="pf-title"><h1>Mario Posch</h1><p class="pf-role">${esc(t.role)}</p></div>
      <div class="pf-bottom">
        <div><p class="mono pf-label">${t.contents}</p><ol>${rows.map((r) => `<li><span class="mono">${r.no}</span><span>${esc(r.name)}</span><span class="mono pf-page">${t.page} ${r.page}</span></li>`).join('')}</ol></div>
        <div class="pf-contact"><p>${esc(email)}</p><p class="mono">${esc(SITE_URL.replace(/^https?:\/\//, ''))}</p></div>
      </div>
    </main>`,
    css: `@page { size: A4 landscape; margin: 0; }
      html, body { background: #fff !important; color: #111 !important; margin: 0; }
      .pf { box-sizing: border-box; width: 297mm; height: 210mm; padding: 16mm 18mm; display: grid; grid-template-rows: auto 1fr auto; }
      .pf .mono { color: #666; }
      .pf-title { align-self: center; display: grid; gap: 5mm; }
      .pf h1 { font-family: var(--serif); font-weight: 400; font-size: 64pt; line-height: 1; letter-spacing: -0.02em; margin: 0; color: #111; }
      .pf-role { font-size: 14pt; color: #444; margin: 0; }
      .pf-bottom { display: grid; grid-template-columns: 120mm 1fr; align-items: end; gap: 10mm; }
      .pf-label { margin: 0 0 3mm; }
      .pf ol { list-style: none; margin: 0; padding: 0; border-top: 0.3mm solid #ddd; }
      .pf li { display: grid; grid-template-columns: 10mm 1fr auto; align-items: baseline; padding: 2.6mm 0; border-bottom: 0.3mm solid #ddd; font-size: 12pt; }
      .pf-contact { justify-self: end; text-align: right; display: grid; gap: 1.5mm; font-size: 11pt; }
      .pf-contact p { margin: 0; }`,
  });
  await page.emulateMedia({ media: 'print' });
  const front = await PDFDocument.load(await page.pdf({ printBackground: true, preferCSSPageSize: true }));

  const out = await PDFDocument.create();
  out.setTitle('Mario Posch · Portfolio');
  out.setAuthor('Mario Posch');
  out.setCreator(''); out.setProducer('');
  for (const doc of [front, ...docs]) (await out.copyPages(doc, doc.getPageIndices())).forEach((p) => out.addPage(p));
  const file = join(OUT, `Mario-Posch-Portfolio${lang === 'de' ? '-DE' : ''}.pdf`);
  const bytes = await out.save();
  if (LOCAL.test(Buffer.from(bytes).toString('latin1'))) throw new Error(`${file} would contain a local link or path`);
  writeFileSync(file, bytes);
  console.log('✓', file, `(${out.getPageCount()} pages, ${(bytes.length / 1048576).toFixed(1)} MB)`);
}
await browser.close();
