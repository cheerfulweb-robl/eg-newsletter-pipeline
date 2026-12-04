# New Conversation Starter Prompt (`v3.16`, `2026-12-03`)

Copy and paste the prompt below to start your next session in this project:

```text
Action for me first: I will log into the appropriate GitHub (`cheerfulweb-robl`) and Supabase (`dtyyptbqbwvwxvtexenr` and `cyxomkhydsmttefanalx`) accounts for you to use.

We are maintaining two sister community portals at strict feature parity on Windows, keeping our holistic goal and simplicity forefront:
(A) Make it effortless for visitors to find local events, dining, sales, and businesses, and
(B) Make updating a business's free page here easier and faster than updating their own website or any other directory.

1. Welcome Georgina (https://welcomegeorgina.ca)
   - Repo: C:\Users\robel\WebProjects\welcomegeorgina-redesign (GitHub: cheerfulweb-robl/georgina-newsletter-pipeline, branch: main)
   - Supabase project ref: dtyyptbqbwvwxvtexenr
   - Super Admin login: cheerfulweb@gmail.com
   - SQL migrations folder: C:\Users\robel\WebProjects\welcomegeorgina-redesign\supabase\migrations\SQL Fixes\
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_3.16.zip
   - Latest Snapshot Backup: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\backups\WelcomeGeorgina_Snapshot_2026-12-03_v3.16.zip

2. Welcome East Gwillimbury (https://welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_3.16.zip
   - Latest Snapshot Backup: C:\Users\robel\WebProjects\welcome-eg\_work\backups\WelcomeEG_Snapshot_2026-12-03_v3.16.zip

Hard Rules & Guardrails (Mandatory Every Turn — also saved in .agents/rules/guardrails.md):
1. Never create or build production `.zip` files (`_work/build_production.py`) until explicitly told to build the files.
2. Always update production file packages with sequential incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages (currently at `3.16`; next build must be `3.17`).
3. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
4. Run a security pentest every 2 restarts, or sooner if a lot of features have changed and a lot of code has been updated (last completed 2026-12-03 at v3.15 — 0 Critical / 0 High / 0 Medium; next restart is 1 of 2).
5. All changes must be strictly surgical — changing the least amount of code that directly affects the requested updates, with zero hallucinations or drift.
6. Header (`Navbar.jsx`, static headers in `website/shared/config.js`), site-wide photo gallery (`HeroGallery.jsx`), Footer (`Footer.jsx`, static footers in `website/shared/config.js`), and ALL Forms are LOCKED — ask explicit permission before making any edits to them.
7. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer, >=44px touch targets, and 19px desktop top menu text (`site-src/tests/mobile_sizing_lock.test.js` and `site-src/tests/form_lock.test.js` must always pass), and keep automatic scroll-to-top removed.
8. Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles use Email Magic Link.

Current State (v3.16, 2026-12-03):
- Both repos are at strict feature parity with `v3.16` production deploy zips, `v3.16` snapshot backups + restore instructions (`How to Restore.txt` + `RESTORE_RUNBOOK.md`), and `v3.16` bug fix parity notes in `docs/COMMUNITY_PACKAGE_NEXT_PHASE_ROADMAP.md` for `welcome-newmarket`.
- `20270204_fix_weekly_advertiser_rollup_is_admin.sql` has been applied to both Supabase projects (`dtyyptbqbwvwxvtexenr` and `cyxomkhydsmttefanalx`).
- Pending manual Supabase actions (if not yet applied):
  - Run `20270203_facebook_post_blasts.sql` in Supabase SQL Editor on both projects.
  - Deploy updated `admin-extract-listing` Edge Function to both Supabase projects.
- Latest updates (`v3.16`):
  - **Business Directory Editor (`website/staff/businesses.html`):** Auto-fill 25s per-item timeout, `failed` vs `skipped` error reporting, guaranteed **Run Next Batch** button via `try/finally`, 50%/50% desktop top controls (100% tablet/mobile), and fixed Merge Duplicate Business Listings modal (removed invalid `.catch()` on PostgREST builders, added inline errors, auto-closes modal & scrolls completion alert into view).
  - **Newsroom & RSS Sources (`website/staff/sources.html`):** Added **Publish One-Time News or Blog Article** form with **Scan to Read** (`admin-extract-media`), **Hero Image** + **Multiple Gallery Images** uploads to `press-images`, `runOneTimeScrape()` `hint: "news"`, and removed duplicate `blacklist-form` submit listeners.
  - **Weekly Advertiser Reports (`20270204_fix_weekly_advertiser_rollup_is_admin.sql`):** Fixed `wg_weekly_advertiser_rollup` HTTP 400 (`column up.is_admin does not exist`) on both Supabase projects.

Please check `git status` on both repositories and wait for my first task before making changes.
```
