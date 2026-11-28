# Responsive Audit Changelog

## `2026-11-28` — Phase 1–8 (`fix/responsive-layout-audit`)
- Added Playwright (`@playwright/test`) and `@axe-core/playwright` QA harness (`playwright.config.ts`, `tests/helpers/overflow.ts`, `tests/helpers/supabaseMock.ts`, `tests/fixtures/routes.json`, `tests/e2e/dev-server.mjs`).
- Added automated test suites: `responsive.spec.ts`, `navigation.spec.ts`, `admin.spec.ts`, `accessibility.spec.ts`, `visual-regression.spec.ts`.
- Fixed `RESP-001` through `RESP-006` across `MobileBottomNav.jsx`, `website/news/index.html`, `website/staff/admin-approvals.html`, `website/staff/special-edition.html`, and `website/staff/clicks.html`.
- Added `.github/workflows/responsive-testing.yml` for PR smoke checks and manual comprehensive runs.
