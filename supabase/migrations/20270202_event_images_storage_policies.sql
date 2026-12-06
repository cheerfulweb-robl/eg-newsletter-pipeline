-- Allow public/authenticated uploads to event-images/submissions/<uuid>.<ext>
-- so listing images are stored in Storage rather than base64 strings in Postgres.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read event-images'
  ) THEN
    CREATE POLICY "Public read event-images"
      ON storage.objects FOR SELECT
      TO anon, authenticated
      USING (bucket_id = 'event-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public can upload event-images submissions'
  ) THEN
    CREATE POLICY "Public can upload event-images submissions"
      ON storage.objects FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        bucket_id = 'event-images'
        AND name ~* '^submissions/[0-9a-f-]+\.(jpg|jpeg|png|webp)$'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can manage event-images'
  ) THEN
    CREATE POLICY "Admins can manage event-images"
      ON storage.objects FOR ALL
      TO authenticated
      USING (bucket_id = 'event-images' AND is_admin())
      WITH CHECK (bucket_id = 'event-images' AND is_admin());
  END IF;
END $$;
