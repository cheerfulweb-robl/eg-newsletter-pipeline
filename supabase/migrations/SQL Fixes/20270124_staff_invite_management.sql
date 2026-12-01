-- Staff Invite Management, 14-Day Expiration & Acceptance Tracking (v2.95)
-- Safe to re-run (idempotent). Run in Supabase SQL Editor on both projects.

-- 1. Add invite tracking columns to public.user_profiles
alter table public.user_profiles
  add column if not exists invite_sent_at timestamptz,
  add column if not exists invite_expires_at timestamptz,
  add column if not exists invite_accepted_at timestamptz;

-- 2. Backfill existing staff rows cleanly
-- 2a. Existing staff who already signed in are marked accepted
update public.user_profiles up
   set invite_accepted_at = coalesce(up.invite_accepted_at, u.last_sign_in_at)
  from auth.users u
 where u.id = up.id
   and u.last_sign_in_at is not null
   and up.invite_accepted_at is null
   and lower(trim(coalesce(up.role, ''))) in (
     'super_admin', 'second_admin', 'admin', 'content_admin', 'editorial', 'viewer', 'staff', 'sales_rep'
   );

-- 2b. Existing pending staff invites (never signed in) receive a 14-day window from creation/invite date
update public.user_profiles up
   set invite_sent_at = coalesce(up.invite_sent_at, up.created_at, u.created_at, now()),
       invite_expires_at = coalesce(
         up.invite_expires_at,
         coalesce(up.invite_sent_at, up.created_at, u.created_at, now()) + interval '14 days'
       )
  from auth.users u
 where u.id = up.id
   and u.last_sign_in_at is null
   and up.invite_accepted_at is null
   and lower(trim(coalesce(up.role, ''))) in (
     'super_admin', 'second_admin', 'admin', 'content_admin', 'editorial', 'viewer', 'staff', 'sales_rep'
   );

-- 3. Update helper: block expired unaccepted invites from active staff role resolution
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
    left join auth.users u on u.id = up.id
   where up.id = v_uid
     and up.active = true
     and not (
       up.invite_accepted_at is null
       and up.invite_expires_at is not null
       and now() >= up.invite_expires_at
       and (u.last_sign_in_at is null or u.last_sign_in_at >= up.invite_expires_at)
     )
   limit 1;

  return coalesce(v_role, '');
end;
$$;

revoke all on function public.wg_current_staff_role() from public;
grant execute on function public.wg_current_staff_role() to authenticated;

-- 4. Stamp invite acceptance when an invited staff member signs in before the 14-day expiry
create or replace function public.wg_accept_staff_invite()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_prof record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated.');
  end if;

  select up.id, up.active, up.role, up.invite_sent_at, up.invite_expires_at, up.invite_accepted_at
    into v_prof
    from public.user_profiles up
   where up.id = v_uid
   limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Staff profile not found.');
  end if;

  if coalesce(v_prof.active, false) = false then
    return jsonb_build_object('ok', false, 'disabled', true, 'error', 'This staff account has been disabled.');
  end if;

  if v_prof.invite_accepted_at is not null then
    return jsonb_build_object('ok', true, 'accepted', true);
  end if;

  if v_prof.invite_expires_at is not null and now() >= v_prof.invite_expires_at then
    return jsonb_build_object(
      'ok', false,
      'expired', true,
      'error', 'Your staff invitation expired after 14 days. Ask a Super Admin to resend your invite.'
    );
  end if;

  update public.user_profiles
     set invite_accepted_at = now()
   where id = v_uid
     and invite_accepted_at is null;

  return jsonb_build_object('ok', true, 'accepted', true);
end;
$$;

revoke all on function public.wg_accept_staff_invite() from public;
grant execute on function public.wg_accept_staff_invite() to authenticated;

-- 5. Super Admin only: list staff/admin accounts with invite status & expiry metadata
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
        'id', t.id,
        'email', t.email,
        'full_name', t.full_name,
        'role', t.role,
        'active', t.active,
        'pending', t.is_pending,
        'expired', t.is_expired,
        'invite_sent_at', t.invite_sent_at,
        'invite_expires_at', t.invite_expires_at,
        'invite_accepted_at', t.invite_accepted_at,
        'last_sign_in_at', t.last_sign_in_at,
        'created_at', t.created_at
      )
      order by coalesce(t.invite_sent_at, t.created_at) desc nulls last
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      up.id,
      coalesce(u.email, up.email, '') as email,
      coalesce(up.full_name, '') as full_name,
      lower(trim(coalesce(up.role, ''))) as role,
      coalesce(up.active, false) as active,
      up.invite_sent_at,
      up.invite_expires_at,
      up.invite_accepted_at,
      u.last_sign_in_at,
      up.created_at,
      (
        not (
          up.invite_accepted_at is not null
          or (u.last_sign_in_at is not null and (up.invite_expires_at is null or u.last_sign_in_at < up.invite_expires_at))
        )
        and up.invite_expires_at is not null
        and now() >= up.invite_expires_at
      ) as is_expired,
      (
        not (
          up.invite_accepted_at is not null
          or (u.last_sign_in_at is not null and (up.invite_expires_at is null or u.last_sign_in_at < up.invite_expires_at))
        )
        and not (up.invite_expires_at is not null and now() >= up.invite_expires_at)
        and (u.last_sign_in_at is null or up.invite_sent_at is not null)
      ) as is_pending
    from public.user_profiles up
    left join auth.users u on u.id = up.id
    where lower(trim(coalesce(up.role, ''))) in (
      'super_admin', 'second_admin', 'admin', 'content_admin', 'editorial', 'viewer', 'staff', 'sales_rep'
    )
  ) t;

  return jsonb_build_object('ok', true, 'accounts', v_rows);
end;
$$;

revoke all on function public.wg_list_staff_accounts() from public;
grant execute on function public.wg_list_staff_accounts() to authenticated;
