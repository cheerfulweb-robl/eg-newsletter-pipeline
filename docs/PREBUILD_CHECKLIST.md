# Community Platform — Pre-Build Setup Checklist (`v3.27`)

Ordered by dependency (**First-Needed → Core Backend → Build & Deploy → Automation**) for launching a new municipality site from `community_platform_template`.

> **Client Intake & AI Configuration Blueprint:** Complete [CLIENT_PREBUILD_SETUP_PLAN.md](CLIENT_PREBUILD_SETUP_PLAN.md) first to gather all Ontario location, use-case, branding, and feature decisions before running an AI setup session.

---

## Phase 1: Domain, Hosting & Brand Identity
1. **Domain & Hosting (ServeByte cPanel / StackCP)**
   - [ ] Domain & document root configured (e.g., `yourdomain.ca` → `public_html/site/`)
   - [ ] AutoSSL / HTTPS active
   - [ ] Primary contact mailbox (`contact@yourdomain.ca`) and flyer/menu submission mailbox (`submission@yourdomain.ca`) created
   - [ ] Live-only SEO files (`robots.txt` and `sitemap.xml`) placed directly on server (excluded from deploy zips)
2. **Brand, Geographic & Visual Assets (`site.config.json`)**
   - [ ] Site name, tagline, default municipality (e.g., `Town, ON`), and communities/hamlets list
   - [ ] Weather communities (3–5 spots with `lat`, `lon` for OpenWeather)
   - [ ] `favicon.ico`, `1200x630` default OG share image, transparent watermark PNG (`_work/wg-watermark.png`), and high-DPI 32-bit transparent PNG header & footer logos (`1400x280`, e.g. `*-logo-header.png` dark text for light header + `*-logo-footer.png` white text for dark footer, avoiding SVG `<mask>`/`<clipPath>` iPadOS Safari rendering glitches)
   - [ ] Lead Hunter regional areas & initial Batch Sweep config (`newsletter_settings` key `lead_hunter_sweep_config`) + Google Places API key in `api/lead_hunter_config.php`

---

## Phase 2: Supabase Backend, Migrations & Edge Functions
3. **Supabase Project & Schema**
   - [ ] Create Supabase project (`YOUR_SUPABASE_PROJECT_REF`)
   - [ ] Run `supabase/migrations/000_init_town.sql` in SQL Editor, followed by all newer migrations in chronological order:
     - `20270108`–`20270112` & `20270117` (Community Maps / inline display editing)
     - `20270115_extraction_inbox.sql`, `20270116_gallery_urls.sql`, `20270118_daily_views_gallery_stats_weekly_reports.sql`, `20270119_press_release_reporting.sql`
     - `20270121_business_owner_profile_edits.sql`, `20270122_staff_roles_and_super_admin.sql`, `20270123_weekly_business_sync.sql`, `20270124_staff_invite_management.sql`
     - `20270125_grant_directory_link_and_filter_past.sql`, `20270126_deduplicate_listings_and_events.sql`
     - `20270127_scan_image_expiry_and_default_image.sql` (scan photo expiry + business Custom Default Image fallback)
     - `20270128_business_notices_and_hours.sql` (regular hours + expirable Special Hours / Holiday Notices)
     - `20270129_unmatched_search_log.sql` (Phase 2 zero-result search log + admin Top Unmatched Searches RPC)
     - `20270131_community_maps_full_admin_edit.sql` (Community Maps full-field admin editing, coordinate & privacy validation, and hidden-display photo promotion)
     - `20270201_community_maps_owner_magic_edit.sql` (Community Maps owner magic-link edit & photo management RPCs)
     - `20270202_event_images_storage_policies.sql` (Public read + `submissions/<uuid>.<ext>` upload policies on `event-images` Storage so listing photos never store base64 in Postgres)
     - `20270202_vendor_events_host_venue_confirmer.sql` (Host vs. Venue & Confirmer role tracking)
     - `20270203_facebook_post_blasts.sql` (Facebook Post Blast scheduler table + `ad_orders` `facebook_blast` plan support)
     - `SQL Fixes/20270209_community_maps_pending_queue_actions.sql` (Community Maps direct pending queue & pause/delete moderation)
     - `SQL Fixes/20270210_vendor_events_updated_at.sql` (`updated_at` timestamp + `BEFORE UPDATE` trigger on `vendor_events`)
   - [ ] Configure Auth Site URL (`https://yourdomain.ca`) and Redirect URLs (`https://yourdomain.ca/business/`)
   - [ ] Create initial Super Admin user in Supabase Auth and promote in `user_profiles` (`role = 'super_admin'`; only Super Admins use password sign-in on `/staff/login.html` while 2nd Admin, Content Admin, and Viewer roles use Email Magic Link)
4. **Edge Function Secrets & Deployment**
   - [ ] Set secrets in Supabase Dashboard → **Edge Functions → Secrets**:
     - `GEMINI_API_KEY` (Snap & Read OCR on `admin-extract-media` and `public-extract-media`, optional `GEMINI_MODEL`)
     - `ANTHROPIC_API_KEY` (AI URL extraction, Pressroom AI writer, Ask assistant)
     - `BREVO_API_KEY` (transactional & newsletter emails)
     - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ADMIN_ALERT_EMAIL`
     - `TURNSTILE_SECRET_KEY` (Cloudflare Turnstile verification on public submissions, maps, and `public-extract-media`)
     - `CM_HASH_SALT` (unique random salt per site for Community Maps privacy hashing)
   - [ ] Deploy Edge Functions:
     - `admin-extract-listing`, `admin-press-release`, `discovery-reply`
     - With `--no-verify-jwt`: `admin-extract-media`, `public-extract-media`, `send-email`, `stripe-webhook`, `discovery-chat`, `discovery-lead`, `maps-submit`, `maps-admin`

---

## Phase 3: Stripe, Frontend Config & Build
5. **Stripe Self-Serve Advertising**
   - [ ] Create Stripe Payment Links (Quick Search Sponsored, Photo Gallery Ads, Newsletter Sponsored Ads) with redirect to `https://yourdomain.ca/advertise?checkout=success`
   - [ ] Update `site-src/src/config/stripeLinks.js` and register `stripe-webhook` in Stripe Dashboard
6. **Frontend & Static Config**
   - [ ] Copy `site-src/.env.example` → `site-src/.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEFAULT_MUNICIPALITY`, `VITE_OPENWEATHER_API_KEY`, `VITE_TURNSTILE_SITE_KEY`)
   - [ ] Update `website/shared/config.js`, `website/staff/assets/config.js`, `website/news/assets/config.js`, and `website/api/page_meta.php` (keep `WG_STAFF_MENU` & `staffMenu.js` in parity)
   - [ ] Customize local community synonyms & abbreviations in `site-src/src/utils/fuzzySearch.js` for the target municipality
   - [ ] Verify locked `>= 16px` minimum font size, `>= 44px` touch targets, `19px` desktop top navigation text, and locked forms (`site-src/tests/mobile_sizing_lock.test.js` and `site-src/tests/form_lock.test.js` must pass)
   - [ ] Confirm zero automatic scroll-to-top behavior across routes and tabs
7. **Build & Release Guardrails**
   - [ ] **Never** create or build production `.zip` files (`_work/build_production.py`) until explicitly told to build the files
   - [ ] **Always** increment `VERSION` in `_work/build_production.py` before every production `.zip` build (current baseline: `3.27`; next build must be `3.28`)
   - [ ] Confirm `site-src/src/components/ImageUpload.jsx` uploads compressed WebP files directly to `event-images` Storage (no `data:image/...` base64 strings in Postgres) and `site-src/index.html` loads analytics/GTM only once
   - [ ] **Always** provide the full Windows path to any file the owner needs to work with so there is never confusion across multiple sites
   - [ ] Verify `.htaccess` sets `Cache-Control: no-cache, no-store, must-revalidate` on `index.html` and bump `?v=` on static HTML `styles.css` / `config.js` links when header/admin bar styles change
   - [ ] Run `cd site-src && pnpm install --frozen-lockfile && npx vitest run tests/form_lock.test.js tests/mobile_sizing_lock.test.js tests/submission_form.test.jsx tests/v291_changes.test.jsx tests/fuzzySearch.test.js tests/ssrf_security.test.js tests/smoke.test.js`
   - [ ] Run `python _work/build_production.py` (when explicitly instructed) and upload the generated `.zip` to `public_html/`

---

## Phase 4: GitHub Actions Automation, Backups & Security
8. **GitHub Secrets**
   - [ ] `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `SUPABASE_DB_URL` (used by `weekly_business_sync.yml` Monday morning directory business dining/events/sales sync and `backup_database.yml`)
   - [ ] `BREVO_API_KEY`, `TEST_RECIPIENT` (used by newsletters, alerts, and `weekly_advertiser_report.yml` Tue–Mon weekly + 1st-of-month advertiser reports)
   - [ ] `FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN` (never-expiring Page token)
   - [ ] `SUBMISSION_IMAP_HOST`, `SUBMISSION_IMAP_PORT` (`993`), `SUBMISSION_IMAP_USER`, `SUBMISSION_IMAP_PASSWORD`, `ADMIN_ALERT_EMAIL` (for `poll_submissions.yml` 15-min IMAP poller + Brevo alerts)
9. **Security, Responsive QA & Snapshot Backups**
   - [ ] Verify `backup_database.yml` runs cleanly and create local versioned snapshot backups in `_work/backups/` with updated `RESTORE_RUNBOOK.md` and `How to Restore.txt`
   - [ ] Run Playwright responsive & accessibility smoke suite (`npm run test:smoke`) and verify `responsive-testing.yml` CI passes
   - [ ] **Mandatory Pentest Cadence:** Run a full security pentest **every 2 restarts, or sooner if a lot of features have changed and a lot of code has been updated** (verify RLS, RPC privileges, Edge Function JWT/origin/rate-limit checks, and XSS hygiene)
