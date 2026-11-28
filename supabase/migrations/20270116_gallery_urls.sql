-- 20270116_gallery_urls.sql
-- Multi-image gallery support (up to 6 images) on directory_listings and vendor_events.
-- Safe to re-run (idempotent).

begin;

alter table public.directory_listings
  add column if not exists gallery_urls jsonb default '[]'::jsonb;

alter table public.vendor_events
  add column if not exists gallery_urls jsonb default '[]'::jsonb;

commit;
