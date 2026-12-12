import type { Lang } from '../i18n/ui';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Build an internal link that respects the GH Pages base path and the language prefix. */
export function href(path: string, lang: Lang = 'en') {
  const clean = path.replace(/^\/+/, '');
  const prefix = lang === 'en' ? '' : `/${lang}`;
  return `${BASE}${prefix}/${clean}`.replace(/\/+$/, '') || '/';
}

/** Asset in /public (videos, pdfs): base-path aware. */
export const asset = (p: string) => `${BASE}/${p.replace(/^\/+/, '')}`;

/** Portfolio PDF in the page's language: Casino → /pdf/Mario-Posch-Casino.pdf (en) or …-Casino-DE.pdf (de). */
/** the complete portfolio PDF (built by scripts/export-pdf.mjs during the deploy, not kept in git) */
export const pdfHref = (lang: Lang) => asset(`pdf/Mario-Posch-Portfolio${lang === 'de' ? '-DE' : ''}.pdf`);

/** getStaticPaths for pages that exist in every language: "/" (en) and "/de/". */
export const localePaths = () => [
  { params: { locale: undefined }, props: { lang: 'en' as Lang } },
  { params: { locale: 'de' }, props: { lang: 'de' as Lang } },
];

/** Same page in the other language (for the switcher). */
export function switchLang(pathname: string, to: Lang) {
  let p = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  p = p.replace(/^\/de(\/|$)/, '/');
  return href(p, to);
}
