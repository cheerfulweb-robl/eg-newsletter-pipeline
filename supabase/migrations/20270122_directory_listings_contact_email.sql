-- 20270122_directory_listings_contact_email.sql
-- Adds directory_listings.contact_email (used by staff/businesses.html,
-- business/index.html profile editor, and wg_decide_business_edit)
-- and ensures authenticated role has table grants on business_profile_edits (RLS-enforced).
-- Safe to re-run (idempotent).

begin;

alter table public.directory_listings
  add column if not exists contact_email text;

grant select, insert, update, delete on public.business_profile_edits to authenticated;

commit;
