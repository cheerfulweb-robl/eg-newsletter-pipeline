-- Staff / Admin Role Architecture & Super Admin Boost (v2.67)
-- Roles:
--   super_admin   : Full access to everything + create/manage admin accounts
--   second_admin  : Full admin access except creating/managing admin accounts
--   content_admin : Review and approve all content types
--   viewer        : View admin pages only, make no changes
-- Existing listing/business submitter roles (submitter, vendor, merchant, merchant_staff, resident) remain unchanged.

-- 0. Expand user_profiles_role_check to allow staff roles alongside any existing roles
do $$
declare
  v_roles text[];
begin
  select array_agg(distinct r) into v_roles
  from (
    select unnest(array[
      'super_admin',
      'second_admin',
      'content_admin',
      'viewer',
      'admin',
      'staff',
      'member',
      'resident',
      'submitter',
      'vendor',
      'merchant',
      'merchant_staff',
      'business_owner',
      'owner',
      'manager',
      'editor',
      'moderator',
      'user',
      'guest'
    ]) as r
    union
    select distinct role from public.user_profiles where role is not null
  ) t;

  alter table public.user_profiles drop constraint if exists user_profiles_role_check;
  execute format(
    'alter table public.user_profiles add constraint user_profiles_role_check check (role = any (%L::text[]))',
    v_roles
  );
end $$;

-- 1. Ensure Robert Lee's owner/admin accounts are boosted to super_admin
insert into public.user_profiles (id, email, role, active, full_name)
select
  u.id,
  lower(u.email),
  'super_admin',
  true,
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), 'Robert Lee')
from auth.users u
where lower(u.email) in (
  'cheerfulweb@gmail.com',
  'stillcheerful@gmail.com',
  'admin@welcomegeorgina.ca',
  'admin@welcomeeg.ca',
  'contact@welcomeeg.ca'
)
on conflict (id) do update
  set email = excluded.email,
      role = 'super_admin',
      active = true;

-- 2. Helper: return normalized active staff role for current authenticated user
create or replace function public.wg_current_staff_role()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    return '';
  end if;
  select lower(trim(coalesce(up.role, '')))
    into v_role
    from public.user_profiles up
   where up.id = v_uid
     and up.active = true
   limit 1;
  return coalesce(v_role, '');
end;
$$;

revoke all on function public.wg_current_staff_role() from public;
grant execute on function public.wg_current_staff_role() to authenticated;

-- 3. Super Admin only: list staff/admin accounts
create or replace function public.wg_list_staff_accounts()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_role text := public.wg_current_staff_role();
  v_rows jsonb;
begin
  if v_caller_role <> 'super_admin' then
    return jsonb_build_object('ok', false, 'error', 'Super Admin access required.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', up.id,
        'email', coalesce(u.email, up.email, ''),
        'full_name', coalesce(up.full_name, ''),
        'role', lower(trim(coalesce(up.role, ''))),
        'active', coalesce(up.active, false),
        'pending', (u.last_sign_in_at is null),
        'last_sign_in_at', u.last_sign_in_at,
        'created_at', up.created_at
      )
      order by up.created_at desc nulls last
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.user_profiles up
  left join auth.users u on u.id = up.id
  where lower(trim(coalesce(up.role, ''))) in (
    'super_admin', 'second_admin', 'admin', 'content_admin', 'editorial', 'viewer', 'staff', 'sales_rep'
  );

  return jsonb_build_object('ok', true, 'accounts', v_rows);
end;
$$;

revoke all on function public.wg_list_staff_accounts() from public;
grant execute on function public.wg_list_staff_accounts() to authenticated;

-- 4. Super Admin only: update staff role or active status
create or replace function public.wg_set_staff_role(
  target_user_id uuid,
  new_role text,
  is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_role text := public.wg_current_staff_role();
  v_clean_role text := lower(trim(coalesce(new_role, '')));
begin
  if v_caller_role <> 'super_admin' then
    return jsonb_build_object('ok', false, 'error', 'Super Admin access required.');
  end if;

  if target_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Missing user ID.');
  end if;

  if v_clean_role not in ('super_admin', 'second_admin', 'content_admin', 'viewer') then
    return jsonb_build_object('ok', false, 'error', 'Invalid staff role.');
  end if;

  if target_user_id = auth.uid() and (v_clean_role <> 'super_admin' or coalesce(is_active, true) = false) then
    return jsonb_build_object('ok', false, 'error', 'You cannot demote or deactivate your own Super Admin account.');
  end if;

  update public.user_profiles
     set role = v_clean_role,
         active = coalesce(is_active, true)
   where id = target_user_id;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Staff profile not found.');
  end if;

  return jsonb_build_object('ok', true, 'role', v_clean_role, 'active', coalesce(is_active, true));
end;
$$;

revoke all on function public.wg_set_staff_role(uuid, text, boolean) from public;
grant execute on function public.wg_set_staff_role(uuid, text, boolean) to authenticated;
