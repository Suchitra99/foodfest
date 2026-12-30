-- =============================================================================
-- Migration 0002: Storage Buckets, Realtime Publication & Optional pg_cron
-- =============================================================================

-- 1. STORAGE BUCKETS ----------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'food-photos',
    'food-photos',
    true,                                   -- Public read (photos contain food, not PII)
    5242880,                                -- 5 MB max
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'report-evidence',
    'report-evidence',
    false,                                  -- Private: reporter + admin only
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
on conflict (id) do nothing;

-- Storage RLS for food-photos: folder prefix must equal auth.uid()
create policy "food_photos_public_read"
  on storage.objects for select
  using (bucket_id = 'food-photos');

create policy "food_photos_owner_upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'food-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "food_photos_owner_update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'food-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "food_photos_owner_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'food-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Storage RLS for report-evidence: reporter + admin only
create policy "report_evidence_upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'report-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "report_evidence_read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'report-evidence'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- 2. REALTIME PUBLICATION -----------------------------------------------------
-- Enables live updates for status tracking and instant alert badges.
alter publication supabase_realtime add table public.donation_listings;
alter publication supabase_realtime add table public.waste_requests;
alter publication supabase_realtime add table public.alerts;

-- 3. OPTIONAL pg_cron SCHEDULE ------------------------------------------------
-- Uncomment the block below ONLY if `pg_cron` is enabled in your Supabase project
-- (Database -> Extensions -> pg_cron). Otherwise, Phase 3's /api/cron/run route
-- handles this safely via Vercel Cron or an external scheduler.
/*
create extension if not exists pg_cron;

select cron.schedule(
  'expire-stale-donations',
  '*/10 * * * *',
  $$ select public.expire_stale_donations(); $$
);

select cron.schedule(
  'generate-expiry-alerts',
  '*/15 * * * *',
  $$ select public.generate_expiry_alerts(); $$
);
*/
