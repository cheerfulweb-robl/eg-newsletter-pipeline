-- 20270208_bug_reports_and_sitemap_status.sql
-- Creates public.bug_reports (for reliable bug report storage + fallback)
-- and public.sitemap_runs (for /staff/sitemap.html status, history, IndexNow & GSC tracking).

CREATE TABLE IF NOT EXISTS public.bug_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL DEFAULT 'Community Resident',
    email text DEFAULT '',
    page_url text DEFAULT '',
    message text NOT NULL,
    recipient text DEFAULT '',
    status text NOT NULL DEFAULT 'new',
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit bug reports" ON public.bug_reports;
CREATE POLICY "Anyone can submit bug reports"
    ON public.bug_reports
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (char_length(trim(message)) >= 10 AND char_length(message) <= 5000);

DROP POLICY IF EXISTS "Staff can view and manage bug reports" ON public.bug_reports;
CREATE POLICY "Staff can view and manage bug reports"
    ON public.bug_reports
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_profiles up
            WHERE up.id = auth.uid()
              AND up.active = true
              AND lower(up.role) IN ('super_admin', 'second_admin', 'admin', 'staff', 'content_admin', 'editorial', 'viewer')
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.user_profiles up
            WHERE up.id = auth.uid()
              AND up.active = true
              AND lower(up.role) IN ('super_admin', 'second_admin', 'admin', 'staff', 'content_admin', 'editorial')
        )
    );

CREATE TABLE IF NOT EXISTS public.sitemap_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by_email text DEFAULT '',
    total_urls integer NOT NULL DEFAULT 0,
    businesses_count integer NOT NULL DEFAULT 0,
    listings_count integer NOT NULL DEFAULT 0,
    press_count integer NOT NULL DEFAULT 0,
    indexnow_status text DEFAULT 'pending',
    indexnow_submitted_at timestamptz,
    gsc_status text DEFAULT 'unchecked',
    gsc_checked_at timestamptz,
    notes text DEFAULT ''
);

ALTER TABLE public.sitemap_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can read and write sitemap runs" ON public.sitemap_runs;
CREATE POLICY "Staff can read and write sitemap runs"
    ON public.sitemap_runs
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_profiles up
            WHERE up.id = auth.uid()
              AND up.active = true
              AND lower(up.role) IN ('super_admin', 'second_admin', 'admin', 'staff', 'content_admin', 'editorial', 'viewer')
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.user_profiles up
            WHERE up.id = auth.uid()
              AND up.active = true
              AND lower(up.role) IN ('super_admin', 'second_admin', 'admin', 'staff', 'content_admin', 'editorial')
        )
    );

GRANT INSERT ON public.bug_reports TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.bug_reports TO authenticated;
GRANT ALL ON public.bug_reports TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.sitemap_runs TO authenticated;
GRANT ALL ON public.sitemap_runs TO service_role;
