-- Return ALL currently active scheduled spotlights (for even display-count rotation on the Home page)
-- while keeping wg_active_spotlight() intact for backwards compatibility.

create or replace function public.wg_active_spotlights()
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select s.listing_id
      from public.spotlight_schedule s
      join public.vendor_events v on v.id = s.listing_id and v.status = 'approved'
     where s.active and now() >= s.starts_at and now() < s.ends_at
     order by s.priority desc, s.starts_at desc, s.created_at desc;
$$;

revoke all on function public.wg_active_spotlights() from public;
grant execute on function public.wg_active_spotlights() to anon, authenticated, service_role;
