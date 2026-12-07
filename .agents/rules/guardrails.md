# Mandatory Project Rules & Guardrails (Welcome Georgina & Welcome East Gwillimbury)

These rules apply to **every** turn, edit, build, and release across both repositories:
- **Welcome Georgina:** `C:\Users\robel\WebProjects\welcomegeorgina-redesign` (`https://welcomegeorgina.ca`, Supabase `dtyyptbqbwvwxvtexenr`)
- **Welcome East Gwillimbury:** `C:\Users\robel\WebProjects\welcome-eg` (`https://welcomeeg.ca`, Supabase `cyxomkhydsmttefanalx`)

## Hard Rules (Non-Negotiable)
1. **Never Create Production Files Until Explicitly Told:** Never run `_work/build_production.py` or generate production `.zip` packages until the user explicitly instructs you to build the production files.
2. **Always Increment Production Version Numbers:** Always update production file packages with sequential incremental `VERSION` numbers in `_work/build_production.py` on both repos before building `.zip` packages (currently `3.29`; next build must be `3.30`).
3. **Always Provide Full Windows File Paths:** Always give the complete Windows path (with clickable `file://` link) to every file the user needs to work with (production zips, SQL migrations, backups, configs) so there is never a mistake acting on the wrong website's file.
4. **Security Pentest Cadence:** Run a full security pentest **every two restarts, or sooner if a lot of features have changed and a lot of code has been updated** (covering RLS, RPC privileges, Edge Function JWT/origin/rate-limit checks, secret scanning, and XSS hygiene). Last completed: `2026-12-07` at `v3.29` (`0` Critical / `0` High / `0` Medium).
5. **Strict Dual-Site Feature Parity:** Every feature, fix, guide update, SQL migration, and Edge Function must ship at strict feature parity across both Welcome Georgina and Welcome East Gwillimbury.
6. **Strictly Surgical Edits Only:** Change the minimum code needed to satisfy the user's request—no hallucinations, no unrequested refactors, and no drift.
7. **Locked Header, Footer, Gallery, Forms & Sizing (Explicit Permission Required):**
   - **Header** (`Navbar.jsx`, static headers in `website/shared/config.js`), **Site-Wide Photo Gallery** (`HeroGallery.jsx`), **Footer** (`Footer.jsx`, static footers in `website/shared/config.js`), and **ALL Forms** (`GuidedFormPrimitives.jsx`, `submissionLogic.js`, `ListingSubmissionForm.jsx`, `SchedulePicker.jsx`, `DuplicateWarningModal.jsx`, `AgreementCheckboxes.jsx`, `ClaimBusinessModal.jsx`, `SomethingChangedModal.jsx`, `BugReportModal.jsx`, `Contact.jsx`, `ClaimBenefits.jsx`, `NewsletterSubscribe.jsx`, `website/shared/unified-form.js`, and `website/hamper/apply.html`) are **LOCKED from accidental changes**.
   - **You MUST ask the user for explicit permission before making any future edits to the Header, Footer, or any Form.**
   - Preserve locked sizing (`>= 16px` text & inputs, `>= 44px` touch targets, `19px` desktop top navigation; `site-src/tests/mobile_sizing_lock.test.js` and `site-src/tests/form_lock.test.js` must pass).
   - No automatic scroll-to-top behavior anywhere unless explicitly requested.
8. **Role-Based Admin Sign-In:** Only Super Admins (`cheerfulweb@gmail.com`, `contact@welcomeeg.ca`) use password sign-in on `/staff/login.html`; all other staff roles use Email Magic Link.
9. **End-of-Batch Responsive & Lock QA:** At the end of each group of coding requests, run `site-src/tests/mobile_sizing_lock.test.js`, `site-src/tests/form_lock.test.js`, `site-src/tests/header_footer_lock.test.js`, and the Playwright responsive/navigation/admin/accessibility smoke suite (`PW_TIER=smoke`), review the results, and fix any failures before reporting completion.
10. **Check & Deploy Supabase Updates:** Check for Supabase access and deploy any updated Edge Functions (e.g. `send-email`) and SQL migrations to both Supabase projects (`dtyyptbqbwvwxvtexenr` and `cyxomkhydsmttefanalx`) accordingly.
