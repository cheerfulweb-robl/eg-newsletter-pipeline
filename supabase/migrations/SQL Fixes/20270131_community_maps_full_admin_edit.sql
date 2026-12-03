-- 20270131_community_maps_full_admin_edit.sql
-- Returns ALL submitted & display fields + photos + communities list in cm_rpc_admin_list,
-- enables editing ALL fields for displays (edit_display) and submissions (edit_submission)
-- in cm_rpc_admin_moderate (with strict lat/lon bounds, safe normalized_address conflict handling,
-- exact->street privacy enforcement, and valid 'admin_verified' consent method),
-- and allows cm_rpc_admin_moderate_photos to promote photos for hidden displays too.
-- Safe to re-run (idempotent). Shared Community Maps DB: Welcome Georgina (dtyyptbqbwvwxvtexenr).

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
  v_communities jsonb;
begin
  select coalesce(jsonb_agg(row_to_json(cm) order by cm.municipality, cm.name), '[]'::jsonb)
  into v_communities
  from (
    select slug, name, municipality
    from community_maps.communities
    where active = true
  ) cm;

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
      s.evidence,
      s.created_at,
      s.updated_at,
      l.normalized_address,
      l.private_address,
      l.street_name,
      l.location_kind,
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
    order by s.created_at desc
    limit 200
  ) t;

  select coalesce(jsonb_agg(row_to_json(d) order by d.created_at desc), '[]'::jsonb)
  into v_displays
  from (
    select
      disp.id,
      disp.submission_id,
      disp.location_id,
      disp.slug,
      disp.title,
      disp.description,
      disp.viewing_hours,
      disp.features,
      disp.status,
      disp.public_precision,
      disp.public_address_label,
      disp.public_lat,
      disp.public_lon,
      disp.confirm_count,
      disp.last_confirmed_at,
      disp.created_at,
      disp.updated_at,
      l.private_address,
      l.street_name,
      l.location_kind,
      l.lat,
      l.lon,
      c.slug as community_slug,
      c.name as community_name,
      c.municipality,
      coalesce(s.nomination_kind, 'homeowner') as nomination_kind,
      coalesce(s.source_site_id, '') as source_site_id,
      coalesce(
        (select con.scope from community_maps.consents con where con.submission_id = disp.submission_id and con.revoked_at is null order by con.granted_at desc limit 1),
        case when disp.public_precision = 'exact' then 'exact_address' else 'street_only' end
      ) as consent_scope,
      coalesce(
        (select jsonb_agg(jsonb_build_object('id', p.id, 'submission_id', p.submission_id, 'private_key', p.private_key, 'public_url', p.public_url, 'status', p.status, 'alt_text', p.alt_text))
         from community_maps.photos p
         where p.display_id = disp.id or (disp.submission_id is not null and p.submission_id = disp.submission_id)),
        '[]'::jsonb
      ) as photos
    from community_maps.displays disp
    join community_maps.seasons se on se.id = disp.season_id
    join community_maps.locations l on l.id = disp.location_id
    join community_maps.communities c on c.id = l.community_id
    left join community_maps.submissions s on s.id = disp.submission_id
    where se.slug = p_season_slug
    order by disp.created_at desc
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
    order by rep.created_at desc
    limit 100
  ) r;

  return jsonb_build_object(
    'ok', true,
    'communities', v_communities,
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
  v_disp record;
  v_loc record;
  v_comm record;
  v_new_comm_id uuid;
  v_new_comm_name text;
  v_consent text;
  v_prec text;
  v_eff_prec text;
  v_addr_label text;
  v_pub_lat double precision;
  v_pub_lon double precision;
  v_lat_txt text;
  v_lon_txt text;
  v_lat_val double precision;
  v_lon_val double precision;
  v_priv_addr text;
  v_norm_addr text;
  v_street text;
  v_nom_kind text;
  v_new_status text;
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
          features = excluded.features,
          viewing_hours = excluded.viewing_hours,
          updated_at = now()
    returning id into v_new_disp_id;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'submission', v_sub_id, 'approve', v_reason);

    return jsonb_build_object('ok', true, 'display_id', v_new_disp_id, 'public_precision', v_prec);
  end if;

  if v_action = 'edit_display' and v_disp_id is not null then
    select * into v_disp from community_maps.displays where id = v_disp_id;
    if v_disp.id is null then
      return jsonb_build_object('ok', false, 'error', 'Display not found.');
    end if;
    select * into v_loc from community_maps.locations where id = v_disp.location_id;

    v_prec := lower(trim(coalesce(p_payload->>'public_precision', '')));
    if v_prec not in ('exact', 'street') then v_prec := null; end if;
    v_eff_prec := coalesce(v_prec, v_disp.public_precision);

    v_new_status := lower(trim(coalesce(p_payload->>'status', '')));
    if v_new_status not in ('approved', 'hidden') then v_new_status := null; end if;

    v_lat_txt := nullif(trim(coalesce(p_payload->>'lat', p_payload->>'public_lat', '')), '');
    v_lon_txt := nullif(trim(coalesce(p_payload->>'lon', p_payload->>'public_lon', '')), '');
    if v_lat_txt is not null then
      if v_lat_txt !~ '^-?\d+(\.\d+)?$' then
        return jsonb_build_object('ok', false, 'error', 'Invalid latitude format.');
      end if;
      v_lat_val := v_lat_txt::double precision;
      if v_lat_val < -90 or v_lat_val > 90 then
        return jsonb_build_object('ok', false, 'error', 'Latitude must be between -90 and 90.');
      end if;
    end if;
    if v_lon_txt is not null then
      if v_lon_txt !~ '^-?\d+(\.\d+)?$' then
        return jsonb_build_object('ok', false, 'error', 'Invalid longitude format.');
      end if;
      v_lon_val := v_lon_txt::double precision;
      if v_lon_val < -180 or v_lon_val > 180 then
        return jsonb_build_object('ok', false, 'error', 'Longitude must be between -180 and 180.');
      end if;
    end if;

    if nullif(trim(coalesce(p_payload->>'community_slug', '')), '') is not null then
      select id, name into v_new_comm_id, v_new_comm_name from community_maps.communities where slug = trim(p_payload->>'community_slug') limit 1;
    end if;
    if v_new_comm_name is null and v_loc.community_id is not null then
      select name into v_new_comm_name from community_maps.communities where id = v_loc.community_id limit 1;
    end if;

    v_priv_addr := nullif(trim(coalesce(p_payload->>'private_address', '')), '');
    v_street := nullif(trim(coalesce(p_payload->>'street_name', '')), '');
    if v_priv_addr is not null then
      v_norm_addr := lower(regexp_replace(v_priv_addr, '\s+', ' ', 'g'));
      if v_street is null then
        v_street := regexp_replace(v_priv_addr, '^\s*\d+[A-Za-z]?\s+', '');
      end if;
    end if;

    if v_disp.location_id is not null and (v_new_comm_id is not null or v_priv_addr is not null or v_street is not null or v_lat_val is not null or v_lon_val is not null) then
      begin
        update community_maps.locations
        set community_id = coalesce(v_new_comm_id, community_id),
            private_address = coalesce(v_priv_addr, private_address),
            normalized_address = coalesce(v_norm_addr, normalized_address),
            street_name = coalesce(v_street, street_name),
            lat = coalesce(v_lat_val, lat),
            lon = coalesce(v_lon_val, lon),
            updated_at = now()
        where id = v_disp.location_id;
      exception when unique_violation then
        return jsonb_build_object('ok', false, 'error', 'Another display already uses that address in this community.');
      end;
      select * into v_loc from community_maps.locations where id = v_disp.location_id;
    end if;

    v_addr_label := coalesce(nullif(trim(coalesce(p_payload->>'public_address_label', '')), ''), v_disp.public_address_label);
    if v_eff_prec = 'street' then
      -- Scrub house number if label still starts with digits matching private address
      if v_addr_label ~ '^\s*\d+[A-Za-z]?\s+' then
        v_addr_label := coalesce(nullif(v_loc.street_name, ''), regexp_replace(v_addr_label, '^\s*\d+[A-Za-z]?\s+', ''))
          || case when coalesce(v_new_comm_name, '') <> '' then ' (' || v_new_comm_name || ')' else '' end;
      end if;
      v_pub_lat := round(coalesce(v_lat_val, v_loc.lat, v_disp.public_lat)::numeric, 3)::double precision;
      v_pub_lon := round(coalesce(v_lon_val, v_loc.lon, v_disp.public_lon)::numeric, 3)::double precision;
    else
      v_pub_lat := coalesce(v_lat_val, v_loc.lat, v_disp.public_lat);
      v_pub_lon := coalesce(v_lon_val, v_loc.lon, v_disp.public_lon);
    end if;

    update community_maps.displays
    set title = coalesce(nullif(trim(coalesce(p_payload->>'title', '')), ''), title),
        description = case when p_payload ? 'description' then left(trim(coalesce(p_payload->>'description', '')), 1000) else description end,
        public_address_label = v_addr_label,
        viewing_hours = case when p_payload ? 'viewing_hours' then left(trim(coalesce(p_payload->>'viewing_hours', '')), 160) else viewing_hours end,
        public_precision = v_eff_prec,
        public_lat = v_pub_lat,
        public_lon = v_pub_lon,
        features = case when p_payload ? 'features' and jsonb_typeof(p_payload->'features') = 'array' then p_payload->'features' else features end,
        status = coalesce(v_new_status, status),
        updated_at = now()
    where id = v_disp_id;

    if v_disp.submission_id is not null then
      v_nom_kind := lower(trim(coalesce(p_payload->>'nomination_kind', '')));
      if v_nom_kind not in ('homeowner', 'community', 'business') then v_nom_kind := null; end if;

      update community_maps.submissions
      set title = coalesce(nullif(trim(coalesce(p_payload->>'title', '')), ''), title),
          description = case when p_payload ? 'description' then left(trim(coalesce(p_payload->>'description', '')), 1000) else description end,
          viewing_hours = case when p_payload ? 'viewing_hours' then left(trim(coalesce(p_payload->>'viewing_hours', '')), 160) else viewing_hours end,
          features = case when p_payload ? 'features' and jsonb_typeof(p_payload->'features') = 'array' then p_payload->'features' else features end,
          nomination_kind = coalesce(v_nom_kind, nomination_kind),
          updated_at = now()
      where id = v_disp.submission_id;

      v_consent := lower(trim(coalesce(p_payload->>'consent_scope', '')));
      if v_consent in ('exact_address', 'street_only') then
        update community_maps.consents
           set scope = v_consent
         where id = (
           select id from community_maps.consents
            where submission_id = v_disp.submission_id and revoked_at is null
            order by granted_at desc limit 1
         );
        if not found then
          insert into community_maps.consents (submission_id, scope, method, granted_at)
          values (v_disp.submission_id, v_consent, 'admin_verified', now());
        end if;
      end if;
    end if;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'display', v_disp_id, 'edit_display', v_reason);

    return jsonb_build_object('ok', true, 'action', 'edit_display', 'display_id', v_disp_id);
  end if;

  if v_action = 'edit_submission' and v_sub_id is not null then
    select * into v_sub from community_maps.submissions where id = v_sub_id;
    if v_sub.id is null then
      return jsonb_build_object('ok', false, 'error', 'Submission not found.');
    end if;

    v_nom_kind := lower(trim(coalesce(p_payload->>'nomination_kind', '')));
    if v_nom_kind not in ('homeowner', 'community', 'business') then v_nom_kind := null; end if;

    v_new_status := lower(trim(coalesce(p_payload->>'status', '')));
    if v_new_status not in ('pending_review', 'pending_consent', 'pending_email', 'approved', 'rejected', 'hidden') then
      v_new_status := null;
    end if;

    v_lat_txt := nullif(trim(coalesce(p_payload->>'lat', '')), '');
    v_lon_txt := nullif(trim(coalesce(p_payload->>'lon', '')), '');
    if v_lat_txt is not null then
      if v_lat_txt !~ '^-?\d+(\.\d+)?$' then
        return jsonb_build_object('ok', false, 'error', 'Invalid latitude format.');
      end if;
      v_lat_val := v_lat_txt::double precision;
      if v_lat_val < -90 or v_lat_val > 90 then
        return jsonb_build_object('ok', false, 'error', 'Latitude must be between -90 and 90.');
      end if;
    end if;
    if v_lon_txt is not null then
      if v_lon_txt !~ '^-?\d+(\.\d+)?$' then
        return jsonb_build_object('ok', false, 'error', 'Invalid longitude format.');
      end if;
      v_lon_val := v_lon_txt::double precision;
      if v_lon_val < -180 or v_lon_val > 180 then
        return jsonb_build_object('ok', false, 'error', 'Longitude must be between -180 and 180.');
      end if;
    end if;

    if nullif(trim(coalesce(p_payload->>'community_slug', '')), '') is not null then
      select id into v_new_comm_id from community_maps.communities where slug = trim(p_payload->>'community_slug') limit 1;
    end if;
    v_priv_addr := nullif(trim(coalesce(p_payload->>'private_address', '')), '');
    v_street := nullif(trim(coalesce(p_payload->>'street_name', '')), '');
    if v_priv_addr is not null then
      v_norm_addr := lower(regexp_replace(v_priv_addr, '\s+', ' ', 'g'));
      if v_street is null then
        v_street := regexp_replace(v_priv_addr, '^\s*\d+[A-Za-z]?\s+', '');
      end if;
    end if;

    if v_sub.location_id is not null and (v_new_comm_id is not null or v_priv_addr is not null or v_street is not null or v_lat_val is not null or v_lon_val is not null) then
      begin
        update community_maps.locations
        set community_id = coalesce(v_new_comm_id, community_id),
            private_address = coalesce(v_priv_addr, private_address),
            normalized_address = coalesce(v_norm_addr, normalized_address),
            street_name = coalesce(v_street, street_name),
            lat = coalesce(v_lat_val, lat),
            lon = coalesce(v_lon_val, lon),
            updated_at = now()
        where id = v_sub.location_id;
      exception when unique_violation then
        return jsonb_build_object('ok', false, 'error', 'Another submission or display already uses that address in this community.');
      end;
    end if;

    update community_maps.submissions
    set title = coalesce(nullif(trim(coalesce(p_payload->>'title', '')), ''), title),
        description = case when p_payload ? 'description' then left(trim(coalesce(p_payload->>'description', '')), 1000) else description end,
        viewing_hours = case when p_payload ? 'viewing_hours' then left(trim(coalesce(p_payload->>'viewing_hours', '')), 160) else viewing_hours end,
        features = case when p_payload ? 'features' and jsonb_typeof(p_payload->'features') = 'array' then p_payload->'features' else features end,
        nomination_kind = coalesce(v_nom_kind, nomination_kind),
        status = coalesce(v_new_status, status),
        updated_at = now()
    where id = v_sub_id;

    -- Keep any existing linked display in sync
    update community_maps.displays
    set title = coalesce(nullif(trim(coalesce(p_payload->>'title', '')), ''), title),
        description = case when p_payload ? 'description' then left(trim(coalesce(p_payload->>'description', '')), 1000) else description end,
        viewing_hours = case when p_payload ? 'viewing_hours' then left(trim(coalesce(p_payload->>'viewing_hours', '')), 160) else viewing_hours end,
        features = case when p_payload ? 'features' and jsonb_typeof(p_payload->'features') = 'array' then p_payload->'features' else features end,
        status = case when v_new_status in ('rejected', 'hidden') then 'hidden' else status end,
        updated_at = now()
    where submission_id = v_sub_id;

    v_consent := lower(trim(coalesce(p_payload->>'consent_scope', '')));
    if v_consent in ('exact_address', 'street_only') then
      update community_maps.consents
         set scope = v_consent
       where id = (
         select id from community_maps.consents
          where submission_id = v_sub_id and revoked_at is null
          order by granted_at desc limit 1
       );
      if not found then
        insert into community_maps.consents (submission_id, scope, method, granted_at)
        values (v_sub_id, v_consent, 'admin_verified', now());
      end if;
    end if;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'submission', v_sub_id, 'edit_submission', v_reason);

    return jsonb_build_object('ok', true, 'action', 'edit_submission', 'submission_id', v_sub_id);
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

create or replace function public.cm_rpc_admin_moderate_photos(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_action text := lower(trim(coalesce(p_payload->>'action', '')));
  v_actor uuid := nullif(trim(coalesce(p_payload->>'actor_id', '')), '')::uuid;
  v_sub_id uuid := nullif(trim(coalesce(p_payload->>'submission_id', '')), '')::uuid;
  v_reason text := left(trim(coalesce(p_payload->>'reason', '')), 250);
  v_photo_ids uuid[];
  v_disp_id uuid;
  v_photos jsonb;
  v_updated int := 0;
  v_pid uuid;
begin
  if v_action not in ('approve_photos', 'reject_photos') then
    return jsonb_build_object('ok', false, 'error', 'Unsupported photo moderation action.');
  end if;

  select array_agg(elem::uuid)
  into v_photo_ids
  from jsonb_array_elements_text(coalesce(p_payload->'photo_ids', '[]'::jsonb)) as elem
  where trim(elem) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  if v_photo_ids is null or array_length(v_photo_ids, 1) is null then
    return jsonb_build_object('ok', false, 'error', 'No valid photo IDs provided.');
  end if;

  if v_action = 'reject_photos' then
    update community_maps.photos
    set status = 'rejected',
        display_id = null,
        public_url = null
    where id = any(v_photo_ids)
      and (v_sub_id is null or submission_id = v_sub_id);

    get diagnostics v_updated = row_count;

    foreach v_pid in array v_photo_ids loop
      insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
      values (v_actor, 'photo', v_pid, 'reject_photo', v_reason);
    end loop;

    return jsonb_build_object('ok', true, 'action', 'reject_photos', 'updated_count', v_updated);
  end if;

  update community_maps.photos
  set status = 'approved'
  where id = any(v_photo_ids)
    and (v_sub_id is null or submission_id = v_sub_id);

  get diagnostics v_updated = row_count;

  if v_sub_id is not null then
    select id into v_disp_id
    from community_maps.displays
    where submission_id = v_sub_id
      and status in ('approved', 'hidden')
    limit 1;
  end if;

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', p.id,
      'submission_id', p.submission_id,
      'private_key', p.private_key,
      'public_url', p.public_url
    )),
    '[]'::jsonb
  )
  into v_photos
  from community_maps.photos p
  where p.id = any(v_photo_ids)
    and (v_sub_id is null or p.submission_id = v_sub_id);

  foreach v_pid in array v_photo_ids loop
    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'photo', v_pid, 'approve_photo', v_reason);
  end loop;

  return jsonb_build_object(
    'ok', true,
    'action', 'approve_photos',
    'updated_count', v_updated,
    'display_id', v_disp_id,
    'photos', v_photos
  );
end;
$$;

revoke all on function public.cm_rpc_admin_list(text) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_list(text) to service_role;

revoke all on function public.cm_rpc_admin_moderate(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_moderate(jsonb) to service_role;

revoke all on function public.cm_rpc_admin_moderate_photos(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_moderate_photos(jsonb) to service_role;

commit;
