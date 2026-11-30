-- 20270114_business_team_roles.sql
-- Multi-user access for business pages: allows multiple permitted email addresses
-- to manage/update a business page, strictly requiring admin verification.
-- Safe to re-run (idempotent).

begin;

create table if not exists public.business_team_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.directory_listings(id) on delete cascade,
  email text not null,
  role text not null default 'editor' check (role in ('owner', 'manager', 'editor')),
  status text not null default 'pending_admin' check (status in ('pending_admin', 'approved', 'revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_business_team_members_biz_email
  on public.business_team_members (business_id, lower(email));

create index if not exists idx_business_team_members_email
  on public.business_team_members (lower(email), status);

alter table public.business_team_members enable row level security;
revoke all on public.business_team_members from anon, public;
grant select, insert, update, delete on public.business_team_members to authenticated;

drop policy if exists "Admins full access to business_team_members" on public.business_team_members;
create policy "Admins full access to business_team_members"
  on public.business_team_members
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Members can view their business team" on public.business_team_members;
create policy "Members can view their business team"
  on public.business_team_members
  for select
  to authenticated
  using (
    lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
    or exists (
      select 1 from public.business_accounts ba
      where ba.business_id = business_team_members.business_id
        and ba.user_id = auth.uid()
    )
  );

drop policy if exists "Owners can request new team email (pending_admin only)" on public.business_team_members;
create policy "Owners can request new team email (pending_admin only)"
  on public.business_team_members
  for insert
  to authenticated
  with check (
    status = 'pending_admin'
    and verified_by is null
    and exists (
      select 1 from public.business_accounts ba
      where ba.business_id = business_team_members.business_id
        and ba.user_id = auth.uid()
    )
  );

-- Helper RPC/function: returns true if current user is admin, primary owner, or admin-verified team member
create or replace function public.wg_user_can_manage_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    public.is_admin()
    or exists (
      select 1 from public.business_accounts ba
      where ba.business_id = p_business_id
        and ba.user_id = auth.uid()
    )
    or exists (
      select 1 from public.business_team_members btm
      where btm.business_id = p_business_id
        and btm.status = 'approved'
        and lower(btm.email) = lower(coalesce(auth.jwt()->>'email', ''))
    );
$$;

revoke all on function public.wg_user_can_manage_business(uuid) from public, anon;
grant execute on function public.wg_user_can_manage_business(uuid) to authenticated, service_role;

commit;
