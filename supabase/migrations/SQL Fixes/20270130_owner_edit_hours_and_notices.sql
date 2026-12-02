-- 20270130_owner_edit_hours_and_notices.sql
-- Extends Business Owner Portal profile fetch/edit/approval RPCs to support
-- Regular Hours, Special Hours / Holiday Notice + Expiry, Photo Expiry, and Custom Default Image.
-- Safe to re-run (idempotent).

begin;

create or replace function public.wg_get_my_business_profile(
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
  v_biz_id uuid := null;
  v_biz jsonb;
  v_pending jsonb;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if v_is_staff and business_id_input is not null then
    v_biz_id := business_id_input;
  else
    select a.business_id into v_biz_id
      from public.business_accounts a
     where a.user_id = auth.uid()
       and (business_id_input is null or a.business_id = business_id_input)
     limit 1;
  end if;

  if v_biz_id is null then
    return jsonb_build_object('ok', false, 'error', 'No linked business account found');
  end if;

  select jsonb_build_object(
    'id', d.id,
    'name', d.name,
    'slug', d.slug,
    'location', coalesce(d.location, ''),
    'community', coalesce(d.community, ''),
    'phone', coalesce(d.phone, ''),
    'link', coalesce(d.link, ''),
    'contact_email', coalesce(d.contact_email, ''),
    'notes', coalesce(d.notes, ''),
    'hours', coalesce(d.hours, ''),
    'special_notice', coalesce(d.special_notice, ''),
    'special_notice_expires_at', coalesce(d.special_notice_expires_at::text, ''),
    'image_url', coalesce(d.image_url, ''),
    'image_expires_at', coalesce(d.image_expires_at::text, ''),
    'default_image_url', coalesce(d.default_image_url, ''),
    'gallery_urls', coalesce(d.gallery_urls, '[]'::jsonb),
    'menu_items', coalesce(d.menu_items, '{}'::jsonb),
    'category', coalesce(d.category, '')
  ) into v_biz
  from public.directory_listings d
  where d.id = v_biz_id;

  if v_biz is null then
    return jsonb_build_object('ok', false, 'error', 'Business not found');
  end if;

  select jsonb_build_object(
    'id', e.id,
    'changes', e.changes,
    'created_at', e.created_at
  ) into v_pending
  from public.business_profile_edits e
  where e.business_id = v_biz_id
    and e.status = 'pending'
  order by e.created_at desc
  limit 1;

  return jsonb_build_object(
    'ok', true,
    'business', v_biz,
    'pending_edit', v_pending
  );
end;
$$;

revoke all on function public.wg_get_my_business_profile(uuid) from public, anon;
grant execute on function public.wg_get_my_business_profile(uuid) to authenticated, service_role;

create or replace function public.wg_submit_business_edit(
  changes_input jsonb,
  business_id_input uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_staff boolean := public.wg_is_trusted_caller();
  v_biz_id uuid := null;
  v_email text;
  v_clean jsonb := '{}'::jsonb;
  v_edit_id uuid;
  v_link text;
  v_img text;
  v_d text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if v_is_staff and business_id_input is not null then
    v_biz_id := business_id_input;
  else
    select a.business_id into v_biz_id
      from public.business_accounts a
     where a.user_id = auth.uid()
       and (business_id_input is null or a.business_id = business_id_input)
     limit 1;
  end if;

  if v_biz_id is null then
    return jsonb_build_object('ok', false, 'error', 'You do not have permission to edit this business');
  end if;

  select lower(btrim(u.email)) into v_email from auth.users u where u.id = auth.uid();

  if changes_input ? 'location' then
    v_clean := v_clean || jsonb_build_object('location', nullif(btrim(changes_input->>'location'), ''));
  end if;
  if changes_input ? 'community' then
    v_clean := v_clean || jsonb_build_object('community', nullif(btrim(changes_input->>'community'), ''));
  end if;
  if changes_input ? 'phone' then
    v_clean := v_clean || jsonb_build_object('phone', nullif(btrim(changes_input->>'phone'), ''));
  end if;
  if changes_input ? 'link' then
    v_link := nullif(btrim(changes_input->>'link'), '');
    if v_link is not null and v_link !~* '^https?://' then
      return jsonb_build_object('ok', false, 'error', 'Website URL must start with http:// or https://');
    end if;
    v_clean := v_clean || jsonb_build_object('link', v_link);
  end if;
  if changes_input ? 'contact_email' then
    v_clean := v_clean || jsonb_build_object('contact_email', nullif(lower(btrim(changes_input->>'contact_email')), ''));
  end if;
  if changes_input ? 'notes' then
    v_clean := v_clean || jsonb_build_object('notes', nullif(btrim(changes_input->>'notes'), ''));
  end if;
  if changes_input ? 'hours' then
    v_clean := v_clean || jsonb_build_object('hours', nullif(btrim(changes_input->>'hours'), ''));
  end if;
  if changes_input ? 'special_notice' then
    v_clean := v_clean || jsonb_build_object('special_notice', nullif(btrim(changes_input->>'special_notice'), ''));
  end if;
  if changes_input ? 'special_notice_expires_at' then
    v_d := nullif(btrim(changes_input->>'special_notice_expires_at'), '');
    if v_d is not null and v_d !~ '^\d{4}-\d{2}-\d{2}$' then v_d := null; end if;
    v_clean := v_clean || jsonb_build_object('special_notice_expires_at', v_d);
  end if;
  if changes_input ? 'image_url' then
    v_img := nullif(btrim(changes_input->>'image_url'), '');
    if v_img is not null and v_img !~* '^(https?://|/|data:image/(jpeg|jpg|png|webp|gif);base64,)' then
      return jsonb_build_object('ok', false, 'error', 'Invalid image URL');
    end if;
    v_clean := v_clean || jsonb_build_object('image_url', v_img);
  end if;
  if changes_input ? 'image_expires_at' then
    v_d := nullif(btrim(changes_input->>'image_expires_at'), '');
    if v_d is not null and v_d !~ '^\d{4}-\d{2}-\d{2}$' then v_d := null; end if;
    v_clean := v_clean || jsonb_build_object('image_expires_at', v_d);
  end if;
  if changes_input ? 'default_image_url' then
    v_img := nullif(btrim(changes_input->>'default_image_url'), '');
    if v_img is not null and v_img !~* '^(https?://|/|data:image/(jpeg|jpg|png|webp|gif);base64,)' then
      return jsonb_build_object('ok', false, 'error', 'Invalid custom default image URL');
    end if;
    v_clean := v_clean || jsonb_build_object('default_image_url', v_img);
  end if;
  if changes_input ? 'gallery_urls' and jsonb_typeof(changes_input->'gallery_urls') = 'array' then
    v_clean := v_clean || jsonb_build_object('gallery_urls', changes_input->'gallery_urls');
  end if;
  if changes_input ? 'menu_items' and jsonb_typeof(changes_input->'menu_items') = 'object' then
    v_clean := v_clean || jsonb_build_object('menu_items', changes_input->'menu_items');
  end if;

  if v_clean = '{}'::jsonb then
    return jsonb_build_object('ok', false, 'error', 'No valid profile fields supplied');
  end if;

  insert into public.business_profile_edits (business_id, submitted_by, submitted_email, changes, status)
  values (v_biz_id, auth.uid(), v_email, v_clean, 'pending')
  returning id into v_edit_id;

  return jsonb_build_object('ok', true, 'edit_id', v_edit_id, 'business_id', v_biz_id);
end;
$$;

revoke all on function public.wg_submit_business_edit(jsonb, uuid) from public, anon;
grant execute on function public.wg_submit_business_edit(jsonb, uuid) to authenticated, service_role;

create or replace function public.wg_decide_business_edit(
  edit_id_input uuid,
  decision_input text,
  admin_notes_input text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dec text := lower(trim(coalesce(decision_input, '')));
  v_edit public.business_profile_edits%rowtype;
  v_c jsonb;
begin
  if not public.wg_is_trusted_caller() then
    return jsonb_build_object('ok', false, 'error', 'Admin access required');
  end if;

  if v_dec not in ('approved', 'rejected') then
    return jsonb_build_object('ok', false, 'error', 'Decision must be approved or rejected');
  end if;

  select * into v_edit from public.business_profile_edits where id = edit_id_input;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Edit request not found');
  end if;

  if v_dec = 'approved' then
    v_c := v_edit.changes;
    update public.directory_listings
       set location = case when v_c ? 'location' then v_c->>'location' else location end,
           community = case when v_c ? 'community' then v_c->>'community' else community end,
           phone = case when v_c ? 'phone' then v_c->>'phone' else phone end,
           link = case when v_c ? 'link' then v_c->>'link' else link end,
           contact_email = case when v_c ? 'contact_email' then v_c->>'contact_email' else contact_email end,
           notes = case when v_c ? 'notes' then v_c->>'notes' else notes end,
           hours = case when v_c ? 'hours' then v_c->>'hours' else hours end,
           special_notice = case when v_c ? 'special_notice' then v_c->>'special_notice' else special_notice end,
           special_notice_expires_at = case when v_c ? 'special_notice_expires_at' then nullif(v_c->>'special_notice_expires_at', '')::date else special_notice_expires_at end,
           image_url = case when v_c ? 'image_url' then v_c->>'image_url' else image_url end,
           image_expires_at = case when v_c ? 'image_expires_at' then nullif(v_c->>'image_expires_at', '')::date else image_expires_at end,
           default_image_url = case when v_c ? 'default_image_url' then v_c->>'default_image_url' else default_image_url end,
           gallery_urls = case when v_c ? 'gallery_urls' then (v_c->'gallery_urls') else gallery_urls end,
           menu_items = case when v_c ? 'menu_items' then (v_c->'menu_items') else menu_items end,
           menu_updated_at = case when v_c ? 'menu_items' then now() else menu_updated_at end,
           updated_at = now()
     where id = v_edit.business_id;
  end if;

  update public.business_profile_edits
     set status = v_dec,
         admin_notes = nullif(btrim(coalesce(admin_notes_input, '')), ''),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = edit_id_input;

  return jsonb_build_object('ok', true, 'edit_id', edit_id_input, 'status', v_dec);
end;
$$;

revoke all on function public.wg_decide_business_edit(uuid, text, text) from public, anon;
grant execute on function public.wg_decide_business_edit(uuid, text, text) to authenticated, service_role;

commit;
