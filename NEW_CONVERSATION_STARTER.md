# New Conversation Starter Prompt (`v3.11`, `2026-12-02`)

Copy and paste the prompt below to start your next session in this project:

```text
We are maintaining two sister community portals at strict feature parity on Windows, keeping our holistic goal and simplicity forefront:
(A) Make it effortless for visitors to find local events, dining, sales, and businesses, and
(B) Make updating a business's free page here easier and faster than updating their own website or any other directory.

1. Welcome Georgina (https://welcomegeorgina.ca)
   - Repo: C:\Users\robel\WebProjects\welcomegeorgina-redesign (GitHub: cheerfulweb-robl/georgina-newsletter-pipeline, branch: main)
   - Supabase project ref: dtyyptbqbwvwxvtexenr
   - Super Admin login: cheerfulweb@gmail.com
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcomegeorgina-redesign\_work\production_welcomegeorgina_version_3.11.zip

2. Welcome East Gwillimbury (https://welcomeeg.ca)
   - Repo: C:\Users\robel\WebProjects\welcome-eg (GitHub: cheerfulweb-robl/eg-newsletter-pipeline, branch: main)
   - Supabase project ref: cyxomkhydsmttefanalx
   - Super Admin login: contact@welcomeeg.ca (plus cheerfulweb@gmail.com)
   - SQL migrations folder: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\
   - Build command: py _work/build_production.py -> C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_<VERSION>.zip
   - Latest Build: C:\Users\robel\WebProjects\welcome-eg\_work\production_welcomeeg_version_3.11.zip

Hard Rules & Guardrails (Mandatory Every Turn — also saved in .agents/rules/guardrails.md):
1. Never create or build production `.zip` files (`_work/build_production.py`) until explicitly told to build the files.
2. Always update production file packages with sequential incremental VERSION numbers in `_work/build_production.py` before building `.zip` packages (currently at `3.11`; next build must be `3.12`).
3. Always provide the full Windows path to any file I need to work with (SQL files, production zips, backups, configs) so I do not make a mistake acting with files across the two websites.
4. Run a security pentest every 2 restarts, or sooner if a lot of features have changed and a lot of code has been updated (last completed 2026-12-02 at v3.11 — 0 Critical / 0 High / 0 Medium).
5. All changes must be strictly surgical — changing the least amount of code that directly affects the requested updates, with zero hallucinations or drift.
6. Header (`Navbar.jsx`, static headers in `website/shared/config.js`), site-wide photo gallery (`HeroGallery.jsx`), Footer (`Footer.jsx`, static footers in `website/shared/config.js`), and ALL Forms are LOCKED — ask explicit permission before making any edits to them.
7. Keep both sites at strict feature parity, preserve locked >=16px text/inputs/footer, >=44px touch targets, and 19px desktop top menu text (`site-src/tests/mobile_sizing_lock.test.js` and `site-src/tests/form_lock.test.js` must always pass), and keep automatic scroll-to-top removed.
8. Only Super Admins use password sign-in (`/staff/login.html`); all other admin/staff roles use Email Magic Link.

Current State (v3.11, 2026-12-02):
- Both repos are at strict feature parity with `v3.11` production deploy zips, `v3.11` snapshot backups + restore instructions (`How to Restore.txt` + `RESTORE_RUNBOOK.md`), updated Beginner's Guides & Knowledge Base, `v3.11` Pre-Build Checklist, sanitized Community Package (`community_platform_template_2026-12-02_3.11.zip`), and `SECURITY_PENTEST_2026-12-02_v3.11.md`.
- Pending manual SQL migration (if not yet applied): `20270201_community_maps_owner_magic_edit.sql`.
- Latest updates (`v3.05`–`v3.11`):
  - `website/staff/businesses.html`: Actions & Tools dropdown moved to the right of View: All Businesses on desktop and full-width (`100%`) across all dropdowns on tablet/mobile; `18px` business row text; Auto-Fill Missing Descriptions live progress bar with Stop + next steps + auto-dismiss when review queue empties; `🔍 Review Description` modal (Edit, Approve & Publish, Save as Draft, Reject/Clear).
  - `website/shared/config.js` & `website/staff/assets/styles.css`: Entire Beginner's Guide / Help row is clickable (not just the magnifying glass).
  - `site-src/src/components/MenuAccordion.jsx`: Collapsible menu accordions with Expand/Collapse All + Show full menu preview toggle.

Please check `git status` on both repositories and wait for my first task before making changes.
```
