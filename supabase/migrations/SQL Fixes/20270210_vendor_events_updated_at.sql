-- Add updated_at tracking to vendor_events so admins and owners can see
-- when each menu, special, event, or sale was last updated.
-- Also backfill existing rows from created_at.

ALTER TABLE public.vendor_events
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.vendor_events
SET updated_at = COALESCE(created_at, now())
WHERE updated_at IS NULL OR updated_at > now();

CREATE OR REPLACE FUNCTION public.set_vendor_events_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vendor_events_updated_at ON public.vendor_events;
CREATE TRIGGER trg_vendor_events_updated_at
  BEFORE UPDATE ON public.vendor_events
  FOR EACH ROW
  EXECUTE FUNCTION public.set_vendor_events_updated_at();
