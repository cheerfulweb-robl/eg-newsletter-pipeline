# New Conversation Starter Prompt (`v3.02`, `2026-12-01`)

Copy and paste the prompt below to start your next session in this project:

```text
We are maintaining two sister community portals at strict feature parity on Windows, with two overarching goals:
(A) Make it effortless for visitors to find local events, dining, sales, and businesses, and
(B) Make updating a business's free page here easier and faster than updating their own website or any other directory.

1. Welcome Georgina (https://welcomegeorgina.ca)
   - Repo: C:\Users\robel\WebProjects\welcomegeorgina-redesign (GitHub: cheerfulweb-robl/georgina-newsletter-pipeline, branch: main)
   - Supabase project ref: dtyyptbqbwvwxvtexenr
   - Super Admin login: cheerfulweb@gmail.com
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_3.02.zip

2. Welcome East Gwillimbury (https://welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_3.02.zip

Hard Rules & Guardrails (Mandatory Every Turn — also saved in .agents/rules/guardrails.md):
1. Never create or build production `.zip` files (`_work/build_production.py`) until explicitly told to build the files.
2. Always update production file packages with incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages (currently at `3.02`; next is `3.03`).
3. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
4. Run a security pentest every 2 restarts, or sooner if a lot of features have changed and a lot of code has been updated (last completed 2026-12-01 at v3.02 — 0 Critical / 0 High / 0 Medium).
5. All changes must be strictly surgical — changing the least amount of code that directly affects the requested updates, with zero hallucinations or drift.
6. Header (`Navbar.jsx` and static `/staff/*.html` & `/news/*.html` header), site-wide photo gallery (`HeroGallery.jsx`), and footer (`Footer.jsx`) are LOCKED — do not modify them unless explicitly asked.
7. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer, >=44px touch targets, and 19px desktop top menu text (`site-src/tests/mobile_sizing_lock.test.js` must always pass), and keep automatic scroll-to-top removed.
8. Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles use Email Magic Link.

Current State (v3.02, 2026-12-01):
- Both repos are at 100% file parity, committed & pushed on `main`, with `v3.02` production deploy zips, `v3.02` snapshot backups + restore instructions, updated Beginner's Guides & Knowledge Base, `v3.02` Pre-Build Checklist, sanitized Community Package (`community_platform_template_2026-12-01_3.02.zip`), and `SECURITY_PENTEST_2026-12-01_v3.02.md`.
- All Supabase SQL migrations through `20270129_unmatched_search_log.sql` (+ `harden_search_query_logs_grants`) AND the `public-extract-media` Edge Function are deployed and verified live on BOTH Supabase projects (via Supabase MCP plugin).
- Latest features (`v2.99`–`v3.02`): Forgiving search (2-edit typos, phonetic folding, filler stripping, local synonyms, weighted ranking, menu indexing, partial fallback) + Zero-Result Rescue (`Did you mean...?` + pre-filled Ask WG/WEG + `Top Unmatched Searches` in `staff/clicks.html`), playful AI Thinking states (no `0 records` flash), Public Snap & Read on Events/Dining/Sales submission forms, Copy/Paste Menu Builder & collapsed `MenuAccordion` in both Staff Businesses and the Free Business Owner Portal (`business/index.html`) + 1-tap Quick Post bar, `ClaimBenefits` live search, single-row mobile Admin bar, Scan Image Replace + Expiry + Custom Default Image fallback, Snap & Read `Create Business` & expirable `Special Hours / Holiday Notice`, and zero automatic scroll-to-top.

Please read C:\Users\robel\WebProjects\welcomegeorgina-redesign\HANDOVER_2026-12-01.md, check `git status` on both repositories, and wait for my first task before making changes.
```
