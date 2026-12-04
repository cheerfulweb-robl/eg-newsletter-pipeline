-- Hybrid Profanity Filter, Strike Counter & Auto-Hold for Trusted Publishers

alter table public.directory_listings
    add column if not exists profanity_strikes integer not null default 0,
    add column if not exists last_profanity_at timestamptz;

create table if not exists public.profanity_incidents (
    id uuid primary key default gen_random_uuid(),
    business_id uuid references public.directory_listings(id) on delete set null,
    user_id uuid,
    business_name text,
    listing_title text,
    masked_words text[] not null default '{}',
    attempt_number integer not null default 2,
    action_taken text not null default 'held_pending',
    created_at timestamptz not null default now()
);

alter table public.profanity_incidents enable row level security;
revoke all on public.profanity_incidents from anon, authenticated;
grant select on public.profanity_incidents to authenticated;

drop policy if exists profanity_incidents_admin_read on public.profanity_incidents;
create policy profanity_incidents_admin_read
    on public.profanity_incidents
    for select
    to authenticated
    using (public.is_admin());

-- Mask the 2nd and 3rd characters of a word with asterisks (e.g. fuck -> f**k, shit -> s**t)
create or replace function public.wg_mask_profanity_word(p_word text)
returns text
language plpgsql
immutable
as $$
declare
    w text := btrim(coalesce(p_word, ''));
    len int := char_length(w);
begin
    if len <= 1 then return w; end if;
    if len = 2 then return left(w, 1) || '*'; end if;
    return left(w, 1) || '**' || substr(w, 4);
end;
$$;

-- Normalized word-boundary profanity check (catches plain + leetspeak evasion without Scunthorpe false positives)
create or replace function public.wg_find_prohibited_words(p_text text)
returns text[]
language plpgsql
immutable
as $$
declare
    v_raw text := lower(coalesce(p_text, ''));
    v_leet text;
    v_words text[] := array[
        'fuck', 'fucker', 'fucking', 'fucked', 'fucks', 'motherfucker',
        'shit', 'shitty', 'bullshit', 'shitting',
        'bitch', 'bitches', 'bitching',
        'asshole', 'assholes', 'dumbass', 'jackass',
        'cunt', 'cunts', 'dick', 'dicks', 'dickhead',
        'cocksucker', 'pussy', 'whore', 'slut', 'skank',
        'bastard', 'bastards', 'douchebag', 'wanker', 'twat',
        'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded',
        'chink', 'spic', 'kike', 'wetback'
    ];
    w text;
    v_found text[] := '{}';
    v_masked text;
begin
    if btrim(v_raw) = '' then
        return v_found;
    end if;

    v_leet := translate(v_raw, '@431!$570', 'aaeilssto');
    v_leet := regexp_replace(v_leet, '([a-z])\1{2,}', '\1\1', 'g');

    foreach w in array v_words loop
        if v_raw ~ ('\m' || w || '\M') or v_leet ~ ('\m' || w || '\M') then
            v_masked := public.wg_mask_profanity_word(w);
            if not (v_masked = any(v_found)) then
                v_found := array_append(v_found, v_masked);
            end if;
        end if;
    end loop;

    return v_found;
end;
$$;

revoke all on function public.wg_mask_profanity_word(text) from public;
grant execute on function public.wg_mask_profanity_word(text) to authenticated, service_role;
revoke all on function public.wg_find_prohibited_words(text) from public;
grant execute on function public.wg_find_prohibited_words(text) to authenticated, service_role;

-- Update wg_vendor_events_guard_insert() to hold prohibited-word submissions as 'pending',
-- record a strike on directory_listings, and log to profanity_incidents.
create or replace function public.wg_vendor_events_guard_insert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_bad_words text[];
    v_biz_id uuid;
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

        -- Server-side profanity check: hold as pending & record strike if prohibited words are present
        v_bad_words := public.wg_find_prohibited_words(
            concat_ws(' ', new.title, new.summary, new.price_text, new.business_name, new.location)
        );
        if array_length(v_bad_words, 1) > 0 then
            new.status := 'pending';
            new.verified_at := null;
            new.confidence_notes := 'Held by profanity filter: ' || array_to_string(v_bad_words, ', ');

            v_biz_id := new.directory_listing_id;
            if v_biz_id is null and coalesce(btrim(new.business_name), '') <> '' then
                select id into v_biz_id
                  from public.directory_listings
                 where lower(btrim(name)) = lower(btrim(new.business_name))
                 limit 1;
            end if;

            if v_biz_id is not null then
                update public.directory_listings
                   set profanity_strikes = coalesce(profanity_strikes, 0) + 1,
                       last_profanity_at = now()
                 where id = v_biz_id;
            end if;

            insert into public.profanity_incidents (business_id, user_id, business_name, listing_title, masked_words, attempt_number, action_taken)
            values (v_biz_id, auth.uid(), new.business_name, new.title, v_bad_words, 2, 'held_pending');
        end if;
    end if;
    return new;
end;
$$;
