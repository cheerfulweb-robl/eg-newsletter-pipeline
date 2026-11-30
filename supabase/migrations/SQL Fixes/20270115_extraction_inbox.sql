-- 20270115_extraction_inbox.sql
-- Flyer & Menu Extraction Inbox (admin-gated before OCR/AI runs) + Business Menu storage.
-- Safe to re-run (idempotent).

begin;

-- 1. Business menu storage on directory_listings
alter table public.directory_listings
  add column if not exists menu_items jsonb,
  add column if not exists menu_updated_at timestamptz;

-- 2. Admin-gated extraction inbox (holds emailed or uploaded photos/PDFs for preview before AI runs)
create table if not exists public.extraction_inbox (
  id uuid primary key default gen_random_uuid(),
  source_type text not null default 'upload' check (source_type in ('upload', 'email')),
  sender_email text,
  subject text,
  business_id uuid references public.directory_listings(id) on delete set null,
  business_name text,
  target_kind text not null default 'menu' check (target_kind in ('menu', 'business_info', 'dining', 'event', 'sale')),
  storage_path text not null,
  mime_type text not null default 'image/webp',
  status text not null default 'pending_preview' check (status in ('pending_preview', 'extracted', 'published', 'rejected')),
  extracted_json jsonb,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_extraction_inbox_status
  on public.extraction_inbox (status, created_at desc);

alter table public.extraction_inbox enable row level security;
revoke all on public.extraction_inbox from anon, public;
grant select, insert, update, delete on public.extraction_inbox to authenticated;
grant all on public.extraction_inbox to service_role;

drop policy if exists "Admins only can manage extraction_inbox" on public.extraction_inbox;
create policy "Admins only can manage extraction_inbox"
  on public.extraction_inbox
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Private storage bucket for uploaded/emailed flyers & menu photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'extraction-inbox',
  'extraction-inbox',
  false,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can manage extraction-inbox objects" on storage.objects;
create policy "Admins can manage extraction-inbox objects"
  on storage.objects
  for all
  to authenticated
  using (bucket_id = 'extraction-inbox' and public.is_admin())
  with check (bucket_id = 'extraction-inbox' and public.is_admin());

commit;
