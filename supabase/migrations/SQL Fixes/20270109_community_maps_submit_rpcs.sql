-- 20270109_community_maps_submit_rpcs.sql
-- Bite 2: Atomic service_role-only RPCs for submission, email verification, geocoding cache,
-- photo registration, and instant homeowner takedown / community confirmations.
-- Safe to re-run (idempotent). Run in Georgina Supabase SQL Editor (dtyyptbqbwvwxvtexenr).

begin;

-- 1. Rate-limit helper (atomic window counter)
create or replace function public.cm_rpc_rate_allow(
  p_key text,
  p_max int,
  p_window_seconds int default 86400
)
returns boolean
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_count int;
begin
  delete from community_maps.rate_limits where expires_at < v_now;

  insert into community_maps.rate_limits (scoped_key, window_start, hit_count, expires_at)
  values (p_key, v_now, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (scoped_key) do update
    set hit_count = case
      when community_maps.rate_limits.expires_at < v_now then 1
      else community_maps.rate_limits.hit_count + 1
    end,
    window_start = case
      when community_maps.rate_limits.expires_at < v_now then v_now
      else community_maps.rate_limits.window_start
    end,
    expires_at = case
      when community_maps.rate_limits.expires_at < v_now then v_now + make_interval(secs => p_window_seconds)
      else community_maps.rate_limits.expires_at
    end
  returning hit_count into v_count;

  return v_count <= p_max;
end;
$$;

-- 2. Geocode cache helpers
create or replace function public.cm_rpc_geocode_get(p_query_key text)
returns jsonb
language sql
stable
security definer
set search_path = community_maps, public, pg_temp
as $$
  select to_jsonb(g)
  from community_maps.geocode_cache g
  where g.query_key = p_query_key
  limit 1;
$$;

create or replace function public.cm_rpc_geocode_put(
  p_query_key text,
  p_lat double precision,
  p_lon double precision,
  p_formatted_address text,
  p_provider text default 'nominatim'
)
returns void
language sql
security definer
set search_path = community_maps, public, pg_temp
as $$
  insert into community_maps.geocode_cache (query_key, lat, lon, formatted_address, provider)
  values (p_query_key, p_lat, p_lon, p_formatted_address, p_provider)
  on conflict (query_key) do update
    set lat = excluded.lat,
        lon = excluded.lon,
        formatted_address = excluded.formatted_address,
        created_at = now();
$$;

-- 3. Atomic submission creation (checks blocked_addresses, idempotency, inserts location/contributor/submission/consent)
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
    'pending_email', v_title, v_desc, v_features, v_hours, v_evidence, v_idem
  )
  returning id into v_sub_id;

  insert into community_maps.consents (submission_id, scope, method, private_evidence)
  values (
    v_sub_id,
    case when v_nom_kind = 'homeowner' and v_consent_exact then 'exact_address' else 'street_only' end,
    case when v_nom_kind = 'homeowner' then 'homeowner_opt_in' else 'email_token' end,
    jsonb_build_object('source_site_id', v_site_id, 'consent_exact_address', v_consent_exact)
  );

  return jsonb_build_object('ok', true, 'submission_id', v_sub_id, 'status', 'pending_email');
end;
$$;

-- 4. Verify submission email -> pending_review (or pending_consent for third-party exact home)
create or replace function public.cm_rpc_verify_submission_email(p_submission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_sub record;
  v_next text;
begin
  select id, status, nomination_kind into v_sub
  from community_maps.submissions
  where id = p_submission_id;

  if v_sub.id is null then
    return jsonb_build_object('ok', false, 'error', 'Submission not found.');
  end if;
  if v_sub.status <> 'pending_email' then
    return jsonb_build_object('ok', true, 'status', v_sub.status, 'already_verified', true);
  end if;

  v_next := case when v_sub.nomination_kind = 'community' then 'pending_consent' else 'pending_review' end;
  update community_maps.submissions
  set status = v_next, updated_at = now()
  where id = p_submission_id;

  return jsonb_build_object('ok', true, 'status', v_next);
end;
$$;

-- 5. Register pending photo metadata
create or replace function public.cm_rpc_record_photo(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_id uuid;
begin
  insert into community_maps.photos (submission_id, private_key, sha256, alt_text, status)
  values (
    (p_payload->>'submission_id')::uuid,
    p_payload->>'private_key',
    p_payload->>'sha256',
    left(coalesce(p_payload->>'alt_text', ''), 200),
    'pending'
  )
  returning id into v_id;
  return jsonb_build_object('ok', true, 'photo_id', v_id);
end;
$$;

-- 6. Instant homeowner takedown, report, or community confirmation
create or replace function public.cm_rpc_report_or_remove(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_display_id uuid := (p_payload->>'display_id')::uuid;
  v_action text := coalesce(p_payload->>'action', 'report');
  v_reason text := left(trim(coalesce(p_payload->>'reason', '')), 200);
  v_details text := left(nullif(trim(coalesce(p_payload->>'private_details', '')), ''), 1000);
  v_verifier_hash text := trim(coalesce(p_payload->>'verifier_key_hash', ''));
  v_open_wrong int;
begin
  if not exists (select 1 from community_maps.displays where id = v_display_id) then
    return jsonb_build_object('ok', false, 'error', 'Display not found.');
  end if;

  if v_action in ('still_decorated', 'not_decorated', 'wrong_location') then
    insert into community_maps.verifications (display_id, verifier_key_hash, outcome)
    values (v_display_id, v_verifier_hash, v_action)
    on conflict (display_id, verifier_key_hash, verify_date) do nothing;

    if v_action = 'still_decorated' then
      update community_maps.displays
      set last_confirmed_at = now(), confirm_count = confirm_count + 1, updated_at = now()
      where id = v_display_id;
    elsif v_action = 'wrong_location' then
      insert into community_maps.reports (display_id, reason, status, private_details)
      values (v_display_id, 'wrong_location', 'open', v_details);
    end if;
    return jsonb_build_object('ok', true, 'action', v_action);
  end if;

  insert into community_maps.reports (display_id, reason, status, private_details)
  values (v_display_id, coalesce(nullif(v_reason, ''), v_action), 'open', v_details);

  if v_action = 'remove_homeowner' then
    -- Fail closed: immediately hide pending admin review
    update community_maps.displays set status = 'hidden', updated_at = now() where id = v_display_id;
    insert into community_maps.moderation_log (target_type, target_id, action, reason)
    values ('display', v_display_id, 'auto_hide_homeowner_request', v_reason);
    return jsonb_build_object('ok', true, 'hidden', true);
  end if;

  select count(*) into v_open_wrong
  from community_maps.reports
  where display_id = v_display_id and status = 'open' and reason = 'wrong_location';
  if v_open_wrong >= 2 then
    update community_maps.displays set status = 'hidden', updated_at = now() where id = v_display_id;
  end if;

  return jsonb_build_object('ok', true, 'reported', true);
end;
$$;

-- Restrict all Bite 2 RPCs strictly to service_role
revoke all on function public.cm_rpc_rate_allow(text, int, int) from public, anon, authenticated;
grant execute on function public.cm_rpc_rate_allow(text, int, int) to service_role;

revoke all on function public.cm_rpc_geocode_get(text) from public, anon, authenticated;
grant execute on function public.cm_rpc_geocode_get(text) to service_role;

revoke all on function public.cm_rpc_geocode_put(text, double precision, double precision, text, text) from public, anon, authenticated;
grant execute on function public.cm_rpc_geocode_put(text, double precision, double precision, text, text) to service_role;

revoke all on function public.cm_rpc_create_submission(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_create_submission(jsonb) to service_role;

revoke all on function public.cm_rpc_verify_submission_email(uuid) from public, anon, authenticated;
grant execute on function public.cm_rpc_verify_submission_email(uuid) to service_role;

revoke all on function public.cm_rpc_record_photo(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_record_photo(jsonb) to service_role;

revoke all on function public.cm_rpc_report_or_remove(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_report_or_remove(jsonb) to service_role;

commit;
