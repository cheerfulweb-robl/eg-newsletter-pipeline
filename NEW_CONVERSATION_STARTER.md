# New Conversation Starter Prompt (`v2.92`, `2026-11-29`)

Copy and paste the prompt below to start your next session in this project:

```text
We are maintaining two sister community portals at strict feature parity on Windows:

1. Welcome Georgina (https://welcomegeorgina.ca)
   - Repo: C:\Users\robel\WebProjects\welcomegeorgina-redesign (GitHub: cheerfulweb-robl/georgina-newsletter-pipeline, branch: main)
   - Supabase project ref: dtyyptbqbwvwxvtexenr
   - Super Admin login: cheerfulweb@gmail.com
   - Build command: python _work/build_production.py -> C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_2.92.zip

2. Welcome East Gwillimbury (https://welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: python _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_2.92.zip

Hard Rules & Guardrails (Mandatory Every Turn):
1. Do NOT create or build production `.zip` files (`_work/build_production.py`) until explicitly requested.
2. All changes must be strictly surgical — changing the least amount of code that directly affects the updates requested, without hallucinations or drifting that cause unexpected code, feature, or function changes.
3. Always update production file packages with incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages (currently at `2.92`; next is `2.93`).
4. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
5. Header (`Navbar.jsx` and static `/staff/*.html` & `/news/*.html` header), site-wide photo gallery (`HeroGallery.jsx`), and footer (`Footer.jsx`) are LOCKED — do not modify them unless explicitly asked.
6. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer and >=44px touch targets (`site-src/tests/mobile_sizing_lock.test.js` must always pass), and run a security pentest every 2 restarts (or sooner if a lot of features have changed and a lot of code has been updated; last completed 2026-11-29 at v2.88).
7. Access rule: Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles (2nd Admin, Content Admin, Viewer) use Email Magic Link.

Current State (v2.92, 2026-11-29):
- Both repos are at parity on `main`, pushed to GitHub, with `v2.92` production deploy zips (`C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_2.92.zip` and `C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_2.92.zip`), `v2.92` snapshot backups, Beginner's Guides, Knowledge Base, Pre-Build Checklist (`v2.92`), and sanitized community package (`C:\Users\robel\WebProjects\welcomegeorgina-redesign\community_package\community_platform_template_2026-11-29_2.92.zip`) updated.
- Latest updates (`v2.91`–`v2.92`):
  - Past Events, Sales & Deals Archiving (`v2.92`): Concluded events, sales, and deals are hidden from all public calendars, feeds, directory counts, search suggestions, and public business panels (only News remains publicly browseable in past archives), while direct permalink URLs (`/events/:slug`, `/sales/:slug`) remain archived with Schema.org JSON-LD and an Archived Listing banner so Google can still find and index them.
  - Claimed Business Past Events Archive (`v2.92`): Claimed business owners signed into `/my-submissions`, `/businesses/:slug`, or `/business/index.html` see all current and previous events, dining specials, and sales posted for their business by Admin, Crawler, or their account, paginated at 10 listings per page (`PAGE_SIZE = 10`).
  - Admin Header Parity, Beginner's Guides Above Footer & Cache Busting (`v2.92`): Normalized all static HTML asset links to `?v=73.1` with fallback CSS in `website/shared/config.js`, enforced `Cache-Control: no-cache, no-store, must-revalidate` on `.html|.php|.css|.js` outside `/assets/`, and moved all Beginner's Guides to `#beginners-guides` directly above the footer with a clickable auto-scroll bookmark pill at their original top position.

Please read C:\Users\robel\WebProjects\welcomegeorgina-redesign\HANDOVER_2026-11-29.md, check `git status` on both repositories, and wait for my first task before making changes.
```
