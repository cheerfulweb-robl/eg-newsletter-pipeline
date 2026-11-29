-- 20270118_daily_views_gallery_stats_weekly_reports.sql
-- 1. Daily view rollup (listing_daily_views) + directory_listings view_count
-- 2. Photo gallery daily stats (gallery_daily_stats) + home_gallery.business_id + batch impressions RPC
-- 3. Weekly Tue-Mon advertiser report preferences (advertiser_report_prefs + directory_listings.weekly_report_enabled)
-- 4. Updated wg_click_report & wg_my_business_report + wg_weekly_advertiser_rollup
-- Safe to re-run (idempotent).

begin;

-- ============================================================================
-- 1. DAILY VIEW ROLLUP
-- ============================================================================
alter table public.directory_listings
  add column if not exists view_count integer not null default 0,
  add column if not exists weekly_report_enabled boolean not null default false,
  add column if not exists monthly_report_enabled boolean not null default false;

alter table public.directory_listings
  alter column weekly_report_enabled set default false,
  alter column monthly_report_enabled set default false;

create table if not exists public.listing_daily_views (
  day date not null,
  item_kind text not null check (item_kind in ('listing', 'directory', 'partner')),
  item_id uuid not null,
  business_id uuid references public.directory_listings(id) on delete set null,
  views integer not null default 0,
  primary key (day, item_kind, item_id)
);

create index if not exists idx_listing_daily_views_biz_day
  on public.listing_daily_views (business_id, day);

alter table public.listing_daily_views enable row level security;

drop policy if exists "Staff can read listing_daily_views" on public.listing_daily_views;
create policy "Staff can read listing_daily_views"
  on public.listing_daily_views for select
  to authenticated
  using (public.wg_is_trusted_caller());

create or replace function public.increment_listing_impression(
  target_table text,
  target_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (now() at time zone 'America/Toronto')::date;
  v_biz_id uuid := null;
  v_kind text := null;
begin
  if target_id is null then
    return;
  end if;

  if target_table = 'vendor_events' then
    update public.vendor_events
      set view_count = coalesce(view_count, 0) + 1
      where id = target_id;
    if found then
      v_kind := 'listing';
      select d.id into v_biz_id
        from public.vendor_events e
        join public.directory_listings d
          on d.status = 'approved'
         and lower(btrim(d.name)) = lower(btrim(e.business_name))
       where e.id = target_id
       limit 1;
    end if;
  elsif target_table = 'directory_listings' then
    update public.directory_listings
      set view_count = coalesce(view_count, 0) + 1
      where id = target_id;
    if found then
      v_kind := 'directory';
      v_biz_id := target_id;
    end if;
  elsif target_table = 'partners' then
    update public.partners
      set view_count = coalesce(view_count, 0) + 1
      where id = target_id;
    if found then
      v_kind := 'partner';
    end if;
  end if;

  if v_kind is not null then
    insert into public.listing_daily_views (day, item_kind, item_id, business_id, views)
    values (v_day, v_kind, target_id, v_biz_id, 1)
    on conflict (day, item_kind, item_id) do update
      set views = public.listing_daily_views.views + 1,
          business_id = coalesce(excluded.business_id, public.listing_daily_views.business_id);
  end if;
end;
$$;

revoke all on function public.increment_listing_impression(text, uuid) from public;
grant execute on function public.increment_listing_impression(text, uuid) to anon, authenticated, service_role;

-- ============================================================================
-- 2. PHOTO GALLERY DAILY STATS & BATCH IMPRESSIONS
-- ============================================================================
alter table public.home_gallery
  add column if not exists business_id uuid references public.directory_listings(id) on delete set null;

create table if not exists public.gallery_daily_stats (
  day date not null,
  photo_id uuid not null references public.home_gallery(id) on delete cascade,
  impressions integer not null default 0,
  clicks integer not null default 0,
  primary key (day, photo_id)
);

create index if not exists idx_gallery_daily_stats_photo_day
  on public.gallery_daily_stats (photo_id, day);

alter table public.gallery_daily_stats enable row level security;

drop policy if exists "Staff can read gallery_daily_stats" on public.gallery_daily_stats;
create policy "Staff can read gallery_daily_stats"
  on public.gallery_daily_stats for select
  to authenticated
  using (public.wg_is_trusted_caller());

create or replace function public.wg_record_gallery_ad_event(
  p_photo_id uuid,
  p_event_type text default 'click'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (now() at time zone 'America/Toronto')::date;
  v_is_imp boolean := (lower(coalesce(p_event_type, '')) = 'impression');
begin
  if p_photo_id is null then
    return;
  end if;
  if v_is_imp then
    update public.home_gallery
      set impressions = coalesce(impressions, 0) + 1
      where id = p_photo_id and active = true;
    if found then
      insert into public.gallery_daily_stats (day, photo_id, impressions, clicks)
      values (v_day, p_photo_id, 1, 0)
      on conflict (day, photo_id) do update
        set impressions = public.gallery_daily_stats.impressions + 1;
    end if;
  else
    update public.home_gallery
      set clicks = coalesce(clicks, 0) + 1
      where id = p_photo_id and active = true;
    if found then
      insert into public.gallery_daily_stats (day, photo_id, impressions, clicks)
      values (v_day, p_photo_id, 0, 1)
      on conflict (day, photo_id) do update
        set clicks = public.gallery_daily_stats.clicks + 1;
    end if;
  end if;
end;
$$;

revoke all on function public.wg_record_gallery_ad_event(uuid, text) from public;
grant execute on function public.wg_record_gallery_ad_event(uuid, text) to anon, authenticated, service_role;

create or replace function public.wg_record_gallery_impressions(
  p_photo_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (now() at time zone 'America/Toronto')::date;
  v_id uuid;
begin
  if p_photo_ids is null or array_length(p_photo_ids, 1) is null then
    return;
  end if;
  foreach v_id in array p_photo_ids loop
    if v_id is not null then
      update public.home_gallery
        set impressions = coalesce(impressions, 0) + 1
        where id = v_id and active = true;
      if found then
        insert into public.gallery_daily_stats (day, photo_id, impressions, clicks)
        values (v_day, v_id, 1, 0)
        on conflict (day, photo_id) do update
          set impressions = public.gallery_daily_stats.impressions + 1;
      end if;
    end if;
  end loop;
end;
$$;

revoke all on function public.wg_record_gallery_impressions(uuid[]) from public;
grant execute on function public.wg_record_gallery_impressions(uuid[]) to anon, authenticated, service_role;

-- ============================================================================
-- 3. WEEKLY ADVERTISER REPORT PREFERENCES (TUE-MON)
-- ============================================================================
create table if not exists public.advertiser_report_prefs (
  email text primary key,
  business_id uuid references public.directory_listings(id) on delete set null,
  subscribed boolean not null default false,
  monthly_subscribed boolean not null default false,
  unsubscribe_token text not null default encode(gen_random_bytes(18), 'hex'),
  updated_by text,
  updated_at timestamptz not null default now(),
  last_sent_week_end date,
  last_sent_month text
);

alter table public.advertiser_report_prefs
  add column if not exists monthly_subscribed boolean not null default false,
  add column if not exists last_sent_month text;

alter table public.advertiser_report_prefs
  alter column subscribed set default false,
  alter column monthly_subscribed set default false;

create or replace function public.wg_is_active_advertiser(
  p_business_id uuid default null,
  p_business_name text default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    exists (
      select 1 from public.search_sponsors ss
       where ss.active = true
         and ss.starts_at <= now()
         and ss.ends_at >= now()
         and (
           (p_business_id is not null and ss.business_id = p_business_id)
           or (coalesce(btrim(p_business_name), '') <> '' and lower(btrim(ss.sponsor_name)) = lower(btrim(p_business_name)))
         )
    )
    or exists (
      select 1 from public.home_gallery hg
       where hg.is_sponsored = true
         and hg.active = true
         and (hg.sponsor_start_date is null or hg.sponsor_start_date <= current_date)
         and (hg.sponsor_end_date is null or hg.sponsor_end_date >= current_date)
         and (
           (p_business_id is not null and hg.business_id = p_business_id)
           or (coalesce(btrim(p_business_name), '') <> '' and lower(btrim(coalesce(hg.sponsor_name, ''))) = lower(btrim(p_business_name)))
         )
    )
    or exists (
      select 1 from public.newsletter_ad_placements na
       where na.active = true
         and (na.start_date is null or na.start_date <= current_date)
         and (na.end_date is null or na.end_date >= current_date)
         and coalesce(btrim(p_business_name), '') <> ''
         and lower(btrim(na.sponsor_name)) = lower(btrim(p_business_name))
    );
$$;

revoke all on function public.wg_is_active_advertiser(uuid, text) from public;
grant execute on function public.wg_is_active_advertiser(uuid, text) to anon, authenticated, service_role;

alter table public.advertiser_report_prefs enable row level security;

drop policy if exists "Staff can read advertiser_report_prefs" on public.advertiser_report_prefs;
create policy "Staff can read advertiser_report_prefs"
  on public.advertiser_report_prefs for select
  to authenticated
  using (public.wg_is_trusted_caller());

create or replace function public.wg_get_weekly_report_pref(
  business_id_input uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_staff boolean := public.wg_is_trusted_caller();
  v_email text;
  v_biz_id uuid;
  v_biz_name text;
  v_default boolean := false;
  v_sub boolean := false;
  v_msub boolean := false;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if v_is_staff and business_id_input is not null then
    v_biz_id := business_id_input;
    select d.name, d.weekly_report_enabled, d.monthly_report_enabled, lower(btrim(coalesce(nullif(d.contact_email, ''), '')))
      into v_biz_name, v_sub, v_msub, v_email
      from public.directory_listings d
     where d.id = v_biz_id;
    v_default := public.wg_is_active_advertiser(v_biz_id, v_biz_name);
    v_sub := coalesce(v_sub, false) or v_default;
    v_msub := coalesce(v_msub, false) or v_default;
    if v_email is not null and v_email <> '' then
      select coalesce(p.subscribed, v_sub), coalesce(p.monthly_subscribed, v_msub)
        into v_sub, v_msub
        from public.advertiser_report_prefs p where p.email = v_email;
    end if;
    return jsonb_build_object('ok', true, 'business_id', v_biz_id, 'email', v_email, 'subscribed', coalesce(v_sub, false), 'monthly_subscribed', coalesce(v_msub, false));
  end if;

  select lower(btrim(u.email)) into v_email from auth.users u where u.id = auth.uid();
  select a.business_id into v_biz_id from public.business_accounts a where a.user_id = auth.uid() limit 1;
  if v_biz_id is not null then
    select d.name, d.weekly_report_enabled, d.monthly_report_enabled into v_biz_name, v_sub, v_msub from public.directory_listings d where d.id = v_biz_id;
  end if;
  v_default := v_is_staff or public.wg_is_active_advertiser(v_biz_id, v_biz_name);
  v_sub := coalesce(v_sub, false) or v_default;
  v_msub := coalesce(v_msub, false) or v_default;
  if v_email is not null and v_email <> '' then
    select coalesce(p.subscribed, v_sub), coalesce(p.monthly_subscribed, v_msub)
      into v_sub, v_msub
      from public.advertiser_report_prefs p where p.email = v_email;
  end if;

  return jsonb_build_object('ok', true, 'business_id', v_biz_id, 'email', v_email, 'subscribed', coalesce(v_sub, false), 'monthly_subscribed', coalesce(v_msub, false));
end;
$$;

revoke all on function public.wg_get_weekly_report_pref(uuid) from public, anon;
grant execute on function public.wg_get_weekly_report_pref(uuid) to authenticated, service_role;

create or replace function public.wg_set_weekly_report_pref(
  subscribed_input boolean,
  business_id_input uuid default null,
  cadence_input text default 'weekly'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_staff boolean := public.wg_is_trusted_caller();
  v_actor_email text;
  v_target_email text;
  v_biz_id uuid;
  v_sub boolean := coalesce(subscribed_input, true);
  v_cad text := lower(trim(coalesce(cadence_input, 'weekly')));
  v_is_monthly boolean := (v_cad = 'monthly');
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select lower(btrim(u.email)) into v_actor_email from auth.users u where u.id = auth.uid();

  if v_is_staff and business_id_input is not null then
    v_biz_id := business_id_input;
    if v_is_monthly then
      update public.directory_listings set monthly_report_enabled = v_sub where id = v_biz_id;
    else
      update public.directory_listings set weekly_report_enabled = v_sub where id = v_biz_id;
    end if;

    select lower(btrim(coalesce(nullif(d.contact_email, ''), '')))
      into v_target_email
      from public.directory_listings d where d.id = v_biz_id;

    if v_target_email is not null and v_target_email <> '' then
      insert into public.advertiser_report_prefs (email, business_id, subscribed, monthly_subscribed, updated_by, updated_at)
      values (v_target_email, v_biz_id, case when v_is_monthly then false else v_sub end, case when v_is_monthly then v_sub else false end, coalesce(v_actor_email, 'admin'), now())
      on conflict (email) do update
        set subscribed = case when v_is_monthly then public.advertiser_report_prefs.subscribed else v_sub end,
            monthly_subscribed = case when v_is_monthly then v_sub else public.advertiser_report_prefs.monthly_subscribed end,
            business_id = coalesce(excluded.business_id, public.advertiser_report_prefs.business_id),
            updated_by = excluded.updated_by,
            updated_at = now();
    end if;

    insert into public.advertiser_report_prefs (email, business_id, subscribed, monthly_subscribed, updated_by, updated_at)
    select lower(btrim(u.email)), v_biz_id, case when v_is_monthly then false else v_sub end, case when v_is_monthly then v_sub else false end, coalesce(v_actor_email, 'admin'), now()
      from public.business_accounts a
      join auth.users u on u.id = a.user_id
     where a.business_id = v_biz_id
       and u.email is not null and btrim(u.email) <> ''
    on conflict (email) do update
      set subscribed = case when v_is_monthly then public.advertiser_report_prefs.subscribed else v_sub end,
          monthly_subscribed = case when v_is_monthly then v_sub else public.advertiser_report_prefs.monthly_subscribed end,
          business_id = coalesce(excluded.business_id, public.advertiser_report_prefs.business_id),
          updated_by = excluded.updated_by,
          updated_at = now();

    return jsonb_build_object('ok', true, 'business_id', v_biz_id, 'cadence', v_cad, 'subscribed', v_sub);
  end if;

  -- Account holder toggling their own subscription
  select a.business_id into v_biz_id from public.business_accounts a where a.user_id = auth.uid() limit 1;
  if v_biz_id is not null then
    if v_is_monthly then
      update public.directory_listings set monthly_report_enabled = v_sub where id = v_biz_id;
    else
      update public.directory_listings set weekly_report_enabled = v_sub where id = v_biz_id;
    end if;
  end if;

  if v_actor_email is not null and v_actor_email <> '' then
    insert into public.advertiser_report_prefs (email, business_id, subscribed, monthly_subscribed, updated_by, updated_at)
    values (v_actor_email, v_biz_id, case when v_is_monthly then false else v_sub end, case when v_is_monthly then v_sub else false end, v_actor_email, now())
    on conflict (email) do update
      set subscribed = case when v_is_monthly then public.advertiser_report_prefs.subscribed else v_sub end,
          monthly_subscribed = case when v_is_monthly then v_sub else public.advertiser_report_prefs.monthly_subscribed end,
          business_id = coalesce(excluded.business_id, public.advertiser_report_prefs.business_id),
          updated_by = excluded.updated_by,
          updated_at = now();
  end if;

  return jsonb_build_object('ok', true, 'business_id', v_biz_id, 'email', v_actor_email, 'cadence', v_cad, 'subscribed', v_sub);
end;
$$;

revoke all on function public.wg_set_weekly_report_pref(boolean, uuid, text) from public, anon;
grant execute on function public.wg_set_weekly_report_pref(boolean, uuid, text) to authenticated, service_role;

create or replace function public.wg_unsubscribe_weekly_report(
  token_input text,
  cadence_input text default 'both'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tok text := trim(coalesce(token_input, ''));
  v_cad text := lower(trim(coalesce(cadence_input, 'both')));
  v_row public.advertiser_report_prefs%rowtype;
begin
  if length(v_tok) < 12 then
    return jsonb_build_object('ok', false, 'error', 'Invalid unsubscribe token.');
  end if;

  update public.advertiser_report_prefs
     set subscribed = case when v_cad in ('weekly', 'both') then false else subscribed end,
         monthly_subscribed = case when v_cad in ('monthly', 'both') then false else monthly_subscribed end,
         updated_by = 'email_unsubscribe_link',
         updated_at = now()
   where unsubscribe_token = v_tok
   returning * into v_row;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unsubscribe link not found or expired.');
  end if;

  if v_row.business_id is not null then
    update public.directory_listings
       set weekly_report_enabled = case when v_cad in ('weekly', 'both') then false else weekly_report_enabled end,
           monthly_report_enabled = case when v_cad in ('monthly', 'both') then false else monthly_report_enabled end
     where id = v_row.business_id;
  end if;

  return jsonb_build_object('ok', true, 'email', v_row.email, 'cadence', v_cad);
end;
$$;

revoke all on function public.wg_unsubscribe_weekly_report(text, text) from public;
grant execute on function public.wg_unsubscribe_weekly_report(text, text) to anon, authenticated, service_role;

-- ============================================================================
-- 4. UPDATED STAFF & BUSINESS REPORTS (INCLUDE VIEWS + GALLERY IMPRESSIONS/CLICKS)
-- ============================================================================
create or replace function public.wg_click_report(from_input date, to_input date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_from_date date := coalesce(from_input, (now() at time zone 'America/Toronto')::date - 30);
    v_to_date date := coalesce(to_input, (now() at time zone 'America/Toronto')::date);
    v_from timestamptz;
    v_to timestamptz;
begin
    if not public.wg_is_trusted_caller() then
        raise exception 'Not authorized' using errcode = '42501';
    end if;
    v_from := v_from_date::timestamp at time zone 'America/Toronto';
    v_to := (v_to_date + 1)::timestamp at time zone 'America/Toronto';

    return (
        with clean as (
            select k.*,
                   (k.item_kind in ('search_sponsor', 'search_result', 'search')
                    or coalesce(k.page, '') in ('home-search', 'discovery', 'search', 'search-results')) as is_search
              from public.link_clicks k
             where k.clicked_at >= v_from and k.clicked_at < v_to
               and not (coalesce(k.page, '') ~* '(^|/|_|-)(staff|admin|hamper-admin)(/|$|_|-)'
                     or coalesce(k.target_url, '') ~* '(/staff/|/admin(/|$|\?)|/hamper/admin\.html)')
        ), dv as (
            select v.day, v.item_kind, v.item_id, v.business_id, v.views
              from public.listing_daily_views v
             where v.day >= v_from_date and v.day <= v_to_date
        ), gs as (
            select g.day, g.photo_id, g.impressions, g.clicks,
                   hg.business_id,
                   coalesce(nullif(hg.sponsor_name, ''), hg.hover_text, 'Gallery Photo') as label
              from public.gallery_daily_stats g
              join public.home_gallery hg on hg.id = g.photo_id
             where g.day >= v_from_date and g.day <= v_to_date
        )
        select jsonb_build_object(
            'from', v_from, 'to', v_to,
            'totals', (
                select jsonb_build_object(
                    'clicks', (select count(*) from clean),
                    'views', coalesce((select sum(views) from dv), 0),
                    'gallery_impressions', coalesce((select sum(impressions) from gs), 0),
                    'gallery_clicks', coalesce((select sum(clicks) from gs), 0),
                    'gallery_ctr', case when coalesce((select sum(impressions) from gs), 0) > 0
                        then round((coalesce((select sum(clicks)::numeric from gs), 0) / (select sum(impressions)::numeric from gs)) * 100.0, 1)
                        else 0.0 end,
                    'unique_visitors', (select count(distinct nullif(visitor_hash, '')) from clean),
                    'website_clicks', (select count(*) from clean where item_kind is not null),
                    'newsletter_clicks', (select count(*) from clean where item_kind is null),
                    'search_clicks', (select count(*) from clean where is_search))
            ),
            'by_business', coalesce((
                select jsonb_agg(b order by (b ->> 'clicks')::int desc, (b ->> 'views')::int desc)
                  from (select jsonb_build_object(
                               'business', c.source_name,
                               'business_id', d_match.id,
                               'clicks', count(*),
                               'views', coalesce((select sum(dv.views) from dv where dv.business_id = d_match.id), 0),
                               'gallery_impressions', coalesce((select sum(gs.impressions) from gs where gs.business_id = d_match.id), 0),
                               'gallery_clicks', coalesce((select sum(gs.clicks) from gs where gs.business_id = d_match.id), 0),
                               'unique_visitors', count(distinct nullif(c.visitor_hash, '')),
                               'website_clicks', count(*) filter (where c.item_kind is not null),
                               'newsletter_clicks', count(*) filter (where c.item_kind is null),
                               'search_clicks', count(*) filter (where c.is_search),
                               'listings', count(distinct coalesce(c.item_id::text, c.article_title))) as b
                          from clean c
                          left join lateral (
                              select d.id from public.directory_listings d
                               where d.status = 'approved'
                                 and lower(btrim(d.name)) = lower(btrim(c.source_name))
                               limit 1
                          ) d_match on true
                         group by c.source_name, d_match.id) s), '[]'::jsonb),
            'by_item', coalesce((
                select jsonb_agg(i order by (i ->> 'clicks')::int desc)
                  from (select jsonb_build_object(
                               'business', source_name,
                               'title', article_title,
                               'kind', coalesce(item_kind, 'newsletter'),
                               'category', min(category),
                               'item_id', item_id,
                               'target_url', min(target_url),
                               'clicks', count(*),
                               'views', coalesce((select sum(dv.views) from dv where dv.item_id = clean.item_id), 0),
                               'unique_visitors', count(distinct nullif(visitor_hash, '')),
                               'last_click', max(clicked_at)) as i
                          from clean
                         where not is_search
                         group by source_name, article_title, item_kind, item_id) s), '[]'::jsonb),
            'by_search', coalesce((
                select jsonb_agg(i order by (i ->> 'clicks')::int desc)
                  from (select jsonb_build_object(
                               'business', source_name,
                               'title', article_title,
                               'kind', coalesce(item_kind, 'search_result'),
                               'page', min(coalesce(page, 'search-results')),
                               'item_id', item_id,
                               'target_url', min(target_url),
                               'clicks', count(*),
                               'unique_visitors', count(distinct nullif(visitor_hash, '')),
                               'last_click', max(clicked_at)) as i
                          from clean
                         where is_search
                         group by source_name, article_title, item_kind, item_id) s), '[]'::jsonb),
            'by_gallery', coalesce((
                select jsonb_agg(jsonb_build_object(
                           'photo_id', photo_id,
                           'label', label,
                           'business_id', business_id,
                           'impressions', sum_imp,
                           'clicks', sum_clk,
                           'ctr', case when sum_imp > 0 then round((sum_clk::numeric / sum_imp::numeric) * 100.0, 1) else 0.0 end)
                       order by sum_imp desc, sum_clk desc)
                  from (select photo_id, min(label) as label, min(business_id::text)::uuid as business_id,
                               sum(impressions) as sum_imp, sum(clicks) as sum_clk
                          from gs group by photo_id) s), '[]'::jsonb),
            'by_day', coalesce((
                select jsonb_agg(jsonb_build_object(
                           'day', to_char(g::date, 'YYYY-MM-DD'),
                           'clicks', (select count(*) from clean where to_char(clicked_at at time zone 'America/Toronto', 'YYYY-MM-DD') = to_char(g::date, 'YYYY-MM-DD')),
                           'views', coalesce((select sum(views) from dv where dv.day = g::date), 0),
                           'gallery_impressions', coalesce((select sum(impressions) from gs where gs.day = g::date), 0),
                           'gallery_clicks', coalesce((select sum(clicks) from gs where gs.day = g::date), 0),
                           'unique_visitors', (select count(distinct nullif(visitor_hash, '')) from clean where to_char(clicked_at at time zone 'America/Toronto', 'YYYY-MM-DD') = to_char(g::date, 'YYYY-MM-DD')),
                           'search_clicks', (select count(*) from clean where is_search and to_char(clicked_at at time zone 'America/Toronto', 'YYYY-MM-DD') = to_char(g::date, 'YYYY-MM-DD')))
                       order by g::date)
                  from generate_series(v_from_date::timestamp, v_to_date::timestamp, interval '1 day') g), '[]'::jsonb),
            'by_month', coalesce((
                select jsonb_agg(jsonb_build_object('month', m, 'clicks', clicks, 'unique_visitors', uniq, 'search_clicks', sc) order by m)
                  from (select to_char(clicked_at at time zone 'America/Toronto', 'YYYY-MM') as m,
                               count(*) as clicks,
                               count(distinct nullif(visitor_hash, '')) as uniq,
                               count(*) filter (where is_search) as sc
                          from clean group by 1) s), '[]'::jsonb),
            'by_page', coalesce((
                select jsonb_agg(jsonb_build_object('page', pg, 'clicks', clicks) order by clicks desc)
                  from (select coalesce(page, case when item_kind is null then 'newsletter' else 'other' end) as pg,
                               count(*) as clicks
                          from clean group by 1) s), '[]'::jsonb))
    );
end;
$$;
revoke all on function public.wg_click_report(date, date) from public, anon;
grant execute on function public.wg_click_report(date, date) to authenticated, service_role;

create or replace function public.wg_my_business_report(
    from_input date,
    to_input date,
    business_id_input uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    v_is_staff boolean := public.wg_is_trusted_caller();
    b public.directory_listings%rowtype;
    v_has_biz boolean := false;
    d_to date := least(coalesce(to_input, (now() at time zone 'America/Toronto')::date),
                       (now() at time zone 'America/Toronto')::date);
    d_from date;
    v_from timestamptz;
    v_to timestamptz;
begin
    if v_is_staff then
        if business_id_input is not null then
            select d.* into b from public.directory_listings d where d.id = business_id_input;
            v_has_biz := found;
        end if;
    else
        select d.* into b
          from public.business_accounts a
          join public.directory_listings d on d.id = a.business_id
         where a.user_id = auth.uid();
        if not found then
            return jsonb_build_object('linked', false, 'viewer_role', 'merchant');
        end if;
        v_has_biz := true;
    end if;

    d_from := greatest(coalesce(from_input, d_to - 29), d_to - 365);
    if d_from > d_to then d_from := d_to; end if;
    v_from := d_from::timestamp at time zone 'America/Toronto';
    v_to := (d_to + 1)::timestamp at time zone 'America/Toronto';

    return (
        with spots as (
            select s.* from public.search_sponsors s
             where (not v_has_biz) or s.business_id = b.id
        ), listings as (
            select e.id from public.vendor_events e
             where (not v_has_biz) or lower(btrim(e.business_name)) = lower(btrim(b.name))
        ), gal as (
            select hg.* from public.home_gallery hg
             where (not v_has_biz) or hg.business_id = b.id
                or (coalesce(hg.sponsor_name, '') <> '' and lower(btrim(hg.sponsor_name)) = lower(btrim(b.name)))
        ), gstats as (
            select g.day, to_char(g.day::timestamp, 'YYYY-MM') as month, g.photo_id, g.impressions, g.clicks
              from public.gallery_daily_stats g
             where g.day >= d_from and g.day <= d_to
               and g.photo_id in (select id from gal)
        ), dv as (
            select v.day, to_char(v.day::timestamp, 'YYYY-MM') as month, v.views
              from public.listing_daily_views v
             where v.day >= d_from and v.day <= d_to
               and (
                   (not v_has_biz)
                   or v.business_id = b.id
                   or (v.item_kind = 'directory' and v.item_id = b.id)
                   or (v.item_kind = 'listing' and v.item_id in (select id from listings))
               )
        ), raw_c as (
            select k.*,
                   (k.clicked_at at time zone 'America/Toronto')::date as day,
                   to_char(k.clicked_at at time zone 'America/Toronto', 'YYYY-MM') as month,
                   (k.item_kind in ('search_sponsor', 'search_result', 'search')
                    or coalesce(k.page, '') in ('home-search', 'discovery', 'search', 'search-results')) as is_search
              from public.link_clicks k
             where k.clicked_at >= v_from and k.clicked_at < v_to
               and not (coalesce(k.page, '') ~* '(^|/|_|-)(staff|admin|hamper-admin)(/|$|_|-)'
                     or coalesce(k.target_url, '') ~* '(/staff/|/admin(/|$|\?)|/hamper/admin\.html)')
               and (
                   (not v_has_biz)
                   or (k.item_kind = 'search_sponsor' and k.item_id in (select id from spots))
                   or (k.item_kind = 'directory' and k.item_id = b.id)
                   or (k.item_kind = 'listing' and k.item_id in (select id from listings))
                   or (k.item_kind = 'search_result' and (k.item_id = b.id or k.item_id in (select id from listings) or lower(btrim(k.source_name)) = lower(btrim(b.name))))
                   or (k.item_kind is null and lower(btrim(k.source_name)) = lower(btrim(b.name)))
               )
        ), imp as (
            select (i.viewed_at at time zone 'America/Toronto')::date as day,
                   to_char(i.viewed_at at time zone 'America/Toronto', 'YYYY-MM') as month,
                   i.sponsor_id
              from public.sponsor_impressions i
             where i.viewed_at >= v_from and i.viewed_at < v_to
               and i.sponsor_id in (select id from spots)
               and not (coalesce(i.page, '') ~* '(^|/|_|-)(staff|admin|hamper-admin)(/|$|_|-)')
        )
        select jsonb_build_object(
            'linked', true,
            'viewer_role', case when v_is_staff then 'admin' else 'merchant' end,
            'business', case when v_has_biz
                then jsonb_build_object('id', b.id, 'name', b.name, 'slug', b.slug, 'weekly_report_enabled', coalesce(b.weekly_report_enabled, true), 'monthly_report_enabled', coalesce(b.monthly_report_enabled, true))
                else jsonb_build_object('id', null, 'name', 'All Businesses (Site Overview)', 'slug', null, 'weekly_report_enabled', true, 'monthly_report_enabled', true)
            end,
            'businesses_list', case when v_is_staff then coalesce((
                select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'slug', d.slug) order by d.name)
                  from public.directory_listings d
                 where d.status = 'approved'
            ), '[]'::jsonb) else '[]'::jsonb end,
            'from', d_from, 'to', d_to,
            'totals', jsonb_build_object(
                'total_clicks', (select count(*) from raw_c) + coalesce((select sum(clicks) from gstats), 0),
                'views', coalesce((select sum(views) from dv), 0),
                'gallery_impressions', coalesce((select sum(impressions) from gstats), 0),
                'gallery_clicks', coalesce((select sum(clicks) from gstats), 0),
                'gallery_ctr', case when coalesce((select sum(impressions) from gstats), 0) > 0
                    then round((coalesce((select sum(clicks)::numeric from gstats), 0) / (select sum(impressions)::numeric from gstats)) * 100.0, 1)
                    else 0.0 end,
                'search_clicks', (select count(*) from raw_c where is_search),
                'sponsored_clicks', (select count(*) from raw_c where item_kind = 'search_sponsor'),
                'sponsored_impressions', (select count(*) from imp),
                'sponsored_ctr', (
                    case when (select count(*) from imp) > 0
                         then round(((select count(*)::numeric from raw_c where item_kind = 'search_sponsor') / (select count(*)::numeric from imp)) * 100.0, 1)
                         else 0.0 end
                ),
                'sponsored', (select count(*) from raw_c where item_kind = 'search_sponsor'),
                'business_page', (select count(*) from raw_c where not is_search and item_kind = 'directory'),
                'listings', (select count(*) from raw_c where not is_search and item_kind = 'listing'),
                'newsletter', (select count(*) from raw_c where not is_search and item_kind is null)
            ),
            'spots', coalesce((
                select jsonb_agg(jsonb_build_object(
                           'id', s.id, 'keyword', s.keyword, 'target_kind', s.target_kind,
                           'search_query', s.search_query, 'website_url', s.website_url,
                           'starts_at', s.starts_at, 'ends_at', s.ends_at, 'active', s.active,
                           'impressions', (select count(*) from imp where imp.sponsor_id = s.id),
                           'clicks', (select count(*) from raw_c where raw_c.item_kind = 'search_sponsor' and raw_c.item_id = s.id),
                           'ctr', case when (select count(*) from imp where imp.sponsor_id = s.id) > 0
                                then round(((select count(*)::numeric from raw_c where raw_c.item_kind = 'search_sponsor' and raw_c.item_id = s.id) /
                                            (select count(*)::numeric from imp where imp.sponsor_id = s.id)) * 100.0, 1)
                                else 0.0 end)
                       order by s.starts_at desc)
                  from spots s), '[]'::jsonb),
            'gallery_spots', coalesce((
                select jsonb_agg(jsonb_build_object(
                           'id', hg.id, 'label', coalesce(nullif(hg.sponsor_name, ''), hg.hover_text),
                           'is_sponsored', hg.is_sponsored,
                           'impressions', coalesce((select sum(impressions) from gstats where gstats.photo_id = hg.id), 0),
                           'clicks', coalesce((select sum(clicks) from gstats where gstats.photo_id = hg.id), 0),
                           'ctr', case when coalesce((select sum(impressions) from gstats where gstats.photo_id = hg.id), 0) > 0
                                then round((coalesce((select sum(clicks)::numeric from gstats where gstats.photo_id = hg.id), 0) /
                                            (select sum(impressions)::numeric from gstats where gstats.photo_id = hg.id)) * 100.0, 1)
                                else 0.0 end)
                       order by hg.sort_order asc)
                  from gal hg), '[]'::jsonb),
            'search_items', coalesce((
                select jsonb_agg(item order by (item->>'clicks')::int desc)
                  from (
                      select jsonb_build_object(
                                 'title', article_title,
                                 'business', source_name,
                                 'kind', coalesce(item_kind, 'search_result'),
                                 'page', min(coalesce(page, 'search-results')),
                                 'target_url', min(target_url),
                                 'clicks', count(*),
                                 'unique_visitors', count(distinct nullif(visitor_hash, '')),
                                 'last_click', max(clicked_at)) as item
                        from raw_c
                       where is_search
                       group by article_title, source_name, item_kind, item_id
                  ) s), '[]'::jsonb),
            'listing_items', coalesce((
                select jsonb_agg(item order by (item->>'clicks')::int desc)
                  from (
                      select jsonb_build_object(
                                 'title', article_title,
                                 'business', source_name,
                                 'kind', coalesce(item_kind, 'newsletter'),
                                 'target_url', min(target_url),
                                 'clicks', count(*),
                                 'unique_visitors', count(distinct nullif(visitor_hash, '')),
                                 'last_click', max(clicked_at)) as item
                        from raw_c
                       where not is_search
                       group by article_title, source_name, item_kind, item_id
                  ) l), '[]'::jsonb),
            'daily', (
                select jsonb_agg(jsonb_build_object(
                           'day', g::date,
                           'views', coalesce((select sum(views) from dv where dv.day = g::date), 0),
                           'gallery_impressions', coalesce((select sum(impressions) from gstats where gstats.day = g::date), 0),
                           'gallery_clicks', coalesce((select sum(clicks) from gstats where gstats.day = g::date), 0),
                           'search_clicks', (select count(*) from raw_c where raw_c.day = g::date and is_search),
                           'sponsored_clicks', (select count(*) from raw_c where raw_c.day = g::date and item_kind = 'search_sponsor'),
                           'sponsored_impressions', (select count(*) from imp where imp.day = g::date),
                           'sponsored', (select count(*) from raw_c where raw_c.day = g::date and item_kind = 'search_sponsor'),
                           'business_page', (select count(*) from raw_c where raw_c.day = g::date and not is_search and item_kind = 'directory'),
                           'listings', (select count(*) from raw_c where raw_c.day = g::date and not is_search and item_kind = 'listing'),
                           'newsletter', (select count(*) from raw_c where raw_c.day = g::date and not is_search and item_kind is null))
                       order by g)
                  from generate_series(d_from::timestamp, d_to::timestamp, interval '1 day') g),
            'monthly', coalesce((
                select jsonb_agg(jsonb_build_object(
                           'month', m,
                           'views', coalesce((select sum(views) from dv where dv.month = m), 0),
                           'gallery_impressions', coalesce((select sum(impressions) from gstats where gstats.month = m), 0),
                           'gallery_clicks', coalesce((select sum(clicks) from gstats where gstats.month = m), 0),
                           'search_clicks', (select count(*) from raw_c where raw_c.month = m and is_search),
                           'sponsored_clicks', (select count(*) from raw_c where raw_c.month = m and item_kind = 'search_sponsor'),
                           'sponsored_impressions', (select count(*) from imp where imp.month = m),
                           'sponsored', (select count(*) from raw_c where raw_c.month = m and item_kind = 'search_sponsor'),
                           'business_page', (select count(*) from raw_c where raw_c.month = m and not is_search and item_kind = 'directory'),
                           'listings', (select count(*) from raw_c where raw_c.month = m and not is_search and item_kind = 'listing'),
                           'newsletter', (select count(*) from raw_c where raw_c.month = m and not is_search and item_kind is null))
                       order by m)
                  from (select to_char(m_s, 'YYYY-MM') as m
                          from generate_series(date_trunc('month', d_from), date_trunc('month', d_to), interval '1 month') m_s) months), '[]'::jsonb)
        )
    );
end;
$$;
revoke all on function public.wg_my_business_report(date, date, uuid) from public, anon;
grant execute on function public.wg_my_business_report(date, date, uuid) to authenticated, service_role;

-- ============================================================================
-- 5. WEEKLY TUE-MON ADVERTISER ROLLUP (SERVICE_ROLE ONLY)
-- ============================================================================
create or replace function public.wg_weekly_advertiser_rollup(
  p_week_start date,
  p_week_end date,
  p_cadence text default 'weekly'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := p_week_start::timestamp at time zone 'America/Toronto';
  v_to timestamptz := (p_week_end + 1)::timestamp at time zone 'America/Toronto';
  v_cad text := lower(trim(coalesce(p_cadence, 'weekly')));
  v_month_key text := to_char(p_week_start, 'YYYY-MM');
  r record;
  v_tok text;
  v_out jsonb := '[]'::jsonb;
begin
  -- Ensure every deliverable business/account/submitter email has a pref row with unsubscribe_token
  for r in (
    with recipients as (
      select distinct on (lower(btrim(email)))
             lower(btrim(email)) as email,
             business_id,
             business_name,
             weekly_enabled,
             monthly_enabled,
             is_admin_user
        from (
          select d.contact_email as email, d.id as business_id, d.name as business_name,
                 d.weekly_report_enabled as weekly_enabled, d.monthly_report_enabled as monthly_enabled,
                 false as is_admin_user
            from public.directory_listings d
           where d.status = 'approved'
             and coalesce(btrim(d.contact_email), '') ~ '@'
             and lower(btrim(d.contact_email)) not like 'crawler@%'
          union all
          select u.email, d.id as business_id, d.name as business_name,
                 d.weekly_report_enabled as weekly_enabled, d.monthly_report_enabled as monthly_enabled,
                 false as is_admin_user
            from public.business_accounts a
            join auth.users u on u.id = a.user_id
            join public.directory_listings d on d.id = a.business_id
           where coalesce(btrim(u.email), '') ~ '@'
             and lower(btrim(u.email)) not like 'crawler@%'
          union all
          select e.submitter_email as email,
                 (select d.id from public.directory_listings d where d.status = 'approved' and lower(btrim(d.name)) = lower(btrim(e.business_name)) limit 1) as business_id,
                 coalesce(nullif(btrim(e.business_name), ''), e.title) as business_name,
                 false as weekly_enabled,
                 false as monthly_enabled,
                 false as is_admin_user
            from public.vendor_events e
           where e.status = 'approved'
             and coalesce(btrim(e.submitter_email), '') ~ '@'
             and lower(btrim(e.submitter_email)) not like 'crawler@%'
          union all
          select u.email, null::uuid as business_id, 'Site Admin Summary'::text as business_name,
                 true as weekly_enabled,
                 true as monthly_enabled,
                 true as is_admin_user
            from public.user_profiles up
            join auth.users u on u.id = up.id
           where (up.is_admin = true or lower(coalesce(up.role, '')) in ('admin', 'super_admin', 'staff'))
             and coalesce(btrim(u.email), '') ~ '@'
             and lower(btrim(u.email)) not like 'crawler@%'
        ) u
       order by lower(btrim(email)), business_id nulls last, is_admin_user desc
    )
    select rec.*,
           coalesce(
             p.subscribed,
             rec.is_admin_user or rec.weekly_enabled or public.wg_is_active_advertiser(rec.business_id, rec.business_name)
           ) as is_weekly_sub,
           coalesce(
             p.monthly_subscribed,
             rec.is_admin_user or rec.monthly_enabled or public.wg_is_active_advertiser(rec.business_id, rec.business_name)
           ) as is_monthly_sub,
           p.last_sent_week_end,
           p.last_sent_month
      from recipients rec
      left join public.advertiser_report_prefs p on p.email = rec.email
     where rec.email not like 'crawler@%'
  ) loop
    insert into public.advertiser_report_prefs (email, business_id, subscribed, monthly_subscribed, updated_by)
    values (r.email, r.business_id, r.is_weekly_sub, r.is_monthly_sub, 'rollup')
    on conflict (email) do nothing;

    select unsubscribe_token into v_tok from public.advertiser_report_prefs where email = r.email;

    if (v_cad = 'weekly' and r.is_weekly_sub and (r.last_sent_week_end is null or r.last_sent_week_end < p_week_end))
       or (v_cad = 'monthly' and r.is_monthly_sub and (r.last_sent_month is null or r.last_sent_month <> v_month_key)) then
      declare
        v_views bigint := 0;
        v_clicks bigint := 0;
        v_imp bigint := 0;
      begin
        select coalesce(sum(v.views), 0) into v_views
          from public.listing_daily_views v
         where v.day >= p_week_start and v.day <= p_week_end
           and (
             (r.business_id is not null and (v.business_id = r.business_id or (v.item_kind = 'directory' and v.item_id = r.business_id)))
             or (r.business_id is null and v.item_kind = 'listing' and v.item_id in (
                 select id from public.vendor_events ve where lower(btrim(ve.submitter_email)) = r.email
             ))
           );

        select count(*) into v_clicks
          from public.link_clicks k
         where k.clicked_at >= v_from and k.clicked_at < v_to
           and (
             (r.business_id is not null and (
                 (k.item_kind = 'directory' and k.item_id = r.business_id)
                 or (k.item_kind = 'search_sponsor' and k.item_id in (select id from public.search_sponsors where business_id = r.business_id))
                 or lower(btrim(k.source_name)) = lower(btrim(r.business_name))
             ))
             or (r.business_id is null and k.item_id in (
                 select id from public.vendor_events ve where lower(btrim(ve.submitter_email)) = r.email
             ))
           );

        -- Quick search sponsor impressions + gallery impressions
        select
          coalesce((select count(*) from public.sponsor_impressions si
                     where si.viewed_at >= v_from and si.viewed_at < v_to
                       and r.business_id is not null
                       and si.sponsor_id in (select id from public.search_sponsors where business_id = r.business_id)), 0)
          +
          coalesce((select sum(gs.impressions) from public.gallery_daily_stats gs
                      join public.home_gallery hg on hg.id = gs.photo_id
                     where gs.day >= p_week_start and gs.day <= p_week_end
                       and r.business_id is not null
                       and (hg.business_id = r.business_id or lower(btrim(coalesce(hg.sponsor_name, ''))) = lower(btrim(r.business_name)))), 0)
        into v_imp;

        select v_clicks + coalesce((
          select sum(gs.clicks) from public.gallery_daily_stats gs
            join public.home_gallery hg on hg.id = gs.photo_id
           where gs.day >= p_week_start and gs.day <= p_week_end
             and r.business_id is not null
             and (hg.business_id = r.business_id or lower(btrim(coalesce(hg.sponsor_name, ''))) = lower(btrim(r.business_name)))
        ), 0) into v_clicks;

        v_out := v_out || jsonb_build_object(
          'email', r.email,
          'business_id', r.business_id,
          'business_name', r.business_name,
          'impressions', v_imp,
          'views', v_views,
          'clicks', v_clicks,
          'unsubscribe_token', v_tok
        );
      end;
    end if;
  end loop;

  return v_out;
end;
$$;

revoke all on function public.wg_weekly_advertiser_rollup(date, date, text) from public, anon, authenticated;
grant execute on function public.wg_weekly_advertiser_rollup(date, date, text) to service_role;

-- Default ON for current non-press-release advertisers (Quick Search, Photo Gallery, Newsletter Ads)
update public.directory_listings d
   set weekly_report_enabled = true,
       monthly_report_enabled = true
 where public.wg_is_active_advertiser(d.id, d.name);

commit;
