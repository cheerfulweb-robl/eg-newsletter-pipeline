-- 20270119_press_release_reporting.sql
-- Adds daily, weekly, and monthly reporting for press_articles (all OFF by default).
-- Safe to re-run (idempotent).

begin;

create table if not exists public.listing_daily_views (
  day date not null,
  item_kind text not null check (item_kind in ('listing', 'directory', 'partner', 'press')),
  item_id uuid not null,
  business_id uuid references public.directory_listings(id) on delete set null,
  views integer not null default 0,
  primary key (day, item_kind, item_id)
);

alter table public.press_articles
  add column if not exists view_count integer not null default 0,
  add column if not exists daily_report_enabled boolean not null default false,
  add column if not exists weekly_report_enabled boolean not null default false,
  add column if not exists monthly_report_enabled boolean not null default false,
  add column if not exists contact_email text;

alter table public.listing_daily_views
  drop constraint if exists listing_daily_views_item_kind_check;

alter table public.listing_daily_views
  add constraint listing_daily_views_item_kind_check
  check (item_kind in ('listing', 'directory', 'partner', 'press'));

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
  elsif target_table = 'press_articles' then
    update public.press_articles
      set view_count = coalesce(view_count, 0) + 1
      where id = target_id;
    if found then
      v_kind := 'press';
      select d.id into v_biz_id
        from public.press_articles pa
        join public.directory_listings d
          on d.status = 'approved'
         and lower(btrim(d.name)) = lower(btrim(pa.business_name))
       where pa.id = target_id
       limit 1;
    end if;
  end if;

  if v_kind is not null then
    insert into public.listing_daily_views (day, item_kind, item_id, business_id, views)
    values (v_day, v_kind, target_id, v_biz_id, 1)
    on conflict (day, item_kind, item_id) do update
      set views = public.listing_daily_views.views + 1,
          business_id = coalesce(public.listing_daily_views.business_id, excluded.business_id);
  end if;
end;
$$;

revoke all on function public.increment_listing_impression(text, uuid) from public;
grant execute on function public.increment_listing_impression(text, uuid) to anon, authenticated, service_role;

create or replace function public.wg_set_press_report_pref(
  article_id_input uuid,
  cadence_input text,
  subscribed_input boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cad text := lower(trim(coalesce(cadence_input, '')));
  v_sub boolean := coalesce(subscribed_input, false);
begin
  if not public.wg_is_trusted_caller() then
    return jsonb_build_object('ok', false, 'error', 'Admin access required');
  end if;
  if article_id_input is null or v_cad not in ('daily', 'weekly', 'monthly') then
    return jsonb_build_object('ok', false, 'error', 'Invalid press report parameters');
  end if;

  if v_cad = 'daily' then
    update public.press_articles set daily_report_enabled = v_sub where id = article_id_input;
  elsif v_cad = 'weekly' then
    update public.press_articles set weekly_report_enabled = v_sub where id = article_id_input;
  else
    update public.press_articles set monthly_report_enabled = v_sub where id = article_id_input;
  end if;

  return jsonb_build_object('ok', true, 'article_id', article_id_input, 'cadence', v_cad, 'subscribed', v_sub);
end;
$$;

revoke all on function public.wg_set_press_report_pref(uuid, text, boolean) from public, anon;
grant execute on function public.wg_set_press_report_pref(uuid, text, boolean) to authenticated, service_role;

create or replace function public.wg_press_release_report_rollup(
  p_start_date date,
  p_end_date date,
  p_cadence text default 'daily'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := p_start_date::timestamp at time zone 'America/Toronto';
  v_to timestamptz := (p_end_date + 1)::timestamp at time zone 'America/Toronto';
  v_cad text := lower(trim(coalesce(p_cadence, 'daily')));
  r record;
  v_views bigint;
  v_clicks bigint;
  v_out jsonb := '[]'::jsonb;
begin
  if v_cad not in ('daily', 'weekly', 'monthly') then
    return '[]'::jsonb;
  end if;

  for r in (
    select pa.id,
           pa.title,
           pa.slug,
           pa.business_name,
           lower(btrim(coalesce(nullif(btrim(pa.contact_email), ''), d.contact_email, ''))) as email
      from public.press_articles pa
      left join public.directory_listings d
        on d.status = 'approved'
       and lower(btrim(d.name)) = lower(btrim(pa.business_name))
     where pa.status = 'published'
       and (
         (v_cad = 'daily' and pa.daily_report_enabled = true)
         or (v_cad = 'weekly' and pa.weekly_report_enabled = true)
         or (v_cad = 'monthly' and pa.monthly_report_enabled = true)
       )
  ) loop
    if r.email is null or r.email = '' or r.email not like '%@%' or r.email like 'crawler@%' then
      continue;
    end if;

    select coalesce(sum(v.views), 0) into v_views
      from public.listing_daily_views v
     where v.day >= p_start_date
       and v.day <= p_end_date
       and v.item_kind = 'press'
       and v.item_id = r.id;

    select count(*) into v_clicks
      from public.link_clicks k
     where k.clicked_at >= v_from
       and k.clicked_at < v_to
       and (
         k.item_id = r.id
         or k.target_url ilike ('%/press/' || r.slug || '%')
       );

    v_out := v_out || jsonb_build_object(
      'article_id', r.id,
      'title', r.title,
      'slug', r.slug,
      'business_name', r.business_name,
      'email', r.email,
      'views', coalesce(v_views, 0),
      'clicks', coalesce(v_clicks, 0)
    );
  end loop;

  return v_out;
end;
$$;

revoke all on function public.wg_press_release_report_rollup(date, date, text) from public, anon, authenticated;
grant execute on function public.wg_press_release_report_rollup(date, date, text) to service_role;

commit;
