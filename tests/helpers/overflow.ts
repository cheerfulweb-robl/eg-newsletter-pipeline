import type { Page } from '@playwright/test';

export interface OverflowOffender {
  tag: string;
  id: string;
  className: string | null;
  textSample: string;
  width: number;
  left: number;
  right: number;
  minWidth: string;
  maxWidth: string;
  position: string;
  overflowX: string;
  display: string;
  exceedsViewport: boolean;
}

export interface OverflowReport {
  viewport: number;
  pageWidth: number;
  overflowPixels: number;
  offenderCount: number;
  offenders: OverflowOffender[];
}

export async function detectOverflow(page: Page): Promise<OverflowReport> {
  return page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const pageWidth = document.documentElement.scrollWidth;

    const isIntentionalHorizontalTrack = (el: Element): boolean => {
      if (el.closest('.wg-ticker, .wg-gallery-track, .b-carousel, .leaflet-container, .leaflet-pane')) {
        return true;
      }
      let cur: Element | null = el.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const s = getComputedStyle(cur);
        if (
          (s.overflowX === 'auto' || s.overflowX === 'scroll') &&
          cur.getBoundingClientRect().right <= viewport + 1
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const offenders = Array.from(document.querySelectorAll('body *'))
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden' || element.getClientRects().length === 0) {
          return false;
        }
        // Decorative pointer-events-none blurs/SVGs inside an overflow-clipped parent are intentional
        if (style.pointerEvents === 'none') {
          let p: Element | null = element.parentElement;
          while (p && p !== document.body && p !== document.documentElement) {
            const ps = getComputedStyle(p);
            if ((ps.overflowX === 'hidden' || ps.overflowX === 'clip') && p.getBoundingClientRect().right <= viewport + 1) {
              return false;
            }
            p = p.parentElement;
          }
        }
        // Anti-spam 1x1 off-screen honeypot fields
        const hp = element.closest('[aria-hidden="true"]');
        if (hp) {
          const hpRect = hp.getBoundingClientRect();
          if (hpRect.width <= 2 && hpRect.height <= 2) {
            return false;
          }
        }
        if (isIntentionalHorizontalTrack(element)) {
          return false;
        }
        return true;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);

        return {
          tag: element.tagName,
          id: element.id || '',
          className: element.getAttribute('class'),
          textSample: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
          width: Math.round(rect.width * 10) / 10,
          left: Math.round(rect.left * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
          minWidth: style.minWidth,
          maxWidth: style.maxWidth,
          position: style.position,
          overflowX: style.overflowX,
          display: style.display,
          exceedsViewport: rect.right > viewport + 1 || rect.left < -1,
        };
      })
      .filter((element) => element.exceedsViewport);

    const maxOffenderOverflow = offenders.reduce(
      (max, o) => Math.max(max, o.right - viewport, o.left < -1 ? -o.left : 0),
      0
    );

    return {
      viewport,
      pageWidth,
      overflowPixels: Math.round(Math.max(0, pageWidth - viewport, maxOffenderOverflow) * 10) / 10,
      offenderCount: offenders.length,
      offenders: offenders.slice(0, 30),
    };
  });
}
