-- 20270113_categories_notes_redirects_links.sql
-- Category normalization, multi-category support, private admin note locking,
-- deduplication slug redirects, and business-to-listing confidence linking.
-- Safe to re-run (idempotent).

begin;

-- 1. Normalize legacy/duplicate categories in directory_listings & vendor_events
update public.directory_listings
set category = 'Dining & Restaurant'
where lower(trim(coalesce(category, ''))) = 'dining';

update public.directory_listings
set category = 'Health & Wellness'
where lower(trim(coalesce(category, ''))) = 'healthcare & wellness';

update public.directory_listings
set category = 'Retail & Shopping'
where lower(trim(coalesce(category, ''))) = 'retail & shopping area';

update public.directory_listings
set category = 'Local Business Event & Networking'
where lower(trim(coalesce(category, ''))) = 'eventbrite_meetup';

update public.vendor_events
set category = 'business_event'
where lower(trim(coalesce(category, ''))) = 'eventbrite_meetup';

-- 2. Multi-category support (manual admin override; scraper/AI keep single primary category)
alter table public.directory_listings
  add column if not exists secondary_categories text[] not null default '{}';

alter table public.vendor_events
  add column if not exists secondary_categories text[] not null default '{}';

-- 3. Private admin note locking + admin_notes on vendor_events
alter table public.directory_listing_admin_notes
  add column if not exists is_locked boolean not null default false;

alter table public.vendor_events
  add column if not exists admin_notes text,
  add column if not exists admin_notes_locked boolean not null default false;

-- 4. Deduplication redirect support on vendor_events (old_slugs + redirect_to_slug)
alter table public.vendor_events
  add column if not exists old_slugs text[] not null default '{}',
  add column if not exists redirect_to_slug text;

create table if not exists public.listing_redirects (
  old_slug text primary key,
  target_slug text not null,
  target_kind text not null default 'events',
  created_at timestamptz not null default now()
);

alter table public.listing_redirects enable row level security;
drop policy if exists "listing_redirects_public_read" on public.listing_redirects;
create policy "listing_redirects_public_read"
  on public.listing_redirects for select to anon, authenticated using (true);
drop policy if exists "listing_redirects_admin_write" on public.listing_redirects;
create policy "listing_redirects_admin_write"
  on public.listing_redirects for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 5. Business-to-listing linking with confidence score
alter table public.vendor_events
  add column if not exists directory_listing_id uuid references public.directory_listings(id) on delete set null,
  add column if not exists directory_match_confidence integer;

create index if not exists idx_vendor_events_directory_listing_id
  on public.vendor_events (directory_listing_id)
  where directory_listing_id is not null;

commit;
