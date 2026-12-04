-- Trusted Auto-Approve Permissions for Verified Business Publishers
-- Allows admins to grant, deny, or suspend immediate publication (without manual review)
-- on a per-business basis in directory_listings.

alter table public.directory_listings
    add column if not exists auto_approve_posts boolean not null default false,
    add column if not exists auto_approve_status text not null default 'none',
    add column if not exists auto_approve_notes text,
    add column if not exists auto_approve_updated_at timestamptz,
    add column if not exists auto_approve_updated_by uuid;

alter table public.directory_listings
    drop constraint if exists directory_listings_auto_approve_status_chk;

alter table public.directory_listings
    add constraint directory_listings_auto_approve_status_chk
    check (auto_approve_status in ('none', 'granted', 'suspended', 'denied'));

create index if not exists directory_listings_auto_approve_idx
    on public.directory_listings (auto_approve_status, auto_approve_posts)
    where auto_approve_posts = true or auto_approve_status <> 'none';

-- Helper: returns true only when the current authenticated user is an approved/verified
-- manager or owner of a business that has active auto_approve_posts = true ('granted').
create or replace function public.wg_is_auto_approve_allowed(
    p_directory_listing_id uuid,
    p_business_name text,
    p_submitter_email text default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_uid uuid := auth.uid();
    v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
    v_biz_id uuid;
    v_biz_name text;
begin
    if v_uid is null then
        return false;
    end if;

    select d.id, d.name
      into v_biz_id, v_biz_name
      from public.directory_listings d
     where d.status = 'approved'
       and d.auto_approve_posts = true
       and d.auto_approve_status = 'granted'
       and (
           (p_directory_listing_id is not null and d.id = p_directory_listing_id)
           or (p_directory_listing_id is null and coalesce(btrim(p_business_name), '') <> '' and lower(btrim(d.name)) = lower(btrim(p_business_name)))
       )
     order by d.updated_at desc nulls last
     limit 1;

    if v_biz_id is null then
        return false;
    end if;

    if coalesce(btrim(p_business_name), '') <> '' and lower(btrim(v_biz_name)) <> lower(btrim(p_business_name)) then
        return false;
    end if;

    -- 1. Admin always allowed
    if public.is_admin() then
        return true;
    end if;

    -- 2. Linked in business_accounts
    if exists (
        select 1 from public.business_accounts ba
         where ba.business_id = v_biz_id and ba.user_id = v_uid
    ) then
        return true;
    end if;

    -- 3. Approved business_claims matching signed-in email
    if v_email <> '' and exists (
        select 1 from public.business_claims bc
         where bc.business_id = v_biz_id
           and bc.status = 'approved'
           and lower(coalesce(bc.claimant_email, '')) = v_email
    ) then
        return true;
    end if;

    return false;
end;
$$;

revoke all on function public.wg_is_auto_approve_allowed(uuid, text, text) from public;
grant execute on function public.wg_is_auto_approve_allowed(uuid, text, text) to authenticated, service_role;

-- Update wg_vendor_events_guard_insert() to promote pending submissions from trusted publishers to 'approved'
create or replace function public.wg_vendor_events_guard_insert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
    if not public.wg_is_trusted_caller() then
        new.verify_token := null;
        new.verify_token_expires_at := null;
        new.verified_at := null;
        new.is_featured := false;
        new.is_spotlight := false;
        new.admin_notes := null;
        new.admin_notes_locked := false;
        new.redirect_to_slug := null;
        new.view_count := 0;
        new.save_count := 0;
        new.old_slugs := '{}';
        new.data_confidence := null;
        new.confidence_notes := null;
        new.vendor_id := auth.uid();
        new.created_at := now();
        new.latitude := null;
        new.longitude := null;
        if lower(coalesce(new.category, '')) not in (
            'arts', 'business_event', 'community_events', 'family', 'fundraisers', 'live_music',
            'markets', 'news', 'sports', 'workshops', 'dining', 'special_sale'
        ) then
            new.category := 'community_events';
        end if;
        if coalesce(new.link, '') !~* '^https?://' then
            new.link := 'https://welcomeeg.ca/events';
        end if;
        new.link := left(new.link, 500);
        new.title := left(btrim(regexp_replace(coalesce(new.title, ''), '^(\s*\[[^\]]*\]\s*)+', '')), 200);
        new.business_name := left(new.business_name, 200);
        new.summary := left(new.summary, 4000);
        new.location := left(new.location, 300);
        new.event_date_label := left(new.event_date_label, 300);
        new.price_text := left(new.price_text, 200);
        new.community := left(new.community, 80);
        new.sale_category := left(new.sale_category, 80);
        new.contact_name := left(new.contact_name, 160);
        new.contact_phone := left(new.contact_phone, 40);
        if new.service_options is not null then
            new.service_options := array(select x from unnest(new.service_options) x where x in ('Eat In', 'Take Out', 'Delivery'));
        end if;

        if coalesce(new.status, '') in ('pending', 'pending_verification')
           and public.wg_is_auto_approve_allowed(new.directory_listing_id, new.business_name, new.submitter_email) then
            new.status := 'approved';
            new.verified_at := now();
        end if;
    end if;
    return new;
end;
$$;

-- Allow RLS INSERT of status='approved' when wg_is_auto_approve_allowed(...) is true
drop policy if exists "Trusted business publishers can auto-approve events" on public.vendor_events;
create policy "Trusted business publishers can auto-approve events"
    on public.vendor_events
    for insert
    to authenticated
    with check (
        status = 'approved'
        and public.wg_is_auto_approve_allowed(directory_listing_id, business_name, submitter_email)
    );
