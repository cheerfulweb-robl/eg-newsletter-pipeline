# New Conversation Starter Prompt (`v3.24`, `2026-12-06`)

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
   - Latest Build: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_3.24.zip

2. Welcome East Gwillimbury (https://welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_3.24.zip

Hard Rules & Guardrails (Mandatory Every Turn — also saved in .agents/rules/guardrails.md):
1. Never create or build production `.zip` files (`_work/build_production.py`) until explicitly told to build the files.
2. Always update production file packages with sequential incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages (currently at `3.24`; next build must be `3.25`).
3. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
4. Run a security pentest every 2 restarts, or sooner if a lot of features have changed and a lot of code has been updated (last completed 2026-12-03 at v3.15 — 0 Critical / 0 High / 0 Medium).
5. All changes must be strictly surgical — changing the least amount of code that directly affects the requested updates, with zero hallucinations or drift.
6. Header (`Navbar.jsx`, static headers in `website/shared/config.js`), site-wide photo gallery (`HeroGallery.jsx`), Footer (`Footer.jsx`, static footers in `website/shared/config.js`), and ALL Forms are LOCKED — ask explicit permission before making any edits to them.
7. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer, >=44px touch targets, and 19px desktop top menu text (`site-src/tests/mobile_sizing_lock.test.js` and `site-src/tests/form_lock.test.js` must always pass), and keep automatic scroll-to-top removed.
8. Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles use Email Magic Link.

Current State (v3.24, 2026-12-06):
- Both repos are at strict feature parity on `main` with `v3.24` production builds in `_work/`, updated `v3.24` Pre-Build Checklist (`docs/PREBUILD_CHECKLIST.md`), `v3.24` Community Package (`community_package/community_platform_template_2026-12-06_3.24.zip`), and `welcome-newmarket` parity notes (`docs/COMMUNITY_PACKAGE_NEXT_PHASE_ROADMAP.md` & `modularization/welcome-newmarket/`).
- Latest updates (`v3.24` + Storage/Performance fix):
  - **Site Load Performance & Storage Migration (`20270202_event_images_storage_policies.sql`, `ImageUpload.jsx`, `site-src/index.html`):** Migrated all 22 Georgina and 10 EG base64 `image_url` entries to `event-images` Storage (`base64_count = 0`, reducing homepage `vendor_events` REST payload by ~99%), updated `ImageUpload.jsx` to upload compressed WebP files directly to Storage, and removed duplicate GTM `<script>` on Welcome Georgina.
  - **Christmas Lights (`ChristmasLights.jsx`, `maps-submit`, `website/staff/maps.html`, `20270209_community_maps_pending_queue_actions.sql`):** Direct pending queue, pause/delete moderation, All York Region default, and full-width descriptions below map.

Please check `git status` on both repositories and wait for my first task before making changes.
```
