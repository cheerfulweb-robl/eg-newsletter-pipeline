-- 20270111_community_maps_tours_votes_sponsors.sql
-- Bite 5: Public Driving Tours, Category Voting (1 per voter/display/category/season), and Sponsors.
-- Safe to re-run (idempotent). Run in Georgina Supabase SQL Editor (dtyyptbqbwvwxvtexenr).

begin;

-- 1. Public-safe published tours
create or replace function public.cm_get_public_tours(
  p_season_slug text default 'light-up-york-region-2026'
)
returns table (
  id uuid,
  slug text,
  title text,
  duration_minutes int,
  start_community_slug text,
  stops jsonb
)
language sql
stable
security definer
set search_path = community_maps, public, pg_temp
as $$
  select
    t.id,
    t.slug,
    t.title,
    t.duration_minutes,
    c.slug as start_community_slug,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'position', ts.position,
            'display_id', d.id,
            'title', coalesce(d.title, ts.waypoint_label),
            'address', d.public_address_label,
            'lat', d.public_lat,
            'lon', d.public_lon
          )
          order by ts.position asc
        )
        from community_maps.tour_stops ts
        left join community_maps.displays d on d.id = ts.display_id and d.status = 'approved'
        where ts.tour_id = t.id
          and (ts.display_id is null or d.id is not null)
      ),
      '[]'::jsonb
    ) as stops
  from community_maps.tours t
  join community_maps.seasons s on s.id = t.season_id
  left join community_maps.communities c on c.id = t.start_community_id
  where s.slug = p_season_slug
    and s.status = 'active'
    and t.status = 'published'
  order by t.duration_minutes asc nulls last, t.created_at desc;
$$;

-- 2. Public-safe active sponsors
create or replace function public.cm_get_public_sponsors(
  p_season_slug text default 'light-up-york-region-2026',
  p_site_id text default null
)
returns table (
  id uuid,
  business_name text,
  public_location text,
  placement text,
  link_url text
)
language sql
stable
security definer
set search_path = community_maps, public, pg_temp
as $$
  select
    sp.id,
    sp.business_name,
    sp.public_location,
    sp.placement,
    sp.link_url
  from community_maps.sponsors sp
  join community_maps.seasons s on s.id = sp.season_id
  where s.slug = p_season_slug
    and s.status = 'active'
    and sp.status = 'active'
    and (sp.starts_at is null or sp.starts_at <= now())
    and (sp.ends_at is null or sp.ends_at >= now())
    and (p_site_id is null or sp.site_id is null or lower(sp.site_id) = lower(p_site_id))
  order by
    case sp.placement
      when 'presenting' then 1
      when 'community' then 2
      when 'award' then 3
      when 'business_stop' then 4
      else 5
    end,
    sp.created_at asc;
$$;

-- 3. Aggregated vote counts (no raw voter_key_hash exposed)
create or replace function public.cm_get_vote_counts(
  p_season_slug text default 'light-up-york-region-2026'
)
returns table (
  display_id uuid,
  category text,
  vote_count bigint
)
language sql
stable
security definer
set search_path = community_maps, public, pg_temp
as $$
  select
    v.display_id,
    v.category,
    count(*)::bigint as vote_count
  from community_maps.votes v
  join community_maps.seasons s on s.id = v.season_id
  join community_maps.displays d on d.id = v.display_id
  where s.slug = p_season_slug
    and s.status = 'active'
    and d.status = 'approved'
  group by v.display_id, v.category;
$$;

-- 4. Service-role-only vote casting
create or replace function public.cm_rpc_cast_vote(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = community_maps, public, pg_temp
as $$
declare
  v_display_id uuid := (p_payload->>'display_id')::uuid;
  v_category text := lower(trim(coalesce(p_payload->>'category', 'best_overall')));
  v_voter_hash text := trim(coalesce(p_payload->>'voter_key_hash', ''));
  v_season_id uuid;
begin
  if v_voter_hash = '' then
    return jsonb_build_object('ok', false, 'error', 'Invalid voter token.');
  end if;

  select season_id into v_season_id
  from community_maps.displays
  where id = v_display_id and status = 'approved';

  if v_season_id is null then
    return jsonb_build_object('ok', false, 'error', 'Display not found or not active.');
  end if;

  insert into community_maps.votes (display_id, voter_key_hash, season_id, category)
  values (v_display_id, v_voter_hash, v_season_id, v_category)
  on conflict (voter_key_hash, display_id, category, season_id) where display_id is not null
  do nothing;

  if not found then
    return jsonb_build_object('ok', false, 'already_voted', true, 'error', 'You have already voted in this category for this display.');
  end if;

  return jsonb_build_object('ok', true, 'display_id', v_display_id, 'category', v_category);
end;
$$;

revoke all on function public.cm_get_public_tours(text) from public;
grant execute on function public.cm_get_public_tours(text) to anon, authenticated, service_role;

revoke all on function public.cm_get_public_sponsors(text, text) from public;
grant execute on function public.cm_get_public_sponsors(text, text) to anon, authenticated, service_role;

revoke all on function public.cm_get_vote_counts(text) from public;
grant execute on function public.cm_get_vote_counts(text) to anon, authenticated, service_role;

revoke all on function public.cm_rpc_cast_vote(jsonb) from public, anon, authenticated;
grant execute on function public.cm_rpc_cast_vote(jsonb) to service_role;

commit;
