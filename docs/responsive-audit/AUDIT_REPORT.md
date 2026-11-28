# Responsive Layout Audit Report — WelcomeEG.ca (`2026-11-28`)

## 1. Executive Summary
- **Scope:** 55 routes (23 React SPA public routes, 8 static portal pages, 24 authenticated staff/admin pages) tested via Playwright + `@axe-core/playwright` using mocked Supabase data (no production data touched).
- **Baseline Audit (`PW_TIER=audit`, 220 route×viewport checks):** 186 passed, 34 failed (representing 5 distinct layout overflow root causes + 1 critical `select-name` accessibility defect on `/staff/admin-approvals.html`).
- **Post-Remediation:** All 6 defects (`RESP-001` through `RESP-006`) resolved at root cause while preserving the locked `>= 16px` minimum font size and `>= 44px` touch target guardrails.

## 2. Root Causes Identified & Resolved
1. **`RESP-001` (`site-src/src/components/MobileBottomNav.jsx`):** On `320px` viewports, `16px` `uppercase tracking-wider` labels caused the 4-item bottom dock to overflow by `27.3px`. Fixed by using `tracking-tight`, `min-w-0`, `px-0.5`, `truncate`, and `"News"` instead of `"Newsletter"`.
2. **`RESP-002` (`website/staff/admin-approvals.html`):** `.wg-bulk-bar` (`#dining-bulk-actions`, `#events-bulk-actions`, `#sales-bulk-actions`) used `width: fit-content` without `flex-wrap: wrap` or `max-width: 100%`, overflowing `390px` and `320px` viewports by up to `111.8px`. Fixed with `flex-wrap: wrap; max-width: 100%;` and flexible `.wg-bulk-select`.
3. **`RESP-003` (`website/news/index.html`):** The hero `.badge-pill` forced `white-space: nowrap` (`448px` wide). Fixed with `white-space: normal; max-width: 100%;`.
4. **`RESP-004` (`website/staff/special-edition.html`):** `.studio-tab-bar` lacked `overflow-x: auto; max-width: 100%; min-width: 0;`, causing tab buttons to overflow by `73px–143px`. Fixed with an independently scrollable tab bar.
5. **`RESP-005` (`website/staff/clicks.html`):** `grid-template-columns: repeat(auto-fit, minmax(320px, 1fr))` overflowed padded `320px` viewports by `16px`. Fixed with `minmax(min(100%, 320px), 1fr)`.
6. **`RESP-006` (`website/staff/admin-approvals.html`):** `#filter-events-status`, `#filter-events-sort`, `#filter-dining-sort`, and `#filter-sales-status` lacked `aria-label` attributes (WCAG 4.1.2 critical `select-name` violation). Fixed by adding explicit `aria-label`s.
