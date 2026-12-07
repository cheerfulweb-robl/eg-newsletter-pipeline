# Community Package — Next-Phase Feature Roadmap (Large Cities & Regions)

> **Status:** Planned for a future phase (**not** active in the current `v72.24` baseline).  
> **Target Use Case:** Scaling the Community Package beyond small/mid-sized towns (e.g., Georgina, East Gwillimbury) to larger cities and dense commercial corridors (e.g., **Vaughan, North York, Newmarket**).  
> *(Note: Exact `google_place_id` deduplication is already implemented in `v72.24`.)*

---

## 1. Persistent "Ignore / Not a Fit" List (`lead_hunter_ignored_places`)
- **Why:** In larger cities, sweeps surface many businesses that an admin intentionally skips (e.g., corporate offices, PO boxes, or non-consumer B2B warehouses). Without an ignore list, future monthly sweeps will surface those same unchecked businesses again.
- **Next-Phase Change:**
  1. Add a **"Dismiss / Ignore Forever"** action in Lead Hunter's Review Results table.
  2. Store dismissed `place_id`s in `newsletter_settings` (or a dedicated `lead_hunter_ignored_places` table) so future Batch Sweeps automatically set them aside alongside duplicates.

## 2. Chunked / Resumable Batch Sweep (For > 50 Presets)
- **Why:** `website/api/lead_hunter.php` enforces a **60 requests per 10 minutes** rate limit, and `runBatchSweep()` currently runs inside an open browser tab. A large city (e.g., Vaughan or North York with 40+ plazas and 20+ sub-categories) will exceed 60 steps in one sitting.
- **Next-Phase Change:**
  1. Persist sweep progress/cursor (`completed_steps`, `pending_steps`) in `localStorage` / Supabase so a sweep can pause cleanly when approaching the 10-minute rate window and **Resume** later without restarting from step 1.
  2. Optionally move large-city sweeps to a scheduled background Edge Function / GitHub Action that runs in chunks over the week and notifies admins when new Pending Approval leads are ready.

## 3. v3.16 Bug Fixes Required for Modularization / `welcome-newmarket`
When starting `welcome-newmarket` (or refreshing the modularized Community Package template from `v3.15` to `v3.16`), ensure the following 5 fixes are included:
1. **`/staff/businesses.html` — Auto-Fill Missing Descriptions Batch & Error Reporting:**
   - Wrap `admin-extract-listing` calls in a 25s per-item timeout (`invokeWithTimeout`), track `failed` separately from `skipped`, display failure reasons (`Last error` + alert summary), and wrap the batch loop in `try / finally` so **Run Next Batch** always renders.
2. **`/staff/businesses.html` — Top Controls Layout:**
   - Set `.biz-top-controls` to `display: grid; grid-template-columns: 1fr 1fr` (50% / 50% for **View** and **Actions & Tools...**) on desktop and `1fr` (100% / 100%) at `@media (max-width: 1024px)`.
3. **`/staff/sources.html` — One-Time News/Blog Writer, Scan to Read & Image/Gallery Uploads:**
   - Include `#one-time-article-form` with **Scan to Read** (`admin-extract-media`), **Hero Image** + **Multiple Gallery Images** uploads to `press-images`, direct `vendor_events` insert (`category: "local_news"`, `status: "approved"`), `runOneTimeScrape()` with `hint: "news", mode: "listing"`, and single `blacklist-form` listener.
4. **Weekly Advertiser Rollup RPC (`20270204_fix_weekly_advertiser_rollup_is_admin.sql`):**
   - Replace `up.is_admin = true` (column does not exist on `user_profiles`) with `(coalesce(up.active, true) = true and lower(coalesce(up.role, '')) in ('admin', 'super_admin', 'staff'))` in `public.wg_weekly_advertiser_rollup` so `scripts/send_weekly_advertiser_reports.py` does not fail with HTTP 400.
5. **`/staff/businesses.html` — Merge Duplicate Business Listings Modal:**
   - Do not chain `.catch(() => {})` on `sbClient.from(...)` PostgREST builders (use `try { await ... } catch (_) {}`), surface inline errors inside `#merge-biz-fields-wrap`, and call `closeMergeBizModal()` + scroll `#page-alert` into view on success.

---

## 4. v3.17–v3.19 Updates Required for Modularization / `welcome-newmarket`
When starting `welcome-newmarket` (or refreshing the modularized Community Package template from `v3.16` to `v3.19`), ensure these updates are included:
1. **Mobile Business & Dining Detail Layout + Owner Sign-In Placement (`BusinessPanel.jsx`, `BusinessPage.jsx`, `DiningDetails.jsx`):**
   - Reorder the 2-column grid on `< sm` mobile so Description, Special Notice, and Hours appear **above** the photo (preserving 50/50 image-left / details-right on `sm+`).
   - Move `Owner / Editor Sign In` (`/business/index.html`) out of the top bar into the bottom **"Own or manage ...?"** Claim box on both `BusinessPage.jsx` (`page="business"`) and `DiningDetails.jsx` (`page="dining"`).
2. **Multi-Spotlight Display-Count Rotation (`20270205_active_spotlights_rotate.sql`, `Home.jsx`, `/staff/spotlight.html`):**
   - Deploy `wg_active_spotlights()` RPC (`search_path = public, pg_temp`) and rotate evenly by `localStorage` display count + 8s interval when multiple spotlights are scheduled.
   - In `/staff/spotlight.html`, rank listings with active specials first, fix mobile picker row wrapping (`flex: 1 1 220px`), remove the duplicate blocking `window.confirm()` on save, and update Help Guide step 2.
   - Remove the floating lower-left `BUG REPORTS` pill from `/staff/audit.html` (bottom nav `Bugs` opens the modal).
3. **Supabase Egress Prevention (CDN Storage Uploads Only):**
   - Never store base64 `data:image/...` strings in Postgres (`directory_listings` / `vendor_events`). Upload compressed WebP/JPEG blobs to `event-images` Storage with `cacheControl: "31536000"` (`businesses.html`).
4. **Trusted Auto-Approve Permissions & Hybrid Profanity Filter (`20270206`, `20270207`, `profanity-check` Edge Function, `/staff/trusted-publishers.html`):**
   - Per-business `auto_approve_posts` / `auto_approve_status` (`none | granted | suspended | denied`) with checkbox in `businesses.html` and full manager under **Reports & Tools → Trusted Auto-Approve Permissions** (`trusted-publishers.html`, restricted to `admin`/`super_admin`/`second_admin`).
   - Hardened `wg_is_auto_approve_allowed()` (verifies `business_name` matches `directory_listings.name`, requires `is_admin()`, `business_accounts`, or approved `business_claims`) and `wg_vendor_events_guard_insert()` (resets `is_spotlight`, `admin_notes`, `redirect_to_slug`).
   - Hybrid Profanity Filter: `profanity-check` Edge Function (normalized blocklist + AI moderation) + Postgres trigger enforcement. 1st attempt shows a humorous warning with the specific word masked (`2nd & 3rd chars` as `**`, e.g. `s**t`) so the user can edit; 2nd attempt holds as `pending`, increments `profanity_strikes`, and logs to `profanity_incidents`.
5. **Detail-Page Forward Scroll Reset, `/staff/login.html` QA Fixes & Header/Footer Integrity Lock:**
   - Add `DetailScrollReset` in `App.jsx` using `useNavigationType() === 'PUSH'` on detail routes so clicking a listing from a scrolled page opens at `y = 0` while keeping Back (`POP`) scroll restoration.
   - Add `role="tab"` + `aria-selected` on `#tab-magic` / `#tab-password` and `max-width:100%; white-space:normal;` on `.badge-pill` in `/staff/login.html` so Playwright `responsive.spec.ts` + `accessibility.spec.ts` pass 44/44.
   - Add `site-src/tests/header_footer_lock.test.js` (SHA-256 lock on `Navbar.jsx`, `Footer.jsx`, `HeroGallery.jsx`) and Rule 9 in `.agents/rules/guardrails.md` requiring end-of-batch `PW_TIER=smoke` + lock test verification.
   - Update `KnowledgeBase.jsx` and staff Help Guides (`businesses.html`, `admin-approvals.html`, `trusted-publishers.html`) with Trusted Publishers & Profanity Filter documentation.
   - CI/CD workflows added: `deploy_production.yml` (`ftps`), `deploy_supabase.yml` (validates `FN_NAME`), and `responsive-testing.yml` on `push` to `main`.

---

## 5. v3.20–v3.27 + Performance, Storage & Business Workspace Updates Required for Modularization / `welcome-newmarket`
When starting `welcome-newmarket` (or refreshing the modularized Community Package template to `v3.27`), ensure these updates are included:
1. **Direct Supabase Storage Uploads & Zero Base64 in Postgres (`20270202_event_images_storage_policies.sql`, `site-src/src/components/ImageUpload.jsx`):**
   - Apply `20270202_event_images_storage_policies.sql` (`Public read event-images`, `Public can upload event-images submissions` for `submissions/<uuid>.<ext>`, and `Admins can manage event-images`).
   - Use updated `ImageUpload.jsx` so compressed WebP images (`<= 150 KB`) upload directly to `event-images` Storage and save public HTTPS URLs instead of `data:image/...` base64 strings (prevents multi-megabyte `vendor_events` homepage payloads).
2. **Single GTM Loader (`site-src/index.html`):**
   - Ensure Google Tag Manager (`gtm.js`) is loaded only once (remove any duplicate `<script async src="https://www.googletagmanager.com/gtm.js?id=...">` tag alongside the inline GTM snippet).
3. **Christmas Lights / Community Maps Direct Pending Queue & Moderation (`v3.24`, `ChristmasLights.jsx`, `maps-submit/index.ts`, `website/staff/maps.html`, `20270209_community_maps_pending_queue_actions.sql`):**
   - Direct pending-queue submission flow, pause/delete moderation controls, regional default view, and full-width descriptions below the map.
4. **Spotlight Countdown, Knowledge Base & Admin Menu Parity (`v3.20`–`v3.23`):**
   - 30s radial spotlight countdown (`128px` desktop number-only, centered mobile/tablet row), claimed business manager, sitemap IndexNow, 7am FB digest, crawlers pagination + help, footer scroll fix, and Monday/Thursday business sync.
5. **v3.25–v3.27 Business Layout, Full-Page Workspace, 90-Day Default Expiry & Connected Items Hub (`BusinessPanel.jsx`, `unified-form.js`, `MultiSubmission.jsx`, `ListingSubmissionForm.jsx`, `ConnectedBusinessItems.jsx`, `20270210_vendor_events_updated_at.sql`, `_work/build_production.py`):**
   - Business profile keeps 50%/50% for the first two rows (contact/links + photo/About) and places `Current Specials, Events & Offers` full width below the 2-column row on both tablet and desktop (`sm:col-span-2 sm:col-start-1 sm:row-start-2`).
   - `WGUnifiedForm.open()` navigates to the dedicated full-page `/submission?workspace=1` editor (no modal iframe), and Admin duplicate-match cards in `ListingSubmissionForm.jsx` include an **Edit Business** button next to **Open Existing Page**.
   - `ConnectedBusinessItems.jsx` displays all linked menus, dining specials, events, and sales inside the Business Workspace with **Added**, **Updated**, and **Expires** dates plus one-click **Edit / Approve / Pause / Resume / Delete / + Add**.
   - `vendor_events` tracks `updated_at` via trigger (`20270210_vendor_events_updated_at.sql`), and `ListingSubmissionForm.jsx` enforces a mandatory Expiry Date defaulting to **+90 days**.
   - `_work/build_production.py` skips `website/index.html` and `website/assets/` during `git diff` copy so `dist/index.html` is never overwritten by a stale bundle reference.

---

## 6. v3.28–v3.29 Detail Layouts, Dining Pill Merge, 8s Spotlight & Scanner-Safe Magic Links
When updating `welcome-newmarket` (or refreshing `community_platform_template`), ensure these updates are included:
1. **Full-Width Detail Layouts Across Business, Dining, Events & Sales (`DiningDetails.jsx`, `EventDetails.jsx`, `BusinessPanel.jsx`):**
   - Move `Also Available at <Business>` (`otherSpecials`) and `How to Submit a Dining Special or Menu` (`isNoCurrentSpecial`) out of the right 50% column into a full-width row (`sm:col-span-2 sm:col-start-1 sm:row-start-2`) below the 2-column image + info row (`grid gap-3 sm:grid-cols-2`), and align mobile/tablet/desktop grid ordering on `EventDetails.jsx`.
2. **Merged Dining Category Pills (`BusinessPanel.jsx`, `Dining.jsx`, `DiningDetails.jsx`):**
   - Normalize and deduplicate `service_options` so `Eat In` / `Eat-In` / `Dine In` / `Dine-In` merge to **`Dine-In`** and `Take Out` / `Take-Out` / `Takeout` / `Pick-Up` merge to **`Take-Out`** without duplicating pills.
3. **8-Second Spotlight Countdown Timer (`Home.jsx`):**
   - Update `spotlightCountdown` from `30` to `8` seconds with 8 SVG dial ticks spaced every 45°.
4. **Scanner-Safe Two-Step Magic Link & Disposable Email + MX Validation (`send-email/index.ts`, `ConfirmSubmission.jsx`, `App.jsx`, `MySubmissions.jsx`, `PortalLogin.jsx`):**
   - `submission_verify_request` emails a direct link to `/confirm-submission?token=...` plus a 6-digit backup code (`verify_token` stores `<token>:<code6>`). Initial `GET` load does not consume the token; clicking **Confirm & Continue Submission** (`POST`) verifies the listing and generates a fresh `signInUrl` (`magicLinkFor`).
   - `send-email` checks incoming addresses against the `disposable-email-domains` blocklist (cached 24h from jsDelivr with built-in fallback) and `Deno.resolveDns(domain, 'MX')` before sending verification, claim, hamper, newsletter, or OTP sign-in links (`check_email`).
