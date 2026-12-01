-- Migration: 20270128_business_notices_and_hours.sql
-- Purpose:
--   1. Add regular hours and expirable special notices (e.g. Christmas Eve / holiday hours)
--      to public.directory_listings without overwriting the business's About description.
--   2. Grant public/authenticated SELECT on the new columns.
--   3. Normalize "Tatlow's" -> "Tatlows" (no apostrophe) and link matching vendor_events.
-- Idempotent and safe to run multiple times.

alter table public.directory_listings
  add column if not exists hours text,
  add column if not exists special_notice text,
  add column if not exists special_notice_expires_at date;

grant select (hours, special_notice, special_notice_expires_at)
  on public.directory_listings to anon, authenticated;

-- Standardize "Tatlow's" -> "Tatlows" (no apostrophe) without changing existing slugs
update public.directory_listings
set name = regexp_replace(name, 'Tatlow[''’]s', 'Tatlows', 'gi')
where name ~* 'Tatlow[''’]s';

update public.vendor_events
set business_name = regexp_replace(business_name, 'Tatlow[''’]s', 'Tatlows', 'gi')
where business_name ~* 'Tatlow[''’]s';

-- Backfill directory_listing_id for any Tatlows vendor_events not yet linked
do $$
declare
  v_tatlows_id uuid;
begin
  select id into v_tatlows_id
  from public.directory_listings
  where status = 'approved'
    and name ~* '^tatlows(\s|$)'
  order by created_at asc
  limit 1;

  if v_tatlows_id is not null then
    update public.vendor_events
    set directory_listing_id = v_tatlows_id
    where directory_listing_id is null
      and business_name ~* '^tatlows(\s|$)';
  end if;
end $$;

notify pgrst, 'reload schema';
