-- 20270125_grant_directory_link_and_filter_past.sql (Welcome East Gwillimbury)
-- 1. Grant public/authenticated read access to vendor_events.directory_listing_id
--    so BusinessPage / BusinessPanel / EventDetails / DiningDetails can join directly.
-- 2. Backfill directory_listing_id on existing vendor_events (exact or unambiguous brand match).
-- 3. Update discovery_search_view so concluded past events never surface in Ask WEG search
--    (while remaining archived in vendor_events for direct Google-indexable permalinks).
-- Safe to re-run (idempotent).

begin;

-- 1. Ensure column exists & allow anon/authenticated to select directory_listing_id
alter table public.vendor_events
  add column if not exists directory_listing_id uuid references public.directory_listings(id) on delete set null;

create index if not exists idx_vendor_events_directory_listing_id
  on public.vendor_events (directory_listing_id)
  where directory_listing_id is not null;

grant select (directory_listing_id) on public.vendor_events to anon, authenticated;

-- 2. Backfill directory_listing_id for unlinked vendor_events (exact match first, then unambiguous core brand match)
with exact_dir as (
  select lower(btrim(name)) as low_name, (array_agg(id order by created_at asc))[1] as dir_id, count(*) as cnt
  from public.directory_listings
  where status = 'approved' and nullif(btrim(name), '') is not null
  group by lower(btrim(name))
  having count(*) = 1
)
update public.vendor_events ve
set directory_listing_id = d.dir_id
from exact_dir d
where ve.directory_listing_id is null
  and lower(btrim(coalesce(ve.business_name, ''))) = d.low_name;

with norm_dir as (
  select
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            lower(btrim(regexp_replace(coalesce(name, ''), '\s*\([^)]*\)\s*', ' ', 'g'))),
            '^the\s+', '', 'i'
          ),
          '\s*(?:[-–—,|]\s*|\s+)\m(holland landing|east gwillimbury|mount albert|queensville|sharon|river drive park|keswick|sutton west|sutton|jackson''?s point|pefferlaw|willow beach|udora|baldwin|virginia|port bolster|newmarket|georgina|ontario|on)\M\s*$',
          '', 'i'
        ),
        '\s*(?:[-–—,|]\s*|\s+)\m(pub\s*(?:&|and)\s*restaurant|restaurant\s*(?:&|and)\s*bar|bar\s*(?:&|and)\s*grill|tap\s*(?:&|and)\s*kitchen|kitchen\s*(?:\+|&|and)\s*grill|pancake\s*(?:&|and)\s*breakfast\s*house|pancake\s*house|tavern\s*(?:&|and)\s*grill|pub\s*(?:&|and)\s*grill|bar\s*(?:&|and)\s*lounge|restaurant|bistro|pub|grill|tavern|pizzeria|cafe|café|bakery|diner|eatery|bar|lounge)\M\s*$',
        '', 'i'
      ),
      '[^a-z0-9]+', '', 'g'
    ) as norm_key,
    id as dir_id
  from public.directory_listings
  where status = 'approved' and nullif(btrim(name), '') is not null
),
unique_norm_dir as (
  select norm_key, (array_agg(dir_id))[1] as dir_id
  from norm_dir
  where length(norm_key) >= 4
    and norm_key not in (
      'georgina', 'keswick', 'sutton', 'suttonwest', 'jacksonspoint', 'pefferlaw',
      'willowbeach', 'udora', 'baldwin', 'virginia', 'portbolster', 'belhaven', 'rochespoint',
      'eastgwillimbury', 'hollandlanding', 'mountalbert', 'queensville', 'sharon',
      'riverdrivepark', 'holt', 'franklin', 'brownhill', 'ravenshoe', 'zephyr', 'newmarket', 'ontario'
    )
  group by norm_key
  having count(*) = 1
)
update public.vendor_events ve
set directory_listing_id = u.dir_id
from unique_norm_dir u
where ve.directory_listing_id is null
  and regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              lower(btrim(regexp_replace(coalesce(ve.business_name, ''), '\s*\([^)]*\)\s*', ' ', 'g'))),
              '^the\s+', '', 'i'
            ),
            '\s*(?:[-–—,|]\s*|\s+)\m(holland landing|east gwillimbury|mount albert|queensville|sharon|river drive park|keswick|sutton west|sutton|jackson''?s point|pefferlaw|willow beach|udora|baldwin|virginia|port bolster|newmarket|georgina|ontario|on)\M\s*$',
            '', 'i'
          ),
          '\s*(?:[-–—,|]\s*|\s+)\m(pub\s*(?:&|and)\s*restaurant|restaurant\s*(?:&|and)\s*bar|bar\s*(?:&|and)\s*grill|tap\s*(?:&|and)\s*kitchen|kitchen\s*(?:\+|&|and)\s*grill|pancake\s*(?:&|and)\s*breakfast\s*house|pancake\s*house|tavern\s*(?:&|and)\s*grill|pub\s*(?:&|and)\s*grill|bar\s*(?:&|and)\s*lounge|restaurant|bistro|pub|grill|tavern|pizzeria|cafe|café|bakery|diner|eatery|bar|lounge)\M\s*$',
          '', 'i'
        ),
        '[^a-z0-9]+', '', 'g'
      ) = u.norm_key;

-- 3. Harden discovery_search_view so concluded past events never surface in Ask WEG search
create or replace view public.discovery_search_view as
select
  e.id::text as record_id,
  case
    when lower(coalesce(e.category, '')) in ('local_news', 'municipal_news', 'news', 'article', 'press') then 'news'
    when lower(coalesce(e.category, '')) in ('dining', 'restaurant', 'food_and_drink', 'dining_deals') then 'dining'
    when lower(coalesce(e.category, '')) in ('special_sale', 'retail_sale', 'sale', 'sales', 'local_sales', 'sales_deal')
         or e.title ~* '^\s*\[sale\]' then 'offer'
    else 'event'
  end as record_type,
  e.title,
  e.business_name,
  e.summary,
  coalesce(nullif(btrim(e.location), ''), 'East Gwillimbury, ON') as location,
  case
    when coalesce(e.location, '') ~* 'out of area' then 'Out of Area'
    when coalesce(e.location, '') ~* '\m(holland\s+landing|mount\s+albert|queensville|sharon|river\s+drive\s+park|river\s+drive|holt|franklin|brown\s+hill|ravenshoe)\M' then
      initcap(coalesce((regexp_match(e.location, '\m(holland\s+landing|mount\s+albert|queensville|sharon|river\s+drive\s+park|river\s+drive|holt|franklin|brown\s+hill|ravenshoe)\M', 'i'))[1], 'East Gwillimbury'))
    else 'East Gwillimbury'
  end as community,
  (coalesce(e.location, '') ~* 'out of area') as is_out_of_area,
  coalesce(e.category, 'community_events') as category,
  (coalesce(e.price_text, '') ~* '^\s*(free|\$?0(\.00)?)\s*$') as is_free,
  nullif(btrim(e.price_text), '') as price_label,
  e.event_start_date as starts_at,
  e.expires_after,
  e.event_date_label as date_label,
  e.recurrence_rule,
  case
    when lower(coalesce(e.category, '')) in ('dining', 'restaurant', 'food_and_drink', 'dining_deals')
      then '/dining/' || coalesce(nullif(e.slug, ''), e.id::text)
    when lower(coalesce(e.category, '')) in ('special_sale', 'retail_sale', 'sale', 'sales', 'local_sales', 'sales_deal')
      then '/sales/' || coalesce(nullif(e.slug, ''), e.id::text)
    when lower(coalesce(e.category, '')) in ('local_news', 'municipal_news', 'news')
      then '/newsroom'
    else '/events/' || coalesce(nullif(e.slug, ''), e.id::text)
  end as site_url,
  e.link as source_url,
  e.created_at as verified_at
from public.vendor_events e
where e.status = 'approved'
  and lower(coalesce(e.category, '')) <> 'past_events'
  and (
    e.expires_after is null
    or e.expires_after >= (now() at time zone 'America/Toronto')::date
  )
  and (
    lower(coalesce(e.category, '')) in ('local_news', 'municipal_news', 'news', 'article', 'press', 'dining', 'restaurant', 'food_and_drink', 'dining_deals', 'special_sale', 'retail_sale', 'sale', 'sales', 'local_sales', 'sales_deal', 'partner_deals')
    or e.title ~* '^\s*\[sale\]'
    or coalesce(e.date_type, '') in ('recurring', 'date_range', 'ongoing', 'multiple')
    or (nullif(btrim(coalesce(e.recurrence_rule, '')), '') is not null and btrim(e.recurrence_rule) not in ('[]', '{}'))
    or coalesce(e.event_date_label, '') ~* '\m(every|weekly|daily|monthly|ongoing|recurring|year-round|year round)\M'
    or e.event_start_date is null
    or e.event_start_date >= (now() at time zone 'America/Toronto')::date
  )

union all

select
  d.id::text as record_id,
  'business' as record_type,
  d.name as title,
  d.name as business_name,
  coalesce(nullif(btrim(d.notes), ''), coalesce(d.category, 'Local Business') || ' in ' || coalesce(d.community, 'East Gwillimbury')) as summary,
  coalesce(nullif(btrim(d.location), ''), coalesce(d.community, 'East Gwillimbury') || ', ON') as location,
  coalesce(nullif(btrim(d.community), ''), 'East Gwillimbury') as community,
  (lower(coalesce(d.community, '')) = 'out of area' or coalesce(d.location, '') ~* 'out of area') as is_out_of_area,
  coalesce(d.category, 'Local Business') as category,
  false as is_free,
  null::text as price_label,
  null::date as starts_at,
  null::date as expires_after,
  null::text as date_label,
  null::text as recurrence_rule,
  '/businesses/' || coalesce(nullif(d.slug, ''), d.id::text) as site_url,
  d.link as source_url,
  d.created_at as verified_at
from public.directory_listings d
where d.status = 'approved'

union all

select
  h.id::text as record_id,
  'hamper' as record_type,
  h.offer_title as title,
  h.merchant_name as business_name,
  coalesce(nullif(btrim(h.offer_details), ''), h.terms, 'Welcome Hamper local merchant perk') as summary,
  coalesce(nullif(btrim(h.community), ''), 'East Gwillimbury') || ', ON' as location,
  coalesce(nullif(btrim(h.community), ''), 'East Gwillimbury') as community,
  false as is_out_of_area,
  'welcome_hamper' as category,
  true as is_free,
  'Welcome Hamper Perk' as price_label,
  null::date as starts_at,
  h.valid_until as expires_after,
  case when h.valid_until is not null then 'Valid until ' || h.valid_until::text else 'Active Welcome Hamper Offer' end as date_label,
  null::text as recurrence_rule,
  '/hamper/' as site_url,
  null::text as source_url,
  h.created_at as verified_at
from public.hamper_offers h
where h.active = true
  and (h.valid_until is null or h.valid_until >= (now() at time zone 'America/Toronto')::date)

union all

select
  p.id::text as record_id,
  'press' as record_type,
  p.title,
  p.business_name,
  coalesce(nullif(btrim(p.summary), ''), 'Official press release from ' || p.business_name) as summary,
  coalesce(nullif(btrim(p.business_address), ''), 'East Gwillimbury, ON') as location,
  'East Gwillimbury' as community,
  false as is_out_of_area,
  'press_release' as category,
  false as is_free,
  null::text as price_label,
  p.published_at::date as starts_at,
  null::date as expires_after,
  to_char(p.published_at at time zone 'America/Toronto', 'Mon DD, YYYY') as date_label,
  null::text as recurrence_rule,
  '/press/' || coalesce(nullif(p.slug, ''), p.id::text) as site_url,
  p.business_website as source_url,
  coalesce(p.published_at, p.created_at) as verified_at
from public.press_articles p
where p.status = 'published';

revoke all on public.discovery_search_view from anon, authenticated;
grant select on public.discovery_search_view to service_role;

commit;
