# New Conversation Starter Prompt (`v2.94`, `2026-11-30`)

Copy and paste the prompt below to start your next session in this project:

```text
We are maintaining two sister community portals at strict feature parity on Windows:

1. Welcome Georgina (https://welcomegeorgina.ca)
   - Repo: C:\Users\robel\WebProjects\welcomegeorgina-redesign (GitHub: cheerfulweb-robl/georgina-newsletter-pipeline, branch: main)
   - Supabase project ref: dtyyptbqbwvwxvtexenr
   - Super Admin login: cheerfulweb@gmail.com
   - Build command: python _work/build_production.py -> C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_2.94.zip

2. Welcome East Gwillimbury (https://welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: python _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_2.94.zip

Hard Rules & Guardrails (Mandatory Every Turn):
1. Never create or build production `.zip` files (`_work/build_production.py`) until explicitly told to build the files.
2. Always update production file packages with incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages (currently at `2.94`; next is `2.95`).
3. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
4. All changes must be strictly surgical — changing the least amount of code that directly affects the updates requested, without hallucinations or drifting that cause unexpected code, feature, or function changes.
5. Header (`Navbar.jsx` and static `/staff/*.html` & `/news/*.html` header), site-wide photo gallery (`HeroGallery.jsx`), and footer (`Footer.jsx`) are LOCKED — do not modify them unless explicitly asked.
6. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer, >=44px touch targets, and 19px desktop top menu text (`site-src/tests/mobile_sizing_lock.test.js` must always pass), and run a security pentest every 2 restarts (or sooner if a lot of features have changed and a lot of code has been updated; last completed 2026-11-30 at v2.94).
7. Access rule: Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles (2nd Admin, Content Admin, Viewer) use Email Magic Link.

Current State (v2.94, 2026-11-30):
- Both repos are at parity with `v2.94` production deploy zips (`C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_2.94.zip` and `C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_2.94.zip`), `v2.94` snapshot backups, Beginner's Guides, Knowledge Base, Pre-Build Checklist (`v2.94`), and sanitized community package (`C:\Users\robel\WebProjects\welcomegeorgina-redesign\community_package\community_platform_template_2026-11-30_2.94.zip`) updated.
- Latest updates (`v2.92`–`v2.94`):
  - Header, Email Logos, Admin Queues & Discovery/Home Refinements (`v2.94`): Desktop top menu text increased to `19px`; Welcome Georgina top logo increased by +25%; admin/static top header synced to `Events`, `Dining`, `Sales`, `More ▾`; explicit favicon links added across all 38 static/admin HTML pages; all newsletters and notification emails updated to white-background SVG logos (`welcomegeorgina-TRANS350x70-1.svg` / `welcomeeg.ca-TRANS350x70-1.svg`); `cheerfulweb@gmail.com` excluded from Facebook autoposter emails; dual-site `trigger_newsletter.php` created for StackCP cron; Events, Dining, and Sales admin queues unified to the Dining layout; Discovery page competing lower filter bar removed and `"Find it"` submit button added (full-width under input on mobile); and Home page `"Businesses"` moved to a `"Local Business"` quick-filter pill linking to `/directory` with eyebrow text updated to `"(nn) Local events & listings..."`.
  - Dining Specials Recovery (`v2.93`) & Past-Listing Archiving (`v2.92`): Hoisted `REGULAR_MENU_RE` and `isRegularMenuTitle(t)` to module scope in `Dining.jsx`; archived concluded events, sales, and deals from public feeds while keeping direct permalinks Google-indexable; and added a 10-per-page Past Events Archive for claimed business owners.

Please read C:\Users\robel\WebProjects\welcomegeorgina-redesign\HANDOVER_2026-11-29.md, check `git status` on both repositories, and wait for my first task before making changes.
```
