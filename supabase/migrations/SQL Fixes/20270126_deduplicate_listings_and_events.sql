-- ============================================================================
-- Welcome East Gwillimbury — Deduplicate Listings & Events + Public Business Submission RPC
-- File: C:\Users\robel\WebProjects\welcome-eg\supabase\migrations\SQL Fixes\20270126_deduplicate_listings_and_events.sql
-- Safe to re-run (idempotent). Preserves removed slugs in old_slugs for redirects.
-- ============================================================================

-- 1. Safe public business directory submission RPC (used by /claim-benefits)
--    Forces status = 'pending' and checks canonical duplicates before inserting.
create or replace function public.wg_submit_business_listing(
    p_name text,
    p_category text,
    p_community text,
    p_location text,
    p_phone text default null,
    p_link text default null,
    p_contact_email text default null,
    p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_name text := btrim(coalesce(p_name, ''));
    v_cat text := btrim(coalesce(p_category, 'Local Business'));
    v_comm text := coalesce(nullif(btrim(coalesce(p_community, '')), ''), 'East Gwillimbury');
    v_loc text := btrim(coalesce(p_location, ''));
    v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
    v_link text := nullif(btrim(coalesce(p_link, '')), '');
    v_email text := nullif(lower(btrim(coalesce(p_contact_email, ''))), '');
    v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
    v_norm text;
    v_existing record;
    v_id uuid;
    v_slug text;
begin
    if length(v_name) < 2 then
        return jsonb_build_object('ok', false, 'error', 'Please enter a valid business name.');
    end if;
    if length(v_loc) < 3 then
        return jsonb_build_object('ok', false, 'error', 'Please enter a business location or service area.');
    end if;

    v_norm := regexp_replace(lower(regexp_replace(v_name, '^the\s+', '', 'i')), '[^a-z0-9]+', '', 'g');

    select id, name, slug, community, status
      into v_existing
      from public.directory_listings
     where regexp_replace(lower(regexp_replace(coalesce(name, ''), '^the\s+', '', 'i')), '[^a-z0-9]+', '', 'g') = v_norm
        or (v_phone is not null and regexp_replace(coalesce(phone, ''), '\D+', '', 'g') = regexp_replace(v_phone, '\D+', '', 'g') and length(regexp_replace(v_phone, '\D+', '', 'g')) >= 10)
     order by (status = 'approved') desc, created_at asc
     limit 1;

    if v_existing.id is not null then
        return jsonb_build_object(
            'ok', false,
            'duplicate', true,
            'existing_id', v_existing.id,
            'existing_name', v_existing.name,
            'existing_slug', v_existing.slug,
            'existing_community', v_existing.community,
            'existing_status', v_existing.status,
            'error', 'This business already exists in our directory. Please update or claim the existing listing instead of creating a duplicate.'
        );
    end if;

    insert into public.directory_listings (
        name, category, community, location, phone, link, contact_email, notes,
        status, source, listing_type
    ) values (
        v_name,
        coalesce(nullif(v_cat, ''), 'Local Business'),
        v_comm,
        v_loc,
        v_phone,
        v_link,
        v_email,
        v_notes,
        'pending',
        'public_submission',
        'business'
    )
    returning id, slug into v_id, v_slug;

    return jsonb_build_object('ok', true, 'id', v_id, 'slug', v_slug);
end;
$$;

revoke all on function public.wg_submit_business_listing(text, text, text, text, text, text, text, text) from public;
grant execute on function public.wg_submit_business_listing(text, text, text, text, text, text, text, text) to anon, authenticated;

-- 2. Merge & deduplicate confirmed duplicate directory_listings and vendor_events
do $$
declare
    v_pair record;
    v_keep_id uuid;
    v_drop_id uuid;
    v_has_dir_id_col boolean;
    v_has_scrape_state boolean;
    v_has_admin_notes boolean;
begin
    select exists (
        select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'vendor_events' and column_name = 'directory_listing_id'
    ) into v_has_dir_id_col;

    select exists (
        select 1 from information_schema.tables
         where table_schema = 'public' and table_name = 'business_scrape_state'
    ) into v_has_scrape_state;

    select exists (
        select 1 from information_schema.tables
         where table_schema = 'public' and table_name = 'directory_listing_admin_notes'
    ) into v_has_admin_notes;

    -- Confirmed duplicate directory_listings pairs (keep_slug, drop_slug)
    for v_pair in
        select * from (values
            ('thehamster-ca', 'thehamster-ca-2'),
            ('cheerful-media', 'cheerful-media-2'),
            ('the-town-of-east-gwillimbury', 'town-of-east-gwillimbury'),
            ('the-town-of-east-gwillimbury', 'town-of-east-gwillimbury-calendar'),
            ('queensville-players', 'the-queensville-players'),
            ('lions-and-sun-bar-and-lounge', 'lions-and-sun'),
            ('east-side-marios', 'east-side-marios-newmarket'),
            ('loblaws-distribution-center', 'loblaws-distribution-center-office')
        ) as t(keep_slug, drop_slug)
    loop
        select id into v_keep_id from public.directory_listings where slug = v_pair.keep_slug limit 1;
        select id into v_drop_id from public.directory_listings where slug = v_pair.drop_slug limit 1;

        if v_keep_id is not null and v_drop_id is not null and v_keep_id <> v_drop_id then
            update public.directory_listings k
               set phone = coalesce(nullif(btrim(k.phone), ''), nullif(btrim(d.phone), '')),
                   link = case
                       when k.link is null or btrim(k.link) = '' or k.link ~* 'profile\.cheerfulmedia\.ca' or k.link ~* 'facebook\.com/events/' or k.link ~* 'eventbrite\.' or k.link ~* '\.pdf$'
                       then coalesce(nullif(btrim(d.link), ''), k.link)
                       else k.link
                   end,
                   location = coalesce(nullif(btrim(k.location), ''), nullif(btrim(d.location), '')),
                   notes = coalesce(nullif(btrim(k.notes), ''), nullif(btrim(d.notes), '')),
                   contact_email = coalesce(nullif(btrim(k.contact_email), ''), nullif(btrim(d.contact_email), '')),
                   image_url = coalesce(nullif(btrim(k.image_url), ''), nullif(btrim(d.image_url), '')),
                   menu_items = coalesce(k.menu_items, d.menu_items),
                   old_slugs = (
                       select array_agg(distinct s)
                         from unnest(coalesce(k.old_slugs, '{}') || array[d.slug] || coalesce(d.old_slugs, '{}')) as s
                        where s is not null and s <> '' and s <> k.slug
                   )
              from public.directory_listings d
             where k.id = v_keep_id and d.id = v_drop_id;

            if v_has_dir_id_col then
                execute 'update public.vendor_events set directory_listing_id = $1 where directory_listing_id = $2'
                using v_keep_id, v_drop_id;
            end if;

            if v_has_scrape_state then
                execute 'delete from public.business_scrape_state where directory_listing_id = $1'
                using v_drop_id;
            end if;

            if v_has_admin_notes then
                execute 'delete from public.directory_listing_admin_notes where business_id = $1 and exists (select 1 from public.directory_listing_admin_notes where business_id = $2)'
                using v_drop_id, v_keep_id;
                execute 'update public.directory_listing_admin_notes set business_id = $1 where business_id = $2'
                using v_keep_id, v_drop_id;
            end if;

            delete from public.directory_listings where id = v_drop_id;
        end if;
    end loop;

    -- Confirmed duplicate vendor_events pairs (keep_slug, drop_slug)
    for v_pair in
        select * from (values
            ('special-meeting-of-municipal-council-east-gwillimbury', 'special-meeting-of-municipal-council-east-gwillimbury-3'),
            ('mistletoe-tea-queensville', 'mistletoe-tea-east-gwillimbury'),
            ('young-entrepreneurs-workshop-with-y2-labs-queensville', 'young-entrepreneurs-workshop-with-y2-labs-east-gwillimbury')
        ) as t(keep_slug, drop_slug)
    loop
        select id into v_keep_id from public.vendor_events where slug = v_pair.keep_slug limit 1;
        select id into v_drop_id from public.vendor_events where slug = v_pair.drop_slug limit 1;

        if v_keep_id is not null and v_drop_id is not null and v_keep_id <> v_drop_id then
            update public.vendor_events k
               set summary = case when length(coalesce(k.summary, '')) < length(coalesce(d.summary, '')) then d.summary else k.summary end,
                   link = case
                       when k.link is null or btrim(k.link) = '' or k.link ~* '^https?://(www\.)?welcomeeg\.ca/?$' or k.link ~* '/default/Index$'
                       then coalesce(nullif(btrim(d.link), ''), k.link)
                       else k.link
                   end,
                   image_url = coalesce(nullif(btrim(k.image_url), ''), nullif(btrim(d.image_url), '')),
                   category = case when k.category is null or btrim(k.category) = '' or k.category = 'Community' then coalesce(nullif(btrim(d.category), ''), k.category) else k.category end,
                   old_slugs = (
                       select array_agg(distinct s)
                         from unnest(coalesce(k.old_slugs, '{}') || array[d.slug] || coalesce(d.old_slugs, '{}')) as s
                        where s is not null and s <> '' and s <> k.slug
                   )
              from public.vendor_events d
             where k.id = v_keep_id and d.id = v_drop_id;

            delete from public.vendor_events where id = v_drop_id;
        end if;
    end loop;

    -- Fix bad expires_after (2027-11-27 -> 2026-11-26) on Nov 26 special council meeting
    update public.vendor_events
       set expires_after = '2026-11-26'
     where slug = 'special-meeting-of-municipal-council-east-gwillimbury-2'
       and event_start_date = '2026-11-26'
       and expires_after = '2027-11-27';

    -- Remove exact-duplicate pending vendor_events when an approved copy already exists
    delete from public.vendor_events p
     where p.status = 'pending'
       and exists (
           select 1 from public.vendor_events a
            where a.status = 'approved'
              and a.id <> p.id
              and regexp_replace(lower(coalesce(a.title, '')), '[^a-z0-9]+', '', 'g')
                  = regexp_replace(lower(coalesce(p.title, '')), '[^a-z0-9]+', '', 'g')
              and (
                  (a.event_start_date is not null and a.event_start_date = p.event_start_date)
                  or (a.category = 'dining' and p.category = 'dining' and lower(btrim(coalesce(a.business_name, ''))) = lower(btrim(coalesce(p.business_name, ''))))
              )
       );

    -- Normalize closely worded directory_listings categories to the single canonical list
    update public.directory_listings set category = 'Retail & Shopping' where lower(btrim(category)) = 'retail & shopping area';
    update public.directory_listings set category = 'Health & Wellness' where lower(btrim(category)) = 'healthcare & wellness';
    update public.directory_listings set category = 'Dining & Restaurant' where lower(btrim(category)) in ('dining', 'dining & food');
    update public.directory_listings set category = 'Recreation & Parks' where lower(btrim(category)) = 'fitness & recreation';
    update public.directory_listings set category = 'Local Business' where lower(btrim(category)) in ('local business event & networking', 'eventbrite_meetup');

    -- Backfill directory_listing_id on vendor_events matching an approved business by canonical name
    if v_has_dir_id_col then
        execute $sql$
            update public.vendor_events ve
               set directory_listing_id = dl.id
              from public.directory_listings dl
             where ve.directory_listing_id is null
               and dl.status = 'approved'
               and length(regexp_replace(lower(regexp_replace(coalesce(ve.business_name, ''), '^the\s+', '', 'i')), '[^a-z0-9]+', '', 'g')) >= 4
               and regexp_replace(lower(regexp_replace(coalesce(ve.business_name, ''), '^the\s+', '', 'i')), '[^a-z0-9]+', '', 'g')
                 = regexp_replace(lower(regexp_replace(coalesce(dl.name, ''), '^the\s+', '', 'i')), '[^a-z0-9]+', '', 'g')
        $sql$;
    end if;
end;
$$;

notify pgrst, 'reload schema';
