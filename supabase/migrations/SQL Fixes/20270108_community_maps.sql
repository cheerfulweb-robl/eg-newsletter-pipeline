-- 20270108_community_maps.sql
-- Bite 1: Welcome Community Maps (York Region Lights 2026 + reusable for Garage Sales, etc.)
-- Safe to re-run (idempotent). Run in the Georgina Supabase SQL Editor (dtyyptbqbwvwxvtexenr).

begin;

-- 1. Private schema (never exposed wholesale via PostgREST)
create schema if not exists community_maps;
revoke all on schema community_maps from public, anon, authenticated;
grant usage on schema community_maps to service_role;

-- 2. Lookup & configuration tables
create table if not exists community_maps.map_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text not null,
  feature_config jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists community_maps.seasons (
  id uuid primary key default gen_random_uuid(),
  map_type_id uuid not null references community_maps.map_types(id) on delete cascade,
  slug text not null,
  label text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (map_type_id, slug)
);

create table if not exists community_maps.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  municipality text not null,
  region text not null default 'York Region',
  center_lat double precision not null,
  center_lng double precision not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Locations, contributors, submissions & consents (private)
create table if not exists community_maps.locations (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references community_maps.communities(id) on delete restrict,
  normalized_address text not null,
  private_address text not null,
  street_name text,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  location_kind text not null default 'residential' check (location_kind in ('residential', 'street', 'public_attraction', 'business')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (normalized_address, community_id)
);

create table if not exists community_maps.contributors (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  email_hash text not null unique,
  trust_level int not null default 0,
  status text not null default 'active' check (status in ('active', 'restricted', 'blocked')),
  created_at timestamptz not null default now()
);

create table if not exists community_maps.submissions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references community_maps.locations(id) on delete cascade,
  season_id uuid not null references community_maps.seasons(id) on delete cascade,
  contributor_id uuid references community_maps.contributors(id) on delete set null,
  source_site_id text not null default 'welcomegeorgina.ca',
  nomination_kind text not null check (nomination_kind in ('homeowner', 'community', 'street', 'business')),
  status text not null default 'pending_email'
    check (status in ('draft', 'pending_email', 'pending_review', 'pending_consent', 'approved', 'rejected', 'hidden', 'archived')),
  title text not null,
  description text not null default '',
  features jsonb not null default '[]'::jsonb,
  viewing_hours text,
  evidence jsonb not null default '{}'::jsonb,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists community_maps.consents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references community_maps.submissions(id) on delete cascade,
  scope text not null check (scope in ('exact_address', 'street_only', 'photos')),
  method text not null check (method in ('homeowner_opt_in', 'email_token', 'admin_verified')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  private_evidence jsonb not null default '{}'::jsonb
);

-- 4. Public displays & photos
create table if not exists community_maps.displays (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references community_maps.locations(id) on delete cascade,
  season_id uuid not null references community_maps.seasons(id) on delete cascade,
  submission_id uuid not null references community_maps.submissions(id) on delete restrict,
  slug text not null unique,
  public_precision text not null default 'street' check (public_precision in ('exact', 'street', 'area')),
  public_address_label text not null,
  public_lat double precision not null,
  public_lon double precision not null,
  title text not null,
  description text not null default '',
  features jsonb not null default '[]'::jsonb,
  viewing_hours text,
  status text not null default 'approved' check (status in ('approved', 'hidden', 'archived')),
  last_confirmed_at timestamptz not null default now(),
  confirm_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (location_id, season_id)
);

create table if not exists community_maps.photos (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references community_maps.submissions(id) on delete cascade,
  display_id uuid references community_maps.displays(id) on delete set null,
  private_key text not null,
  public_url text,
  sha256 text not null,
  perceptual_hash text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'removed')),
  alt_text text not null default '',
  created_at timestamptz not null default now()
);

-- 5. Community engagement, clustering, tours, sponsors & moderation
create table if not exists community_maps.neighbourhoods (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references community_maps.communities(id) on delete restrict,
  season_id uuid not null references community_maps.seasons(id) on delete cascade,
  slug text not null unique,
  label text not null,
  tier text not null default 'festive_street' check (tier in ('festive_street', 'hotspot', 'neighbourhood', 'destination')),
  entry_lat double precision,
  entry_lon double precision,
  safety_notes text,
  status text not null default 'approved' check (status in ('pending', 'approved', 'hidden')),
  last_confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists community_maps.neighbourhood_members (
  neighbourhood_id uuid not null references community_maps.neighbourhoods(id) on delete cascade,
  display_id uuid not null references community_maps.displays(id) on delete cascade,
  primary key (neighbourhood_id, display_id)
);

create table if not exists community_maps.votes (
  id uuid primary key default gen_random_uuid(),
  display_id uuid references community_maps.displays(id) on delete cascade,
  neighbourhood_id uuid references community_maps.neighbourhoods(id) on delete cascade,
  voter_key_hash text not null,
  season_id uuid not null references community_maps.seasons(id) on delete cascade,
  category text not null,
  created_at timestamptz not null default now(),
  check ((display_id is not null) or (neighbourhood_id is not null))
);
create unique index if not exists idx_cm_votes_display_unique
  on community_maps.votes (voter_key_hash, display_id, category, season_id)
  where display_id is not null;

create table if not exists community_maps.verifications (
  id uuid primary key default gen_random_uuid(),
  display_id uuid not null references community_maps.displays(id) on delete cascade,
  verifier_key_hash text not null,
  outcome text not null check (outcome in ('still_decorated', 'not_decorated', 'wrong_location')),
  verify_date date not null default (now() at time zone 'America/Toronto')::date,
  created_at timestamptz not null default now(),
  unique (display_id, verifier_key_hash, verify_date)
);

create table if not exists community_maps.reports (
  id uuid primary key default gen_random_uuid(),
  display_id uuid not null references community_maps.displays(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  private_details text,
  created_at timestamptz not null default now()
);

create table if not exists community_maps.tours (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references community_maps.seasons(id) on delete cascade,
  slug text not null unique,
  start_community_id uuid references community_maps.communities(id) on delete set null,
  title text not null,
  duration_minutes int,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now()
);

create table if not exists community_maps.tour_stops (
  tour_id uuid not null references community_maps.tours(id) on delete cascade,
  position int not null,
  display_id uuid references community_maps.displays(id) on delete set null,
  waypoint_label text,
  primary key (tour_id, position)
);

create table if not exists community_maps.sponsors (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references community_maps.seasons(id) on delete cascade,
  site_id text,
  business_name text not null,
  public_location text,
  placement text not null check (placement in ('presenting', 'community', 'award', 'business_stop', 'marker')),
  link_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'active' check (status in ('pending', 'active', 'paused', 'ended')),
  created_at timestamptz not null default now()
);

create table if not exists community_maps.blocked_addresses (
  normalized_property_key text primary key,
  reason text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists community_maps.moderation_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  target_type text not null,
  target_id uuid not null,
  action text not null,
  reason text,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);

create table if not exists community_maps.rate_limits (
  scoped_key text primary key,
  window_start timestamptz not null default now(),
  hit_count int not null default 1,
  expires_at timestamptz not null
);

create table if not exists community_maps.geocode_cache (
  query_key text primary key,
  lat double precision not null,
  lon double precision not null,
  formatted_address text,
  provider text not null default 'nominatim',
  created_at timestamptz not null default now()
);

-- 6. Indexes
create index if not exists idx_cm_submissions_status on community_maps.submissions (season_id, status, created_at desc);
create index if not exists idx_cm_displays_public on community_maps.displays (season_id, status, public_lat, public_lon);
create index if not exists idx_cm_photos_sha on community_maps.photos (sha256);
create index if not exists idx_cm_reports_status on community_maps.reports (status, created_at desc);

-- 7. Enable RLS on every table in community_maps (deny-by-default; service_role bypasses RLS)
do $$
declare
  tbl text;
begin
  for tbl in
    select tablename from pg_tables where schemaname = 'community_maps'
  loop
    execute format('alter table community_maps.%I enable row level security', tbl);
  end loop;
end $$;

-- 8. Public-safe read RPC (returns ONLY approved, in-season, non-blocked displays; zero PII)
create or replace function public.cm_get_public_displays(
  p_season_slug text default 'light-up-york-region-2026',
  p_municipality text default null
)
returns table (
  id uuid,
  slug text,
  title text,
  description text,
  features jsonb,
  viewing_hours text,
  public_precision text,
  public_address_label text,
  public_lat double precision,
  public_lon double precision,
  community_slug text,
  community_name text,
  municipality text,
  last_confirmed_at timestamptz,
  confirm_count int,
  photos jsonb
)
language sql
stable
security definer
set search_path = community_maps, public, pg_temp
as $$
  select
    d.id,
    d.slug,
    d.title,
    d.description,
    d.features,
    d.viewing_hours,
    d.public_precision,
    d.public_address_label,
    d.public_lat,
    d.public_lon,
    c.slug as community_slug,
    c.name as community_name,
    c.municipality,
    d.last_confirmed_at,
    d.confirm_count,
    coalesce(
      (
        select jsonb_agg(jsonb_build_object('url', ph.public_url, 'alt', ph.alt_text) order by ph.created_at asc)
        from community_maps.photos ph
        where ph.display_id = d.id
          and ph.status = 'approved'
          and ph.public_url is not null
      ),
      '[]'::jsonb
    ) as photos
  from community_maps.displays d
  join community_maps.seasons s on s.id = d.season_id
  join community_maps.locations l on l.id = d.location_id
  join community_maps.communities c on c.id = l.community_id
  where s.slug = p_season_slug
    and s.status = 'active'
    and d.status = 'approved'
    and (p_municipality is null or lower(c.municipality) = lower(p_municipality))
    and not exists (
      select 1 from community_maps.blocked_addresses b
      where b.normalized_property_key = l.normalized_address
        and (b.expires_at is null or b.expires_at > now())
    )
  order by d.last_confirmed_at desc, d.created_at desc;
$$;

revoke all on function public.cm_get_public_displays(text, text) from public;
grant execute on function public.cm_get_public_displays(text, text) to anon, authenticated, service_role;

-- 9. Storage buckets: private pending photos + public approved WebP/JPEG photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('maps-pending-photos', 'maps-pending-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('maps-public-photos', 'maps-public-photos', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "maps_pending_admin_read" on storage.objects;
create policy "maps_pending_admin_read"
  on storage.objects for select to authenticated
  using (bucket_id = 'maps-pending-photos' and public.is_admin());

drop policy if exists "maps_pending_admin_delete" on storage.objects;
create policy "maps_pending_admin_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'maps-pending-photos' and public.is_admin());

drop policy if exists "maps_public_read" on storage.objects;
create policy "maps_public_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'maps-public-photos');

drop policy if exists "maps_public_admin_write" on storage.objects;
create policy "maps_public_admin_write"
  on storage.objects for all to authenticated
  using (bucket_id = 'maps-public-photos' and public.is_admin())
  with check (bucket_id = 'maps-public-photos' and public.is_admin());

-- 10. Seed initial map_types, 2026 season, and Georgina + East Gwillimbury communities
insert into community_maps.map_types (slug, label, feature_config)
values
  ('christmas-lights', 'Christmas Lights', '{"features":["music","animated","traditional","inflatables","accessible"]}'::jsonb),
  ('garage-sales', 'Community Garage Sales', '{"features":["multi_family","furniture","kids","tools","cash_only"]}'::jsonb)
on conflict (slug) do nothing;

insert into community_maps.seasons (map_type_id, slug, label, start_at, end_at, status)
select mt.id, 'light-up-york-region-2026', 'Light Up York Region 2026',
       '2026-11-20T00:00:00Z'::timestamptz, '2027-01-10T23:59:59Z'::timestamptz, 'active'
from community_maps.map_types mt
where mt.slug = 'christmas-lights'
on conflict (map_type_id, slug) do nothing;

insert into community_maps.communities (slug, name, municipality, region, center_lat, center_lng)
values
  ('keswick', 'Keswick', 'Georgina', 'York Region', 44.2422, -79.4614),
  ('sutton', 'Sutton', 'Georgina', 'York Region', 44.3036, -79.3619),
  ('jacksons-point', 'Jackson''s Point', 'Georgina', 'York Region', 44.3245, -79.3662),
  ('pefferlaw', 'Pefferlaw', 'Georgina', 'York Region', 44.3208, -79.2055),
  ('willow-beach', 'Willow Beach', 'Georgina', 'York Region', 44.2948, -79.4231),
  ('holland-landing', 'Holland Landing', 'East Gwillimbury', 'York Region', 44.0956, -79.4889),
  ('sharon', 'Sharon', 'East Gwillimbury', 'York Region', 44.1014, -79.4426),
  ('queensville', 'Queensville', 'East Gwillimbury', 'York Region', 44.1422, -79.4497),
  ('mount-albert', 'Mount Albert', 'East Gwillimbury', 'York Region', 44.1436, -79.3136)
on conflict (slug) do nothing;

commit;
