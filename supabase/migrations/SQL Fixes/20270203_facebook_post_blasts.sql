-- Facebook Post Blast (Paid / Advertiser Scheduled Autoposter Posts)
-- Safe to run multiple times (idempotent).

create table if not exists public.facebook_post_blasts (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    advertiser_name text,
    message text not null,
    link_url text,
    schedule_mode text not null default 'single'
        check (schedule_mode in ('single', 'multiple', 'range', 'recurring', 'individual')),
    scheduled_dates jsonb not null default '[]'::jsonb,
    start_date date,
    end_date date,
    recurrence_days jsonb not null default '[]'::jsonb,
    post_slot text not null default 'any'
        check (post_slot in ('any', 'morning', 'midday', 'afternoon')),
    max_posts_per_day integer not null default 1 check (max_posts_per_day >= 1 and max_posts_per_day <= 6),
    active boolean not null default true,
    status text not null default 'scheduled'
        check (status in ('draft', 'scheduled', 'paused', 'completed')),
    created_by text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_facebook_post_blasts_active_status
    on public.facebook_post_blasts (active, status, start_date, end_date);

alter table public.facebook_post_blasts enable row level security;

drop policy if exists "Admins manage facebook_post_blasts" on public.facebook_post_blasts;
create policy "Admins manage facebook_post_blasts"
    on public.facebook_post_blasts
    for all
    using (public.is_admin())
    with check (public.is_admin());

-- Allow Facebook Blast ($25 one-time) in ad_orders
alter table public.ad_orders drop constraint if exists ad_orders_ad_type_check;
alter table public.ad_orders
    add constraint ad_orders_ad_type_check
    check (ad_type = any (array['gallery'::text, 'newsletter'::text, 'facebook_blast'::text]));

alter table public.ad_orders drop constraint if exists ad_orders_plan_check;
alter table public.ad_orders
    add constraint ad_orders_plan_check
    check (plan = any (array['gallery_weekly'::text, 'gallery_monthly'::text, 'newsletter_single'::text, 'newsletter_four_pack'::text, 'facebook_blast_25'::text]));
