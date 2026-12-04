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
