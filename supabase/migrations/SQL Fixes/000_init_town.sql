-- 000_init_town.sql
-- Unified, idempotent Supabase bootstrap for any Welcome Community Platform town.
-- Consolidates core tables, 20270104-20270107 features, storage buckets, and service_role/authenticated/anon GRANTs.
-- Safe to run on a fresh project or re-run on an existing project.

begin;

create extension if not exists pgcrypto;

-- 1. Core Auth / Role Helpers
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'member',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = auth.uid()
      and p.active = true
      and lower(coalesce(p.role, '')) in ('admin', 'super_admin', 'editor')
  );
$$;

create or replace function public.wg_block_viewer_writes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.user_profiles p
    where p.id = auth.uid() and lower(coalesce(p.role, '')) = 'viewer'
  ) then
    raise exception 'Read-only viewer role cannot modify records';
  end if;
  return coalesce(new, old);
end;
$$;

-- 2. Directory Listings, Admin Notes & Scrape Sources (Lead Hunter)
create table if not exists public.directory_listings (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  old_slugs text[] default '{}',
  name text not null,
  category text,
  community text,
  location text,
  phone text,
  link text,
  image_url text,
  notes text,
  status text not null default 'pending',
  listing_type text default 'business',
  source text default 'curated',
  google_place_id text,
  claimed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.directory_listings
  add column if not exists google_place_id text,
  add column if not exists old_slugs text[] default '{}',
  add column if not exists listing_type text default 'business',
  add column if not exists source text default 'curated';

create unique index if not exists idx_directory_listings_google_place_id
  on public.directory_listings (google_place_id)
  where google_place_id is not null;

create index if not exists idx_directory_listings_discovery
  on public.directory_listings (status, community);

create table if not exists public.directory_listing_admin_notes (
  business_id uuid primary key references public.directory_listings(id) on delete cascade,
  notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.vendor_scrape_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null unique,
  category text default 'community_events',
  community text,
  active boolean not null default true,
  last_scraped_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Vendor Events / Deals / Dining / News
create table if not exists public.vendor_events (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null,
  business_name text,
  submitter_email text,
  category text default 'community_events',
  sale_category text,
  community text,
  location text,
  link text,
  image_url text,
  price_text text,
  contact_phone text,
  event_date_label text,
  event_start_date date,
  expires_after date,
  date_type text default 'single',
  recurrence_rule text,
  summary text,
  status text not null default 'pending',
  data_confidence integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vendor_events_discovery
  on public.vendor_events (status, event_start_date, expires_after);

-- 4. Home Gallery & Advertising
create table if not exists public.home_gallery (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  thumb_url text not null,
  hover_text text,
  sponsor_name text,
  link_url text,
  link_label text,
  starts_at timestamptz,
  ends_at timestamptz,
  is_sponsored boolean not null default false,
  is_complimentary boolean not null default false,
  highlight boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 100,
  clicks integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

-- 5. Facebook Page Autoposter Log
create table if not exists public.facebook_post_log (
  id uuid primary key default gen_random_uuid(),
  source_table text not null,
  source_id text not null,
  slot text not null check (slot in ('morning', 'midday', 'afternoon', 'manual')),
  fb_post_id text,
  target_url text not null,
  caption text,
  posted_at timestamptz not null default now()
);

create index if not exists idx_facebook_post_log_source
  on public.facebook_post_log (source_table, source_id, posted_at desc);

create index if not exists idx_facebook_post_log_posted_at
  on public.facebook_post_log (posted_at desc);

-- 6. Ask Discovery Assistant (Leads, Conversations & Rate Limits)
create table if not exists public.discovery_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  message text,
  intent text,
  community text,
  source_page text,
  status text not null default 'new' check (status in ('new', 'replied', 'contacted', 'archived')),
  admin_reply text,
  replied_at timestamptz,
  replied_by text
);

create table if not exists public.discovery_conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  session_key text unique not null,
  intent text,
  community text,
  source_page text,
  messages jsonb not null default '[]'::jsonb,
  lead_id uuid references public.discovery_leads(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'replied', 'archived')),
  admin_notes text,
  replied_at timestamptz
);

alter table public.discovery_leads
  add column if not exists conversation_id uuid references public.discovery_conversations(id) on delete set null;

create index if not exists idx_discovery_conversations_status_updated
  on public.discovery_conversations (status, updated_at desc);

-- 7. Row-Level Security Defaults
alter table public.user_profiles enable row level security;
alter table public.directory_listings enable row level security;
alter table public.directory_listing_admin_notes enable row level security;
alter table public.vendor_scrape_sources enable row level security;
alter table public.vendor_events enable row level security;
alter table public.home_gallery enable row level security;
alter table public.stripe_webhook_events enable row level security;
alter table public.facebook_post_log enable row level security;
alter table public.discovery_leads enable row level security;
alter table public.discovery_conversations enable row level security;

drop policy if exists "directory_listings_public_read" on public.directory_listings;
create policy "directory_listings_public_read"
  on public.directory_listings for select to anon, authenticated
  using (status = 'approved' or public.is_admin());

drop policy if exists "directory_listings_admin_write" on public.directory_listings;
create policy "directory_listings_admin_write"
  on public.directory_listings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "directory_listing_admin_notes_admin_all" on public.directory_listing_admin_notes;
create policy "directory_listing_admin_notes_admin_all"
  on public.directory_listing_admin_notes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vendor_scrape_sources_admin_all" on public.vendor_scrape_sources;
create policy "vendor_scrape_sources_admin_all"
  on public.vendor_scrape_sources for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "facebook_post_log_admin_read" on public.facebook_post_log;
create policy "facebook_post_log_admin_read"
  on public.facebook_post_log for select to authenticated
  using (public.is_admin());

drop policy if exists "discovery_conversations_admin_all" on public.discovery_conversations;
create policy "discovery_conversations_admin_all"
  on public.discovery_conversations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 8. Storage Buckets (event-images for scraper enrichment, press-images, hamper-proofs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('event-images', 'event-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('press-images', 'press-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 9. Explicit Schema & Role GRANTs (prevents 403 permission denied on new town projects)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke all on public.stripe_webhook_events from anon, authenticated;
revoke all on public.facebook_post_log from anon;
revoke insert, update, delete on public.facebook_post_log from authenticated;
revoke all on public.discovery_leads from anon;
revoke all on public.discovery_conversations from anon;
revoke all on public.directory_listing_admin_notes from anon;

-- Preserve column-level contact privacy (hide submitter_email, submitter_phone, etc.)
revoke select on public.vendor_events from anon, authenticated;
grant select (id, slug, old_slugs, title, business_name, category, community, contact_phone, created_at, date_type,
              event_date_label, event_start_date, expires_after, image_url, is_featured, latitude, longitude, link,
              location, price_text, recurrence_rule, save_count, status, summary, view_count, service_options, sale_category)
    on public.vendor_events to anon, authenticated;

revoke select on public.vendor_scrape_sources from anon, authenticated;
grant select (id, business_name, scrape_url, default_location, status, created_at, last_scraped_at)
    on public.vendor_scrape_sources to anon, authenticated;

commit;
