-- Weekly Business Scraper State (v2.83)
-- Tracks content hashes and extracted Dining / Events / Sales items per directory_listing
-- so weekly runs detect new content, unchanged ("same") content, and removed content.

create table if not exists public.business_scrape_state (
  directory_listing_id uuid primary key references public.directory_listings(id) on delete cascade,
  source_url text,
  content_hash text,
  classification text not null default 'other',
  has_special_offer boolean not null default false,
  last_offer_text text,
  last_events jsonb not null default '[]'::jsonb,
  last_sales jsonb not null default '[]'::jsonb,
  change_status text not null default 'new',
  last_checked_at timestamptz not null default now(),
  last_changed_at timestamptz not null default now()
);

alter table public.business_scrape_state enable row level security;

grant all on table public.business_scrape_state to service_role;
grant select on table public.business_scrape_state to authenticated;

drop policy if exists "business_scrape_state_staff_read" on public.business_scrape_state;
create policy "business_scrape_state_staff_read"
  on public.business_scrape_state
  for select
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles up
      where up.id = auth.uid()
        and up.active = true
        and lower(trim(coalesce(up.role, ''))) in ('super_admin', 'second_admin', 'admin', 'content_admin', 'viewer')
    )
  );
