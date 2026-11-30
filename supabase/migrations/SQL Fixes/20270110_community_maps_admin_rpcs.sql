-- 20270110_community_maps_admin_rpcs.sql
-- Bite 3: Admin moderation RPCs (service_role only, called by maps-admin Edge Function).
-- Safe to re-run (idempotent). Run in Georgina Supabase SQL Editor (dtyyptbqbwvwxvtexenr).

begin;

create or replace function public.cm_rpc_admin_list(
  p_season_slug text default 'light-up-york-region-2026'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_submissions jsonb;
  v_displays jsonb;
  v_reports jsonb;
begin
  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb)
  into v_submissions
  from (
    select
      s.id,
      s.status,
      s.nomination_kind,
      s.source_site_id,
      s.title,
      s.description,
      s.features,
      s.viewing_hours,
      s.created_at,
      l.normalized_address,
      l.private_address,
      l.street_name,
      l.lat,
      l.lon,
      c.slug as community_slug,
      c.name as community_name,
      c.municipality,
      coalesce(
        (select con.scope from community_maps.consents con where con.submission_id = s.id and con.revoked_at is null order by con.granted_at desc limit 1),
        'street_only'
      ) as consent_scope,
      coalesce(
        (select jsonb_agg(jsonb_build_object('id', p.id, 'private_key', p.private_key, 'public_url', p.public_url, 'status', p.status, 'alt_text', p.alt_text))
         from community_maps.photos p where p.submission_id = s.id),
        '[]'::jsonb
      ) as photos
    from community_maps.submissions s
    join community_maps.seasons se on se.id = s.season_id
    join community_maps.locations l on l.id = s.location_id
    join community_maps.communities c on c.id = l.community_id
    where se.slug = p_season_slug
      and s.status in ('pending_review', 'pending_consent', 'pending_email', 'approved', 'rejected', 'hidden')
    limit 200
  ) t;

  select coalesce(jsonb_agg(row_to_json(d) order by d.created_at desc), '[]'::jsonb)
  into v_displays
  from (
    select
      disp.id,
      disp.slug,
      disp.title,
      disp.status,
      disp.public_precision,
      disp.public_address_label,
      disp.public_lat,
      disp.public_lon,
      disp.confirm_count,
      disp.last_confirmed_at,
      disp.created_at,
      c.name as community_name,
      c.municipality
    from community_maps.displays disp
    join community_maps.seasons se on se.id = disp.season_id
    join community_maps.locations l on l.id = disp.location_id
    join community_maps.communities c on c.id = l.community_id
    where se.slug = p_season_slug
    limit 200
  ) d;

  select coalesce(jsonb_agg(row_to_json(r) order by r.created_at desc), '[]'::jsonb)
  into v_reports
  from (
    select
      rep.id,
      rep.display_id,
      rep.reason,
      rep.status,
      rep.private_details,
      rep.created_at,
      disp.title as display_title,
      disp.public_address_label
    from community_maps.reports rep
    join community_maps.displays disp on disp.id = rep.display_id
    where rep.status in ('open', 'reviewing')
    limit 100
  ) r;

  return jsonb_build_object(
    'ok', true,
    'submissions', v_submissions,
    'displays', v_displays,
    'reports', v_reports
  );
end;
$$;

create or replace function public.cm_rpc_admin_moderate(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_action text := lower(trim(coalesce(p_payload->>'action', '')));
  v_actor uuid := nullif(trim(coalesce(p_payload->>'actor_id', '')), '')::uuid;
  v_sub_id uuid := nullif(trim(coalesce(p_payload->>'submission_id', '')), '')::uuid;
  v_disp_id uuid := nullif(trim(coalesce(p_payload->>'display_id', '')), '')::uuid;
  v_reason text := left(trim(coalesce(p_payload->>'reason', '')), 250);
  v_sub record;
  v_loc record;
  v_comm record;
  v_consent text;
  v_prec text;
  v_addr_label text;
  v_pub_lat double precision;
  v_pub_lon double precision;
  v_slug text;
  v_new_disp_id uuid;
begin
  if v_action = 'approve' and v_sub_id is not null then
    select * into v_sub from community_maps.submissions where id = v_sub_id;
    if v_sub.id is null then
      return jsonb_build_object('ok', false, 'error', 'Submission not found.');
    end if;
    select * into v_loc from community_maps.locations where id = v_sub.location_id;
    select * into v_comm from community_maps.communities where id = v_loc.community_id;
    select scope into v_consent from community_maps.consents
      where submission_id = v_sub_id and revoked_at is null
      order by granted_at desc limit 1;

    if v_consent = 'exact_address' or v_loc.location_kind in ('street', 'public_attraction', 'business') then
      v_prec := 'exact';
      v_addr_label := coalesce(nullif(trim(coalesce(p_payload->>'public_address_label', '')), ''), v_loc.private_address);
      v_pub_lat := v_loc.lat;
      v_pub_lon := v_loc.lon;
    else
      -- Privacy guard: never expose exact residential house number without homeowner consent
      v_prec := 'street';
      v_addr_label := coalesce(
        nullif(v_loc.street_name, ''),
        regexp_replace(v_loc.private_address, '^\s*\d+[A-Za-z]?\s+', '')
      ) || ' (' || v_comm.name || ')';
      v_pub_lat := round(v_loc.lat::numeric, 3)::double precision;
      v_pub_lon := round(v_loc.lon::numeric, 3)::double precision;
    end if;

    v_slug := regexp_replace(lower(coalesce(nullif(p_payload->>'title', ''), v_sub.title)), '[^a-z0-9]+', '-', 'g');
    v_slug := trim(both '-' from left(v_slug, 48)) || '-' || substr(v_sub_id::text, 1, 6);

    update community_maps.submissions
    set status = 'approved',
        title = coalesce(nullif(trim(coalesce(p_payload->>'title', '')), ''), title),
        description = coalesce(nullif(trim(coalesce(p_payload->>'description', '')), ''), description),
        updated_at = now()
    where id = v_sub_id;

    insert into community_maps.displays (
      location_id, season_id, submission_id, slug, public_precision,
      public_address_label, public_lat, public_lon, title, description, features, viewing_hours, status
    ) values (
      v_sub.location_id, v_sub.season_id, v_sub.id, v_slug, v_prec,
      v_addr_label, v_pub_lat, v_pub_lon,
      coalesce(nullif(trim(coalesce(p_payload->>'title', '')), ''), v_sub.title),
      coalesce(nullif(trim(coalesce(p_payload->>'description', '')), ''), v_sub.description),
      v_sub.features, v_sub.viewing_hours, 'approved'
    )
    on conflict (location_id, season_id) do update
      set status = 'approved',
          public_precision = excluded.public_precision,
          public_address_label = excluded.public_address_label,
          public_lat = excluded.public_lat,
          public_lon = excluded.public_lon,
          title = excluded.title,
          description = excluded.description,
          updated_at = now()
    returning id into v_new_disp_id;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'submission', v_sub_id, 'approve', v_reason);

    return jsonb_build_object('ok', true, 'display_id', v_new_disp_id, 'public_precision', v_prec);
  end if;

  if v_action in ('reject', 'block_address') and v_sub_id is not null then
    select * into v_sub from community_maps.submissions where id = v_sub_id;
    if v_sub.id is null then
      return jsonb_build_object('ok', false, 'error', 'Submission not found.');
    end if;
    update community_maps.submissions set status = 'rejected', updated_at = now() where id = v_sub_id;
    update community_maps.displays set status = 'hidden', updated_at = now() where submission_id = v_sub_id;

    if v_action = 'block_address' then
      select * into v_loc from community_maps.locations where id = v_sub.location_id;
      insert into community_maps.blocked_addresses (normalized_property_key, reason)
      values (v_loc.normalized_address, coalesce(nullif(v_reason, ''), 'Admin suppressed'))
      on conflict (normalized_property_key) do update set reason = excluded.reason;
    end if;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'submission', v_sub_id, v_action, v_reason);

    return jsonb_build_object('ok', true, 'action', v_action);
  end if;

  if v_action in ('hide', 'unhide') and v_disp_id is not null then
    update community_maps.displays
    set status = case when v_action = 'hide' then 'hidden' else 'approved' end,
        updated_at = now()
    where id = v_disp_id;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'display', v_disp_id, v_action, v_reason);

    return jsonb_build_object('ok', true, 'action', v_action);
  end if;

  if v_action = 'resolve_report' and nullif(trim(coalesce(p_payload->>'report_id', '')), '') is not null then
    update community_maps.reports
    set status = 'resolved'
    where id = (p_payload->>'report_id')::uuid;
    return jsonb_build_object('ok', true, 'action', 'resolve_report');
  end if;

  return jsonb_build_object('ok', false, 'error', 'Unsupported moderation action.');
end;
$$;

create or replace function public.cm_rpc_admin_publish_photo(
  p_photo_id uuid,
  p_display_id uuid,
  p_public_url text
)
returns void
language sql
security definer
set search_path = community_maps, public, pg_temp
as $$
  update community_maps.photos
  set status = 'approved',
      display_id = p_display_id,
      public_url = p_public_url
  where id = p_photo_id;
$$;

revoke all on function public.cm_rpc_admin_list(text) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_list(text) to service_role;

revoke all on function public.cm_rpc_admin_moderate(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_moderate(jsonb) to service_role;

revoke all on function public.cm_rpc_admin_publish_photo(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_publish_photo(uuid, uuid, text) to service_role;

commit;
