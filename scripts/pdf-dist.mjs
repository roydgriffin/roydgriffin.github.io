// After `astro build`: serve dist with `astro preview`, write the portfolio PDFs into dist/pdf, stop the server.
// Used by the deploy (.github/workflows/deploy.yml), so the PDFs always match the site and never sit in git.
//   npm run build && npm run pdf:dist
import { spawn } from 'node:child_process';

const PORT = 4329;
const basePath = (process.env.BASE_PATH ?? '').replace(/\/$/, '');
const base = `http://127.0.0.1:${PORT}${basePath}`;
const run = (cmd, args, env = {}) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });

const server = run('npx', ['astro', 'preview', '--host', '127.0.0.1', '--port', String(PORT)]);
const stop = () => { if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/t', '/f']); else server.kill(); };
try {
  // wait for the preview server (up to 60 s)
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${base}/`)).ok) break; } catch { /* not up yet */ }
    if (i > 120) throw new Error('astro preview did not start');
    await new Promise((r) => setTimeout(r, 500));
  }
  const code = await new Promise((resolve) => run('node', ['scripts/export-pdf.mjs', base], {
    PDF_OUT: 'dist/pdf',
    SITE_URL: `${process.env.SITE_URL ?? 'https://roydgriffin.github.io'}${basePath}`,
  }).on('exit', resolve));
  if (code !== 0) throw new Error(`export-pdf exited with ${code}`);
} finally {
  stop();
}
