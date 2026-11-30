-- 20270112_community_maps_photo_moderation.sql
-- Individual and bulk photo moderation RPC (service_role only, called by maps-admin Edge Function).
-- Safe to re-run (idempotent). Run in Georgina Supabase SQL Editor (dtyyptbqbwvwxvtexenr).

begin;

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

  -- approve_photos
  update community_maps.photos
  set status = 'approved'
  where id = any(v_photo_ids)
    and (v_sub_id is null or submission_id = v_sub_id);

  get diagnostics v_updated = row_count;

  if v_sub_id is not null then
    select id into v_disp_id
    from community_maps.displays
    where submission_id = v_sub_id
      and status = 'approved'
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

revoke all on function public.cm_rpc_admin_moderate_photos(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_admin_moderate_photos(jsonb) to service_role;

commit;
