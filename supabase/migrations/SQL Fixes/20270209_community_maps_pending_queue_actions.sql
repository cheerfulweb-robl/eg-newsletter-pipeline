-- Community Maps: direct pending_review submissions (no email verification gate)
-- + admin pause and delete_submission actions in cm_rpc_admin_moderate.

create or replace function public.cm_rpc_create_submission(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_idem text := nullif(trim(coalesce(p_payload->>'idempotency_key', '')), '');
  v_existing_id uuid;
  v_community_id uuid;
  v_season_id uuid;
  v_norm_addr text := lower(regexp_replace(trim(coalesce(p_payload->>'normalized_address', '')), '\s+', ' ', 'g'));
  v_priv_addr text := left(trim(coalesce(p_payload->>'private_address', '')), 250);
  v_street_name text := left(nullif(trim(coalesce(p_payload->>'street_name', '')), ''), 160);
  v_lat double precision := (p_payload->>'lat')::double precision;
  v_lon double precision := (p_payload->>'lon')::double precision;
  v_loc_kind text := coalesce(nullif(trim(coalesce(p_payload->>'location_kind', '')), ''), 'residential');
  v_nom_kind text := coalesce(nullif(trim(coalesce(p_payload->>'nomination_kind', '')), ''), 'homeowner');
  v_email_hash text := trim(coalesce(p_payload->>'email_hash', ''));
  v_site_id text := left(coalesce(nullif(trim(coalesce(p_payload->>'source_site_id', '')), ''), 'welcomegeorgina.ca'), 100);
  v_title text := left(trim(coalesce(p_payload->>'title', '')), 140);
  v_desc text := left(trim(coalesce(p_payload->>'description', '')), 1500);
  v_hours text := left(nullif(trim(coalesce(p_payload->>'viewing_hours', '')), ''), 160);
  v_features jsonb := coalesce(p_payload->'features', '[]'::jsonb);
  v_evidence jsonb := coalesce(p_payload->'evidence', '{}'::jsonb);
  v_consent_exact boolean := coalesce((p_payload->>'consent_exact_address')::boolean, false);
  v_loc_id uuid;
  v_contrib_id uuid;
  v_sub_id uuid;
begin
  if v_idem is not null then
    select id into v_existing_id from community_maps.submissions where idempotency_key = v_idem;
    if v_existing_id is not null then
      return jsonb_build_object('ok', true, 'duplicate_idempotency', true, 'submission_id', v_existing_id);
    end if;
  end if;

  if exists (
    select 1 from community_maps.blocked_addresses b
    where b.normalized_property_key = v_norm_addr
      and (b.expires_at is null or b.expires_at > now())
  ) then
    return jsonb_build_object('ok', false, 'error', 'This address cannot be submitted at this time.');
  end if;

  select id into v_community_id
  from community_maps.communities
  where slug = (p_payload->>'community_slug') and active = true
  limit 1;
  if v_community_id is null then
    return jsonb_build_object('ok', false, 'error', 'Unknown or inactive community.');
  end if;

  select id into v_season_id
  from community_maps.seasons
  where slug = coalesce(nullif(p_payload->>'season_slug', ''), 'light-up-york-region-2026')
    and status = 'active'
  limit 1;
  if v_season_id is null then
    return jsonb_build_object('ok', false, 'error', 'No active season found.');
  end if;

  insert into community_maps.contributors (email_hash)
  values (v_email_hash)
  on conflict (email_hash) do update set email_hash = excluded.email_hash
  returning id into v_contrib_id;

  insert into community_maps.locations (community_id, normalized_address, private_address, street_name, lat, lon, location_kind)
  values (v_community_id, v_norm_addr, v_priv_addr, v_street_name, v_lat, v_lon, v_loc_kind)
  on conflict (normalized_address, community_id) do update
    set lat = excluded.lat,
        lon = excluded.lon,
        updated_at = now()
  returning id into v_loc_id;

  insert into community_maps.submissions (
    location_id, season_id, contributor_id, source_site_id, nomination_kind,
    status, title, description, features, viewing_hours, evidence, idempotency_key
  ) values (
    v_loc_id, v_season_id, v_contrib_id, v_site_id, v_nom_kind,
    'pending_review', v_title, v_desc, v_features, v_hours, v_evidence, v_idem
  )
  returning id into v_sub_id;

  insert into community_maps.consents (submission_id, scope, method, private_evidence)
  values (
    v_sub_id,
    case when v_nom_kind = 'homeowner' and v_consent_exact then 'exact_address' else 'street_only' end,
    case when v_nom_kind = 'homeowner' then 'homeowner_opt_in' else 'email_token' end,
    jsonb_build_object('source_site_id', v_site_id, 'consent_exact_address', v_consent_exact)
  );

  return jsonb_build_object('ok', true, 'submission_id', v_sub_id, 'status', 'pending_review');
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

  if v_action = 'pause' and v_sub_id is not null then
    select * into v_sub from community_maps.submissions where id = v_sub_id;
    if v_sub.id is null then
      return jsonb_build_object('ok', false, 'error', 'Submission not found.');
    end if;
    update community_maps.submissions set status = 'hidden', updated_at = now() where id = v_sub_id;
    update community_maps.displays set status = 'hidden', updated_at = now() where submission_id = v_sub_id;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'submission', v_sub_id, 'pause', v_reason);

    return jsonb_build_object('ok', true, 'action', 'pause', 'submission_id', v_sub_id);
  end if;

  if v_action = 'delete_submission' and v_sub_id is not null then
    select * into v_sub from community_maps.submissions where id = v_sub_id;
    if v_sub.id is null then
      return jsonb_build_object('ok', false, 'error', 'Submission not found.');
    end if;
    delete from community_maps.displays where submission_id = v_sub_id;
    delete from community_maps.submissions where id = v_sub_id;

    insert into community_maps.moderation_log (actor_id, target_type, target_id, action, reason)
    values (v_actor, 'submission', v_sub_id, 'delete_submission', v_reason);

    return jsonb_build_object('ok', true, 'action', 'delete_submission', 'submission_id', v_sub_id);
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

revoke all on function public.cm_rpc_create_submission(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_create_submission(jsonb) to service_role;

revoke all on function public.cm_rpc_admin_moderate(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_moderate(jsonb) to service_role;
