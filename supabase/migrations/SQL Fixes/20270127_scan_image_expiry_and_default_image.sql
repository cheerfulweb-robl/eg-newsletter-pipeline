-- ============================================================================
-- Welcome East Gwillimbury — Scan Image Expiry & Business Custom Default Image
-- File: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\20270127_scan_image_expiry_and_default_image.sql
-- Safe to re-run (idempotent).
-- ============================================================================

-- 1. Business custom default image + optional expiry date for temporary/scan images
alter table public.directory_listings
    add column if not exists default_image_url text,
    add column if not exists image_expires_at date;

-- 2. Listing (event / dining / sale) optional expiry date for temporary/scan images
alter table public.vendor_events
    add column if not exists image_expires_at date;

-- 3. Preserve every business's current saved photo as its Custom Default Image (one-time backfill)
update public.directory_listings
   set default_image_url = image_url
 where default_image_url is null
   and image_url is not null
   and btrim(image_url) <> '';

-- 4. Grant public read access on the new non-PII image columns (matches column-level grants)
grant select (default_image_url, image_expires_at) on public.directory_listings to anon, authenticated;
grant select (image_expires_at) on public.vendor_events to anon, authenticated;

notify pgrst, 'reload schema';
