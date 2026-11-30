# Community Platform — Pre-Build Setup Checklist (`v2.94`)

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
   - [ ] `favicon.ico`, `1200x630` default OG share image, transparent watermark PNG (`_work/wg-watermark.png`), and site logo
   - [ ] Lead Hunter regional areas & initial Batch Sweep config (`newsletter_settings` key `lead_hunter_sweep_config`) + Google Places API key in `api/lead_hunter_config.php`

---

## Phase 2: Supabase Backend, Migrations & Edge Functions
3. **Supabase Project & Schema**
   - [ ] Create Supabase project (`YOUR_SUPABASE_PROJECT_REF`)
   - [ ] Run `supabase/migrations/000_init_town.sql` in SQL Editor, followed by all newer migrations in chronological order (`20270108`–`20270112` & `20270117` for Community Maps / inline display editing, `20270115_extraction_inbox.sql`, `20270116_gallery_urls.sql`, `20270118_daily_views_gallery_stats_weekly_reports.sql`, `20270119_press_release_reporting.sql`, `20270120_publish_reporting_press_release.sql`, `20270121_business_owner_profile_edits.sql`, `20270122_staff_roles_and_super_admin.sql`, and `20270123_weekly_business_sync.sql`)
   - [ ] Configure Auth Site URL (`https://yourdomain.ca`) and Redirect URLs (`https://yourdomain.ca/business/`)
   - [ ] Create initial Super Admin user in Supabase Auth and promote in `user_profiles` (`role = 'super_admin'`; only Super Admins use password sign-in on `/staff/login.html` while 2nd Admin, Content Admin, and Viewer roles use Email Magic Link)
4. **Edge Function Secrets & Deployment**
   - [ ] Set secrets in Supabase Dashboard → **Edge Functions → Secrets**:
     - `ANTHROPIC_API_KEY` (AI URL extraction, Pressroom AI writer, Snap & Read OCR)
     - `BREVO_API_KEY` (transactional & newsletter emails)
     - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ADMIN_ALERT_EMAIL`
     - `TURNSTILE_SECRET_KEY` (Cloudflare Turnstile verification on public submissions & maps)
     - `CM_HASH_SALT` (unique random salt per site for Community Maps privacy hashing)
   - [ ] Deploy Edge Functions:
     - `admin-extract-listing`, `admin-extract-media`, `admin-press-release`, `send-email`, `discovery-reply`
     - With `--no-verify-jwt`: `stripe-webhook`, `discovery-chat`, `discovery-lead`, `maps-submit`, `maps-admin`

---

## Phase 3: Stripe, Frontend Config & Build
5. **Stripe Self-Serve Advertising**
   - [ ] Create Stripe Payment Links (Quick Search Sponsored, Photo Gallery Ads, Newsletter Sponsored Ads) with redirect to `https://yourdomain.ca/advertise?checkout=success`
   - [ ] Update `site-src/src/config/stripeLinks.js` and register `stripe-webhook` in Stripe Dashboard
6. **Frontend & Static Config**
   - [ ] Copy `site-src/.env.example` → `site-src/.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEFAULT_MUNICIPALITY`, `VITE_OPENWEATHER_API_KEY`, `VITE_TURNSTILE_SITE_KEY`)
   - [ ] Update `website/shared/config.js`, `website/staff/assets/config.js`, `website/news/assets/config.js`, and `website/api/page_meta.php` (keep `WG_STAFF_MENU` & `staffMenu.js` in parity)
   - [ ] Verify locked `>= 16px` minimum font size and `>= 44px` touch targets in `site-src/src/index.css`, `website/staff/assets/styles.css`, and `site-src/tests/mobile_sizing_lock.test.js`
7. **Build & Verify**
   - [ ] Never run `_work/build_production.py` or build production `.zip` packages until explicitly instructed to build the files
   - [ ] Increment `VERSION` in `_work/build_production.py` before every production `.zip` build, and always reference full Windows paths when working across multiple sites
   - [ ] Verify `.htaccess` sets `Cache-Control: no-cache, no-store, must-revalidate` on `index.html` and bump `?v=` on static HTML `styles.css` / `config.js` links when header/admin bar styles change
   - [ ] Run `cd site-src && pnpm install --frozen-lockfile && npx vitest run`
   - [ ] Run `python _work/build_production.py` and upload the generated `.zip` to `public_html/`

---

## Phase 4: GitHub Actions Automation & Security
8. **GitHub Secrets**
   - [ ] `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `SUPABASE_DB_URL` (used by `weekly_business_sync.yml` Monday morning directory business dining/events/sales sync and `backup_database.yml`)
   - [ ] `BREVO_API_KEY`, `TEST_RECIPIENT` (used by newsletters, alerts, and `weekly_advertiser_report.yml` Tue–Mon weekly + 1st-of-month advertiser reports)
   - [ ] `FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN` (never-expiring Page token)
   - [ ] `SUBMISSION_IMAP_HOST`, `SUBMISSION_IMAP_PORT` (`993`), `SUBMISSION_IMAP_USER`, `SUBMISSION_IMAP_PASSWORD`, `ADMIN_ALERT_EMAIL` (for `poll_submissions.yml` 15-min IMAP poller + Brevo alerts)
9. **Security, Responsive QA & Backups**
   - [ ] Verify `backup_database.yml` runs cleanly
   - [ ] Run Playwright responsive & accessibility smoke suite (`npm run test:smoke`) and verify `responsive-testing.yml` CI passes
   - [ ] Run full security pentest audit (mandatory every 2 restarts or after major feature/Edge Function/SQL changes)
