-- 20270129_unmatched_search_log.sql
-- Welcome East Gwillimbury — Phase 2: Zero-Result (Unmatched) Search Logging & Staff Analytics
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

create table if not exists public.search_query_logs (
    id uuid primary key default gen_random_uuid(),
    query_text text not null,
    normalized_query text not null,
    page text not null default 'search',
    created_at timestamptz not null default now()
);

create index if not exists idx_search_query_logs_created_at
    on public.search_query_logs (created_at desc);

create index if not exists idx_search_query_logs_normalized_query
    on public.search_query_logs (normalized_query);

alter table public.search_query_logs enable row level security;

drop policy if exists "Admins can view unmatched search logs" on public.search_query_logs;
create policy "Admins can view unmatched search logs"
    on public.search_query_logs
    for select
    using (public.is_admin());

drop policy if exists "Admins can delete unmatched search logs" on public.search_query_logs;
create policy "Admins can delete unmatched search logs"
    on public.search_query_logs
    for delete
    using (public.is_admin());

-- Public safe logger called only when a resident's search returns 0 results.
-- Skips very short queries, very long strings, emails, and URLs.
create or replace function public.log_unmatched_search(
    p_query text,
    p_page text default 'search'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_clean text;
    v_norm  text;
    v_page  text;
begin
    v_clean := regexp_replace(trim(coalesce(p_query, '')), '\s+', ' ', 'g');
    if char_length(v_clean) < 3 or char_length(v_clean) > 120 then
        return;
    end if;

    -- Privacy & spam guard: ignore email addresses and URLs
    if v_clean ~* '(@|https?://|www\.)' then
        return;
    end if;

    v_norm := regexp_replace(lower(regexp_replace(v_clean, '[^a-zA-Z0-9\s]+', ' ', 'g')), '\s+', ' ', 'g');
    v_norm := trim(v_norm);
    if char_length(v_norm) < 3 then
        return;
    end if;

    v_page := left(coalesce(nullif(trim(p_page), ''), 'search'), 40);

    insert into public.search_query_logs (query_text, normalized_query, page)
    values (v_clean, v_norm, v_page);
end;
$$;

revoke all on function public.log_unmatched_search(text, text) from public;
grant execute on function public.log_unmatched_search(text, text) to anon, authenticated;

-- Admin-only report of top unmatched (zero-result) searches for staff/clicks.html
create or replace function public.wg_top_unmatched_searches(
    p_days int default 30,
    p_limit int default 30
)
returns table (
    normalized_query text,
    sample_query text,
    search_count bigint,
    pages text[],
    last_seen_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_days  int := greatest(1, least(coalesce(p_days, 30), 365));
    v_limit int := greatest(1, least(coalesce(p_limit, 30), 200));
begin
    if not public.is_admin() then
        raise exception 'Admin access required';
    end if;

    return query
    select
        l.normalized_query,
        (array_agg(l.query_text order by l.created_at desc))[1] as sample_query,
        count(*)::bigint as search_count,
        array_agg(distinct l.page order by l.page) as pages,
        max(l.created_at) as last_seen_at
    from public.search_query_logs l
    where l.created_at >= now() - make_interval(days => v_days)
    group by l.normalized_query
    order by count(*) desc, max(l.created_at) desc
    limit v_limit;
end;
$$;

revoke all on function public.wg_top_unmatched_searches(int, int) from public, anon;
grant execute on function public.wg_top_unmatched_searches(int, int) to authenticated;

-- Admin-only maintenance helper to prune old search logs
create or replace function public.wg_clear_unmatched_searches(
    p_older_than_days int default 90
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
    v_days int := greatest(0, least(coalesce(p_older_than_days, 90), 3650));
    v_deleted bigint;
begin
    if not public.is_admin() then
        raise exception 'Admin access required';
    end if;

    if v_days = 0 then
        delete from public.search_query_logs;
    else
        delete from public.search_query_logs
        where created_at < now() - make_interval(days => v_days);
    end if;

    get diagnostics v_deleted = row_count;
    return v_deleted;
end;
$$;

revoke all on function public.wg_clear_unmatched_searches(int) from public, anon;
grant execute on function public.wg_clear_unmatched_searches(int) to authenticated;

notify pgrst, 'reload schema';
