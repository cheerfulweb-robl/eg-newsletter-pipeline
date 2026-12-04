-- Fix wg_weekly_advertiser_rollup: user_profiles has role & active, not is_admin.
-- Fixes HTTP 400 (ERROR 42703: column up.is_admin does not exist) in send_weekly_advertiser_reports.py.

begin;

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
           where (coalesce(up.active, true) = true and lower(coalesce(up.role, '')) in ('admin', 'super_admin', 'staff'))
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

commit;
