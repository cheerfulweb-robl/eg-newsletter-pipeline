# Responsive Design & Mobile Standards (`WelcomeEG.ca` & `WelcomeGeorgina.ca`)

## 1. Locked Accessibility & Sizing Guardrails
- **Minimum Font Size:** `16px` (`max(16px, 1rem)`) across mobile, tablet, and desktop for all body text, form inputs, selects, textareas, and navigation links (`site-src/src/index.css`, `website/staff/assets/styles.css`, `site-src/tests/mobile_sizing_lock.test.js`).
- **Minimum Touch Target:** `44px` height/width on mobile interactive controls (`button`, `[role="button"]`, nav links, footer accordion summaries, and form controls).
- **Zero Horizontal Page Overflow:** `<= 1px` (`document.documentElement.scrollWidth - clientWidth <= 1` and no non-scrolling clipped elements exceeding the viewport).

## 2. Standard Breakpoints (Mobile-First)
```css
/* Mobile-first default (< 480px, tested down to 320px) */
@media (min-width: 480px)  { /* Large mobile */ }
@media (min-width: 768px)  { /* Tablet portrait */ }
@media (min-width: 1024px) { /* Small desktop / tablet landscape */ }
@media (min-width: 1440px) { /* Large desktop */ }
```

## 3. Mandatory Remediation Patterns
1. **CSS Grid Tracks:** Never use `minmax(320px, 1fr)` on mobile; use `minmax(min(100%, 320px), 1fr)` or `1fr` on `< 480px`.
2. **Flexbox Children:** Always set `min-width: 0` on flex items that contain text or inputs, and `flex-wrap: wrap; max-width: 100%;` on toolbars (e.g. `.wg-bulk-bar`, `.admin-nav-bar`).
3. **Scrollable Tab Bars & Tables:** Use `overflow-x: auto; max-width: 100%; min-width: 0; -webkit-overflow-scrolling: touch;` on `.view-tabs-container`, `.studio-tab-bar`, and `.table-wrap`.
4. **Long Strings & Badges:** Use `overflow-wrap: break-word` (never `word-break: break-word`) and allow long badges (`.badge-pill`) to wrap (`white-space: normal; max-width: 100%`) on mobile.
5. **Do Not Mask Overflow:** Never rely on `overflow-x: hidden` or `overflow-x: clip` as a substitute for fixing an overflowing child element.
