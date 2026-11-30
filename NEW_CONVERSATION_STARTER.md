# New Conversation Starter Prompt (`v2.88`, `2026-11-29`)

Copy and paste the prompt below to start your next session in this project:

```text
We are maintaining two sister community portals at strict feature parity on Windows:

1. Welcome Georgina (welcomegeorgina.ca)
   - Repo: C:\Users\robel\WebProjects\welcomegeorgina-redesign (GitHub: cheerfulweb-robl/georgina-newsletter-pipeline, branch: main)
   - Supabase project ref: dtyyptbqbwvwxvtexenr
   - Super Admin login: cheerfulweb@gmail.com
   - Build command: python _work/build_production.py -> C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_<VERSION>.zip

2. Welcome East Gwillimbury (welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: python _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip

Hard Rules & Guardrails (Mandatory Every Turn):
1. Always update production file packages with incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages.
2. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
3. Header (`Navbar.jsx`), site-wide photo gallery (`HeroGallery.jsx`), and footer (`Footer.jsx`) are LOCKED — do not modify them unless explicitly asked.
4. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer and >=44px touch targets, and run a security pentest every 2 restarts (or sooner if a lot of features have changed and a lot of code has been updated; last completed 2026-11-29 at v2.88).
5. Access rule: Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles (2nd Admin, Content Admin, Viewer) use Email Magic Link.
6. Do NOT create or build production `.zip` files (`_work/build_production.py`) until explicitly requested.
7. All changes must be strictly surgical — changing the least amount of code that directly affects the updates requested, without hallucinations or drifting that cause unexpected code, feature, or function changes.

Current State (v2.88, 2026-11-29):
- Both repos are at parity on `main`, pushed to GitHub, with `v2.88` production deploy zips (`C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_2.88.zip` and `C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_2.88.zip`), `v2.88` snapshot backups, Beginner's Guides, Knowledge Base, Pre-Build Checklist (`v2.88`), and sanitized community package (`C:\Users\robel\WebProjects\welcomegeorgina-redesign\community_package\community_platform_template_2026-11-29_2.88.zip`) updated.
- Latest updates (`v2.61`–`v2.88`):
  - Staff roles & Super Admin SQL (`20270122_staff_roles_and_super_admin.sql`) + `send-email` Edge Function deployed on both projects; Beginner's Guides open in a 22px/18px popup modal via top-right magnifier icon across `/staff/*.html`; `staff/gallery.html` opens newly uploaded photo cards directly under the upload area.
  - Weekly Business Sync & Classifier (`20270123_weekly_business_sync.sql`, `scripts/weekly_business_sync.py`, `.github/workflows/weekly_business_sync.yml`, and "Sync Dining / Events / Sales" + "Auto-Fill Missing Descriptions" batch runners in `website/staff/businesses.html`).
  - Breadcrumb hierarchy & cross-route redirects (`Home > Dining|Events|Sales > Business Name > Special Offer/Title` on detail pages; `Home > Dining|Businesses > Business Name` on `/businesses/:slug`).
  - Dining special consolidation & directory fallbacks (`v2.86`–`v2.88`): `/dining` sorts restaurants with `★ Special Offer` first and groups all active specials onto each card; `DiningDetails.jsx` displays all other active specials for the restaurant inside the top card right under the description, suppresses duplicate dining specials in `<BusinessPanel>` at the bottom, and falls back to `directory_listings` for phone, community, address, photo, and external website; `BusinessPanel.jsx` on `/businesses/:slug` places `Current Specials, Events & Offers` at the top with full special descriptions and removes the duplicate `ABOUT THE BUSINESS` title block.

Please read C:\Users\robel\WebProjects\welcomegeorgina-redesign\HANDOVER_2026-11-29.md and wait for my first task before making changes.
```
