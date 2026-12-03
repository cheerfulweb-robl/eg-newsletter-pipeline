-- 20270201_community_maps_owner_magic_edit.sql
-- Magic-Link self-edit & address-hiding RPCs for York Region Lights display owners.
-- All three RPCs are service_role-only (called exclusively by the maps-submit Edge Function
-- after verifying an HMAC-signed owner edit token).

begin;

create or replace function public.cm_rpc_owner_lookup_for_edit(
  p_display_id uuid,
  p_email text
)
returns jsonb
language plpgsql
security definer
set search_path = public, community_maps
as $$
declare
  v_disp record;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if p_display_id is null or v_email = '' then
    return jsonb_build_object('ok', false);
  end if;

  select d.id, d.title, lower(trim(coalesce(s.submitter_email, ''))) as owner_email
  into v_disp
  from community_maps.displays d
  left join community_maps.submissions s on s.id = d.submission_id
  where d.id = p_display_id
    and d.status in ('published', 'hidden')
  limit 1;

  if v_disp.id is null or v_disp.owner_email = '' or v_disp.owner_email <> v_email then
    return jsonb_build_object('ok', false);
  end if;

  return jsonb_build_object('ok', true, 'id', v_disp.id, 'title', v_disp.title);
end;
$$;

create or replace function public.cm_rpc_owner_get_display(
  p_display_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, community_maps
as $$
declare
  v_disp record;
begin
  if p_display_id is null then
    return jsonb_build_object('ok', false, 'error', 'Display not found.');
  end if;

  select d.id, d.title, d.description, d.viewing_hours, d.features,
         d.public_precision, d.public_address_label, d.status
  into v_disp
  from community_maps.displays d
  where d.id = p_display_id
  limit 1;

  if v_disp.id is null then
    return jsonb_build_object('ok', false, 'error', 'Display not found.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'display', jsonb_build_object(
      'id', v_disp.id,
      'title', v_disp.title,
      'description', coalesce(v_disp.description, ''),
      'viewing_hours', coalesce(v_disp.viewing_hours, ''),
      'features', coalesce(v_disp.features, '[]'::jsonb),
      'public_precision', coalesce(v_disp.public_precision, 'street'),
      'public_address_label', coalesce(v_disp.public_address_label, ''),
      'status', v_disp.status
    )
  );
end;
$$;

create or replace function public.cm_rpc_owner_save_display(
  p_display_id uuid,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, community_maps
as $$
declare
  v_disp community_maps.displays%rowtype;
  v_loc community_maps.locations%rowtype;
  v_hide boolean := coalesce((p_payload->>'hide_exact_address')::boolean, false);
  v_eff_prec text;
  v_addr_label text;
  v_pub_lat double precision;
  v_pub_lon double precision;
begin
  select * into v_disp from community_maps.displays where id = p_display_id limit 1;
  if v_disp.id is null then
    return jsonb_build_object('ok', false, 'error', 'Display not found.');
  end if;

  if v_disp.location_id is not null then
    select * into v_loc from community_maps.locations where id = v_disp.location_id;
  end if;

  v_eff_prec := case when v_hide then 'street' else v_disp.public_precision end;
  v_addr_label := v_disp.public_address_label;
  v_pub_lat := v_disp.public_lat;
  v_pub_lon := v_disp.public_lon;

  if v_hide then
    if v_addr_label ~ '^\s*\d+[A-Za-z]?\s+' then
      v_addr_label := coalesce(nullif(v_loc.street_name, ''), regexp_replace(v_addr_label, '^\s*\d+[A-Za-z]?\s+', ''));
    end if;
    if v_pub_lat is not null then v_pub_lat := round(v_pub_lat::numeric, 3)::double precision; end if;
    if v_pub_lon is not null then v_pub_lon := round(v_pub_lon::numeric, 3)::double precision; end if;

    if v_disp.submission_id is not null then
      update community_maps.consents
      set revoked_at = now()
      where submission_id = v_disp.submission_id
        and scope = 'exact_address'
        and revoked_at is null;
    end if;
  end if;

  update community_maps.displays
  set title = coalesce(nullif(left(trim(coalesce(p_payload->>'title', '')), 120), ''), title),
      description = case when p_payload ? 'description' then left(trim(coalesce(p_payload->>'description', '')), 1000) else description end,
      viewing_hours = case when p_payload ? 'viewing_hours' then left(trim(coalesce(p_payload->>'viewing_hours', '')), 160) else viewing_hours end,
      features = case when p_payload ? 'features' and jsonb_typeof(p_payload->'features') = 'array' then p_payload->'features' else features end,
      public_precision = v_eff_prec,
      public_address_label = v_addr_label,
      public_lat = v_pub_lat,
      public_lon = v_pub_lon,
      updated_at = now()
  where id = p_display_id;

  return jsonb_build_object('ok', true, 'public_precision', v_eff_prec, 'public_address_label', v_addr_label);
end;
$$;

revoke all on function public.cm_rpc_owner_lookup_for_edit(uuid, text) from public, anon, authenticated;
grant execute on function public.cm_rpc_owner_lookup_for_edit(uuid, text) to service_role;

revoke all on function public.cm_rpc_owner_get_display(uuid) from public, anon, authenticated;
grant execute on function public.cm_rpc_owner_get_display(uuid) to service_role;

revoke all on function public.cm_rpc_owner_save_display(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_owner_save_display(uuid, jsonb) to service_role;

commit;
