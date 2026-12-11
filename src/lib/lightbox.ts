// One PhotoSwipe lightbox per [data-gallery] container; safe to call from several components.
import PhotoSwipeLightbox from 'photoswipe/lightbox';
import 'photoswipe/style.css';

export function initLightboxes() {
  document.querySelectorAll<HTMLElement>('[data-gallery]:not([data-pswp-ready])').forEach((el) => {
    el.dataset.pswpReady = '';
    const lb = new PhotoSwipeLightbox({
      gallery: el,
      children: 'a[data-pswp-width]',
      pswpModule: () => import('photoswipe'),
      bgOpacity: 0.94,
    });
    lb.init();
  });
}
