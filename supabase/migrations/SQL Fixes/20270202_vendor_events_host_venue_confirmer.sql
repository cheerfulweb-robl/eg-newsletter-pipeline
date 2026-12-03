-- Additive columns on vendor_events for separating Host/Organizer, Venue, and Confirmer
-- Supports hosting an event, dining special, or sale at a venue that is not the host's own business.

ALTER TABLE public.vendor_events
  ADD COLUMN IF NOT EXISTS venue_name text,
  ADD COLUMN IF NOT EXISTS venue_directory_listing_id uuid REFERENCES public.directory_listings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmer_role text,
  ADD COLUMN IF NOT EXISTS confirmed_by_name text;

CREATE INDEX IF NOT EXISTS idx_vendor_events_venue_directory_listing_id
  ON public.vendor_events (venue_directory_listing_id)
  WHERE venue_directory_listing_id IS NOT NULL;
