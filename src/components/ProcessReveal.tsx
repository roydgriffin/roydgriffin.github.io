import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import type { StageProp } from '../lib/works';
import './ProcessReveal.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

type Props = {
  stages: StageProp[];
  transition?: 'fade' | 'wipe';
  /** scroll = scrub through stages while scrolling; stepper = buttons/tap only */
  mode?: 'scroll' | 'stepper';
  title: string;
  caption?: string;
  meta?: string[];
  labels: { hint: string; hintTouch: string; zoom: string };
  /** image left / text right instead of the default */
  flip?: boolean;
  eager?: boolean;
};

// timeline layout: a short hold, then 1 unit per transition, with gaps between them
const HOLD = 0.25;
const GAP = 0.35;
const stageTime = (i: number) => (i === 0 ? 0 : HOLD + (i - 1) * (1 + GAP) + 1);

export default function ProcessReveal({
  stages, transition = 'fade', mode = 'scroll', title, caption, meta = [], labels, flip, eager,
}: Props) {
  const root = useRef<HTMLElement>(null);
  const st = useRef<ScrollTrigger | null>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const total = useRef(0);
  const [active, setActive] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const n = stages.length;
  const first = stages[0];

  /* ---------- scroll scrub (GSAP) ---------- */
  useGSAP(
    () => {
      if (mode !== 'scroll' || n < 2) return;
      const mm = gsap.matchMedia();
      // phones/tablets in portrait: no pinned scrub (screen-tall empty runs, jittery pins on touch) -> tap/swipe stepper
      mm.add('screen and (min-width: 861px) and (prefers-reduced-motion: no-preference)', () => {
        setScrubbing(true);
        const layers = gsap.utils.toArray<HTMLElement>('.pr-layer', root.current);
        const wipe = root.current!.querySelector<HTMLElement>('.pr-wipe');
        const tl = gsap.timeline({ defaults: { ease: 'none' } });
        if (wipe) gsap.set(wipe, { autoAlpha: 0, left: '0%' });

        for (let i = 1; i < n; i++) {
          const at = HOLD + (i - 1) * (1 + GAP);
          if ((stages[i].transition ?? transition) === 'wipe') {
            tl.fromTo(layers[i], { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1 }, at);
            if (wipe) {
              tl.set(wipe, { autoAlpha: 1 }, at)
                .fromTo(wipe, { left: '0%' }, { left: '100%', duration: 1, immediateRender: false }, at)
                .set(wipe, { autoAlpha: 0 }, at + 1);
            }
          } else {
            tl.fromTo(layers[i], { autoAlpha: 0, scale: 1.015 }, { autoAlpha: 1, scale: 1, duration: 1, ease: 'power1.inOut' }, at);
          }
        }
        tl.to({}, { duration: HOLD }); // hold on the final stage
        total.current = tl.duration();

        st.current = ScrollTrigger.create({
          trigger: root.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.6,
          animation: tl,
          onUpdate(self) {
            const time = self.progress * total.current;
            let idx = 0;
            for (let i = 1; i < n; i++) if (time >= stageTime(i) - 0.5) idx = i;
            setActive((prev) => (prev === idx ? prev : idx));
            bar.current?.style.setProperty('--p', self.progress.toFixed(4));
          },
        });
        return () => {
          setScrubbing(false);
          st.current = null;
        };
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [mode, transition, n] },
  );

  /* ---------- warm up: fetch + decode every stage before the reader gets there ----------
     Hidden layers are lazy, so without this the first wipe waits on a 2–3k px decode (visible lag).
     Starts only once the page has loaded and the browser is idle, so it never competes with the first screen. */
  useEffect(() => {
    const el = root.current;
    if (!el || n < 2) return;
    let io: IntersectionObserver | undefined;
    let timer = 0;
    const watch = () => {
      io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io!.disconnect();
          el.querySelectorAll<HTMLImageElement>('img.pr-layer').forEach((img) => {
            img.loading = 'eager';
            img.decode?.().catch(() => {});
          });
        },
        { rootMargin: '100% 0px' },
      );
      io.observe(el);
    };
    const hasIdle = 'requestIdleCallback' in window;
    const start = () => {
      timer = hasIdle ? window.requestIdleCallback(watch, { timeout: 2000 }) : window.setTimeout(watch, 200);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      window.removeEventListener('load', start);
      if (hasIdle) window.cancelIdleCallback(timer); else window.clearTimeout(timer);
      io?.disconnect();
    };
  }, [n]);

  /* ---------- go to a stage (scroll position in scrub mode, state otherwise) ---------- */
  const goTo = useCallback(
    (i: number) => {
      const idx = (i + n) % n;
      const trig = st.current;
      if (trig) {
        const y = trig.start + (stageTime(idx) / total.current) * (trig.end - trig.start);
        const lenis = (window as any).__lenis;
        if (lenis) lenis.scrollTo(y, { duration: 1.1 });
        else window.scrollTo({ top: y, behavior: 'smooth' });
      } else {
        setActive(idx);
      }
    },
    [n],
  );

  /* ---------- tap / swipe on the image (touch-friendly) ---------- */
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    touch.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s || n < 2) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(active + (dx < 0 ? 1 : -1));
    else if (Math.hypot(dx, dy) < 8 && performance.now() - s.t < 350) goTo(active + 1);
  };

  /* ---------- keyboard: arrows when the figure is focused ---------- */
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(active + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(active - 1); }
  };

  /* ---------- lightbox ---------- */
  const openZoom = async () => {
    const [{ default: PhotoSwipe }] = await Promise.all([
      import('photoswipe'),
      import('photoswipe/style.css'),
    ]);
    const pswp = new PhotoSwipe({
      dataSource: stages.map((s) => ({ src: s.full, width: s.width, height: s.height, alt: `${title} (${s.label})` })),
      index: active,
      bgOpacity: 0.94,
      showHideAnimationType: 'fade',
    });
    pswp.init();
  };

  /* ---------- animation stage: play only while it is the visible stage ---------- */
  useEffect(() => {
    root.current?.querySelectorAll<HTMLVideoElement>('video.pr-layer').forEach((v) => {
      const idx = Number(v.dataset.index);
      if (idx === active && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (!v.dataset.loaded) {
          v.dataset.loaded = '1';
          v.querySelectorAll('source').forEach((src) => (src.src = src.dataset.src!));
          v.load();
        }
        v.currentTime = 0;
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [active]);

  useEffect(() => {
    // stepper / reduced motion: layers driven by state + CSS transitions
    if (scrubbing) return;
    root.current?.querySelectorAll<HTMLElement>('.pr-layer').forEach((el, i) => {
      el.dataset.on = String(i <= active);
    });
  }, [active, scrubbing]);

  const multi = n > 1;
  return (
    <section
      ref={root}
      className="pr"
      data-mode={multi && mode === 'scroll' ? 'scroll' : 'static'}
      data-transition={transition}
      data-flip={flip ? '' : undefined}
      data-small={first.width < 900 ? '' : undefined}
      data-wide={first.width > first.height ? '' : undefined}
      data-count={n}
      data-live={scrubbing ? '' : undefined}
      style={{ ['--steps' as string]: n - 1 }}
    >
      <div className="pr-sticky">
        <div className="pr-grid">
          <figure
            className="pr-figure"
            tabIndex={multi ? 0 : -1}
            aria-roledescription={multi ? 'process viewer' : undefined}
            aria-label={multi ? `${title}: ${stages[active].label} (${active + 1}/${n})` : title}
            onKeyDown={multi ? onKey : undefined}
          >
            <div
              className="pr-frame"
              style={{
                aspectRatio: `${first.width} / ${first.height}`,
                ['--ar' as string]: first.width / first.height,
                // small game sprites: shown near their own size, never blown up
                ['--nw' as string]: first.width < 900 ? `${Math.round(first.width * 1.25)}px` : undefined,
              }}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
            >
              {stages.map((s, i) => s.video ? (
                <video
                  key={s.kind + i}
                  className="pr-layer"
                  data-index={i}
                  data-final={i === stages.length - 1 ? '' : undefined}
                  data-tr={s.transition ?? transition}
                  data-on={String(i === 0)}
                  poster={s.video.poster}
                  width={s.width}
                  height={s.height}
                  muted
                  loop
                  playsInline
                  preload="none"
                  aria-label={`${title} (${s.label})`}
                >
                  <source data-src={s.video.webm} type="video/webm" />
                  <source data-src={s.video.mp4} type="video/mp4" />
                </video>
              ) : (
                <img
                  key={s.kind + i}
                  className="pr-layer"
                  data-final={i === stages.length - 1 ? '' : undefined}
                  data-tr={s.transition ?? transition}
                  data-on={String(i === 0)}
                  src={s.src}
                  srcSet={s.srcSet}
                  sizes="(min-width: 1024px) 60vw, 100vw"
                  width={s.width}
                  height={s.height}
                  alt={`${title} (${s.label})`}
                  loading={eager && i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                />
              ))}
              {multi && stages.some((s, i) => i > 0 && (s.transition ?? transition) === 'wipe') && <span className="pr-wipe" aria-hidden="true" />}
              {multi && (
                <span className="pr-dots" aria-hidden="true">
                  {stages.map((s, i) => <i key={i} data-on={i === active ? '' : undefined} />)}
                </span>
              )}
              <button type="button" className="pr-zoom" onClick={openZoom} aria-label={labels.zoom}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
              </button>
            </div>
          </figure>

          <figcaption className="pr-text">
            <div className="pr-window window">
              {meta.length > 0 && <p className="pr-meta mono">{meta.slice(0, 2).join(' · ')}</p>}
              <h3 className="pr-title">{title}</h3>
              {caption && <p className="pr-caption">{caption}</p>}

              {multi && (
                <>
                  <ol className="pr-stages" aria-label="Stages">
                    {stages.map((s, i) => (
                      <li key={s.kind + i}>
                        <button
                          type="button"
                          className="pr-stage ptr"
                          aria-current={i === active ? 'step' : undefined}
                          data-done={i < active ? '' : undefined}
                          onClick={() => goTo(i)}
                        >
                          <span>{s.label}</span>
                          <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                  {mode === 'scroll' && (
                    <div className="pr-track" aria-hidden="true">
                      <span className="pr-progress" ref={bar} />
                    </div>
                  )}
                </>
              )}
            </div>
            {meta.length > 2 && <p className="pr-tools mono">{meta.slice(2).join(' · ')}</p>}
            {multi && (
              <p className="pr-hint mono">
                <span className="pr-hint-fine">{labels.hint}</span>
                <span className="pr-hint-touch">{labels.hintTouch}</span>
              </p>
            )}
          </figcaption>
        </div>
      </div>
    </section>
  );
}
