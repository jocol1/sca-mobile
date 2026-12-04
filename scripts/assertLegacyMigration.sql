-- Checks the T2.3 move of scripts/seedLegacyDossiers.ts. Fails the session on any mismatch.
DO $assert$
DECLARE
  an uuid := 'b0000000-0000-4000-8000-000000000001';
  binh uuid := 'b0000000-0000-4000-8000-000000000002';
  khanh uuid := 'b0000000-0000-4000-8000-000000000003';
  mai uuid := 'b0000000-0000-4000-8000-000000000004';
  ha uuid := 'b0000000-0000-4000-8000-000000000005';
  lan uuid := 'b0000000-0000-4000-8000-000000000006';
  n integer;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_dossiers' AND column_name = 'stage'
  ) THEN
    RAISE EXCEPTION 'stage column still exists';
  END IF;
  IF to_regclass('public.sca_threads') IS NOT NULL OR to_regclass('public.sca_messages') IS NOT NULL THEN
    RAISE EXCEPTION 'old chat tables still exist';
  END IF;
  IF to_regclass('public.sca_legacy_threads') IS NULL OR to_regclass('public.sca_legacy_messages') IS NULL THEN
    RAISE EXCEPTION 'legacy chat tables are missing';
  END IF;
  IF NOT (
    SELECT c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'sca_legacy_threads'
  ) OR NOT (
    SELECT c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'sca_legacy_messages'
  ) THEN
    RAISE EXCEPTION 'legacy chat RLS is off';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('sca_legacy_threads', 'sca_legacy_messages')
      AND (
        NOT ('authenticated' = ANY (roles))
        OR CASE cmd
          WHEN 'INSERT' THEN COALESCE(with_check, '') NOT LIKE '%auth.uid()%'
          WHEN 'UPDATE' THEN COALESCE(qual, '') NOT LIKE '%auth.uid()%'
            OR COALESCE(with_check, '') NOT LIKE '%auth.uid()%'
          ELSE COALESCE(qual, '') NOT LIKE '%auth.uid()%'
        END
      )
  ) THEN
    RAISE EXCEPTION 'legacy chat policy is not owner-only';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sca_legacy_threads') < 4
     OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sca_legacy_messages') < 3 THEN
    RAISE EXCEPTION 'legacy chat is missing owner policies';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('sca_legacy_threads', 'sca_legacy_messages')
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'old chat triggers still exist';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public' AND p.proname = 'sca_touch_thread_on_message'
  ) THEN
    RAISE EXCEPTION 'sca_touch_thread_on_message still exists';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public' AND p.proname LIKE 'sca_legacy\_%' ESCAPE '\'
  ) THEN
    RAISE EXCEPTION 'migration helper functions were not dropped';
  END IF;

  IF (SELECT count(*) FROM public.sca_dossiers) <> 3 THEN
    RAISE EXCEPTION 'expected 3 smart dossiers, got %', (SELECT count(*) FROM public.sca_dossiers);
  END IF;
  IF (SELECT count(*) FROM public.sca_contacts) <> 3 THEN
    RAISE EXCEPTION 'expected 3 contacts, got %', (SELECT count(*) FROM public.sca_contacts);
  END IF;
  IF (SELECT count(*) FROM public.sca_smart_profiles) <> 3 THEN
    RAISE EXCEPTION 'expected 3 profiles, got %', (SELECT count(*) FROM public.sca_smart_profiles);
  END IF;
  IF (SELECT count(*) FROM public.sca_advisor_plans) <> 4 THEN
    RAISE EXCEPTION 'expected 4 advisor plans, got %', (SELECT count(*) FROM public.sca_advisor_plans);
  END IF;
  IF (SELECT count(*) FROM public.sca_library_items) <> 5 THEN
    RAISE EXCEPTION 'expected 5 library items, got %', (SELECT count(*) FROM public.sca_library_items);
  END IF;
  IF (SELECT count(*) FROM public.sca_contact_relations) <> 1 THEN
    RAISE EXCEPTION 'expected 1 relation, got %', (SELECT count(*) FROM public.sca_contact_relations);
  END IF;
  IF (SELECT count(*) FROM public.sca_interactions) <> 3 THEN
    RAISE EXCEPTION 'expected 3 interactions, got %', (SELECT count(*) FROM public.sca_interactions);
  END IF;
  IF (SELECT count(*) FROM public.sca_follow_ups) <> 1 THEN
    RAISE EXCEPTION 'expected 1 follow-up, got %', (SELECT count(*) FROM public.sca_follow_ups);
  END IF;
  IF (SELECT count(*) FROM public.rooms) <> 0 OR (SELECT count(*) FROM public.room_messages) <> 0 THEN
    RAISE EXCEPTION 'old threads were copied into rooms';
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_threads) <> 2 THEN
    RAISE EXCEPTION 'expected 2 legacy threads, got %', (SELECT count(*) FROM public.sca_legacy_threads);
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_messages) <> 3 THEN
    RAISE EXCEPTION 'expected 3 legacy messages, got %', (SELECT count(*) FROM public.sca_legacy_messages);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_legacy_threads
    WHERE id = 'c0000000-0000-4000-8000-000000000001'
      AND dossier_id = an AND title = 'Anh An'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.sca_legacy_threads
    WHERE id = 'c0000000-0000-4000-8000-000000000002' AND dossier_id IS NULL AND title = 'Nháp'
  ) THEN
    RAISE EXCEPTION 'legacy thread rows were not kept';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_legacy_messages
    WHERE body = 'Mình gửi phương án vốn.' AND direction = 'out'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.sca_legacy_messages
    WHERE body = 'Ok, xem trước Tết.' AND direction = 'in'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.sca_legacy_messages
    WHERE body = 'Tin nháp không có người nhận.' AND direction = 'out'
  ) THEN
    RAISE EXCEPTION 'legacy message rows were not kept';
  END IF;
  IF (SELECT count(*) FROM public.sca_meetings) <> 1 THEN
    RAISE EXCEPTION 'meeting row was lost';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sca_dossiers
    WHERE id = an AND is_favorite AND pinned_at IS NOT NULL AND display_name = 'Nguyễn Văn An'
  ) THEN
    RAISE EXCEPTION 'An dossier was not kept';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_smart_profiles
    WHERE dossier_id = an AND status = 'smart_active' AND data_status = 'valid'
      AND source = 'external' AND source_ref = an::text
  ) THEN
    RAISE EXCEPTION 'An profile is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_smart_profiles
    WHERE dossier_id = khanh AND status = 'smart_archived' AND data_status = 'discarded' AND archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Khanh should be smart_archived';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.sca_dossiers d
    CROSS JOIN jsonb_array_elements(d.fields) elem
    WHERE elem->>'key' LIKE 'counsel%' OR elem->>'key' = 'library_doc'
  ) THEN
    RAISE EXCEPTION 'counsel or library_doc still in fields';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.sca_dossiers d
    CROSS JOIN jsonb_array_elements(d.fields) elem
    WHERE elem->>'key' IN ('interaction', 'upcoming')
      AND position('Loại:' IN elem->>'value') = 0
  ) THEN
    RAISE EXCEPTION 'a history field is missing Loại';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sca_dossiers d
    CROSS JOIN jsonb_array_elements(d.fields) elem
    WHERE d.id = an AND elem->>'key' = 'interaction'
      AND elem->>'value' = E'Ngày: 04/03/2025\nLoại: meet\nGặp tại văn phòng ABC. Nghe pitch giai đoạn 2, hỏi sâu về pháp lý.'
  ) THEN
    RAISE EXCEPTION 'An meet line was not rewritten';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_dossiers d
    CROSS JOIN jsonb_array_elements(d.fields) elem
    WHERE d.id = an AND elem->>'key' = 'interaction'
      AND elem->>'value' = E'Ngày: 01/05/2026\nLoại: meet\nGặp cà phê\nNói về quỹ đất'
  ) THEN
    RAISE EXCEPTION 'already-typed history line was changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_dossiers d
    CROSS JOIN jsonb_array_elements(d.fields) elem
    WHERE d.id = an AND elem->>'key' = 'upcoming'
      AND elem->>'value' = E'Ngày: 08/12/2026\nLoại: other\nCafe vốn bridge — văn phòng ABC'
  ) THEN
    RAISE EXCEPTION 'An upcoming line was not rewritten';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_dossiers d
    CROSS JOIN jsonb_array_elements(d.fields) elem
    WHERE d.id = binh AND elem->>'key' = 'interaction'
      AND elem->>'value' = E'Ngày: 25/11/2026\nLoại: call\nGọi 8 phút. Nhắc Tết, xin banner event 15/12.'
  ) THEN
    RAISE EXCEPTION 'Binh call line was not rewritten';
  END IF;

  SELECT count(*) INTO n FROM public.sca_dossiers d CROSS JOIN jsonb_array_elements(d.fields) elem WHERE d.id = an AND elem->>'key' = 'interaction';
  IF n <> 4 THEN
    RAISE EXCEPTION 'An should keep 4 interaction fields, got %', n;
  END IF;

  IF (SELECT count(*) FROM public.sca_library_items WHERE dossier_id = an AND kind = 'note') <> 2 THEN
    RAISE EXCEPTION 'An should have 2 library notes';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_library_items
    WHERE dossier_id = an AND kind = 'link' AND url = 'https://example.com/mou-kcn-abc'
  ) THEN
    RAISE EXCEPTION 'An link was not copied';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_library_items
    WHERE dossier_id = an AND title = 'MOU KCN ABC giai đoạn 2 — 18/08/2025' AND captured_at = DATE '2025-08-18'
  ) THEN
    RAISE EXCEPTION 'MOU library date was not read';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.sca_library_items
    WHERE url ILIKE '%file:%' OR note ILIKE '%file:%' OR title ILIKE '%file:%'
       OR url LIKE '%:%\%' OR note LIKE 'C:%' OR title LIKE 'C:%'
  ) THEN
    RAISE EXCEPTION 'a local file path was stored as a library item';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sca_advisor_plans
    WHERE dossier_id = an AND mode = 'single' AND advisor_ids = ARRAY['gia_hu']::text[]
      AND plan->>'summary' = 'An đang gấp vốn bridge trước Tết. Quan hệ đủ tin để nói chuyện số, chưa đủ để chia equity.'
      AND steps->0->>'insight' = 'Mất cửa sổ vốn trước Tết'
  ) THEN
    RAISE EXCEPTION 'An current counsel plan is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_advisor_plans
    WHERE dossier_id = an AND advisor_ids = ARRAY['ton_quyen']::text[]
      AND plan->>'summary' = 'Mới ký MOU, chưa nói vốn.'
  ) THEN
    RAISE EXCEPTION 'An older counsel plan is missing';
  END IF;
  IF (SELECT count(*) FROM public.sca_advisor_plans WHERE dossier_id = an) <> 2 THEN
    RAISE EXCEPTION 'An live counsel was duplicated on top of history';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_advisor_plans
    WHERE dossier_id = binh AND mode = 'council' AND advisor_ids = ARRAY['gia_hu', 'ton_quyen']::text[]
  ) THEN
    RAISE EXCEPTION 'Binh council plan is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_advisor_plans
    WHERE dossier_id = khanh AND advisor_ids = ARRAY['gia_hu']::text[]
      AND plan->>'summary' = 'Duyệt vốn trên 50 tỷ.'
  ) THEN
    RAISE EXCEPTION 'Khanh plan was not saved with the fallback advisor';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sca_contacts
    WHERE id = mai AND full_name = 'Mai Trần' AND is_important AND phone = '0909000111'
      AND email = 'mai@delta.vn' AND company = 'Quỹ Delta' AND job_title = 'CEO'
      AND notes LIKE '%Giới thiệu An năm 2024.%'
      AND notes LIKE '%Ghi chú tay về quỹ Delta%'
  ) THEN
    RAISE EXCEPTION 'Mai contact is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_contacts
    WHERE id = ha AND full_name = 'Hà Nguyễn' AND nickname = 'Cô Hà' AND birthday = DATE '1989-07-22'
  ) THEN
    RAISE EXCEPTION 'Ha contact is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_contacts
    WHERE id = lan AND full_name = 'Cô Lan' AND birthday IS NULL
  ) THEN
    RAISE EXCEPTION 'Lan contact is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_contact_relations
    WHERE owner_id = 'a0000000-0000-4000-8000-000000000001'
      AND from_source = 'external' AND from_ref = mai::text
      AND to_source = 'external' AND to_ref = ha::text
      AND relation_type = 'bạn'
  ) THEN
    RAISE EXCEPTION 'Mai → Ha relation is missing';
  END IF;

  IF (SELECT count(*) FROM public.sca_interactions WHERE source_ref = mai::text AND kind = 'call') <> 1 THEN
    RAISE EXCEPTION 'Mai call interaction missing';
  END IF;
  IF (SELECT count(*) FROM public.sca_interactions WHERE source_ref = mai::text AND kind = 'meet') <> 1 THEN
    RAISE EXCEPTION 'Mai meet interaction missing';
  END IF;
  IF (SELECT count(*) FROM public.sca_interactions WHERE source_ref = mai::text AND kind = 'email') <> 1 THEN
    RAISE EXCEPTION 'Mai email interaction missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_interactions
    WHERE source_ref = mai::text AND kind = 'call' AND occurred_at = '2026-01-02 00:00:00+00'
  ) THEN
    RAISE EXCEPTION 'Mai call date was not parsed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_follow_ups
    WHERE source_ref = mai::text AND due_at = DATE '2026-12-20' AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Mai follow-up is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_meetings WHERE title = 'Cafe với Mai' AND dossier_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Mai meeting should remain with a null dossier';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sca_legacy_migration_log
    WHERE phase = 'info' AND reason = 'meeting_source_ref'
      AND record_id = 'd0000000-0000-4000-8000-000000000001'
      AND source_ref = mai::text
  ) THEN
    RAISE EXCEPTION 'Mai meeting source_ref was not logged';
  END IF;

  IF (SELECT count(*) FROM public.sca_legacy_migration_log WHERE phase = 'skip' AND reason = 'library_local_path') <> 3 THEN
    RAISE EXCEPTION 'expected 3 local library skips';
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_migration_log WHERE phase = 'skip' AND reason = 'relation_unmatched') <> 2 THEN
    RAISE EXCEPTION 'expected 2 unmatched relations';
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_migration_log WHERE phase = 'skip' AND reason = 'advisor_unknown') <> 1 THEN
    RAISE EXCEPTION 'expected 1 unknown advisor';
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_migration_log WHERE phase = 'skip' AND reason = 'thread_not_dm') <> 2 THEN
    RAISE EXCEPTION 'expected 2 unmoved threads';
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_migration_log WHERE phase = 'skip' AND reason = 'upcoming_no_date') <> 1 THEN
    RAISE EXCEPTION 'expected 1 undated upcoming skip';
  END IF;
  IF (SELECT count(*) FROM public.sca_legacy_migration_log WHERE phase = 'skip' AND reason = 'birthday_invalid') <> 1 THEN
    RAISE EXCEPTION 'expected 1 invalid birthday';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'before' AND table_name = 'sca_dossiers_source' AND reason = 'count') <> 3 THEN
    RAISE EXCEPTION 'before source count was not 3';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'before' AND table_name = 'sca_dossiers_smart' AND reason = 'count') <> 3 THEN
    RAISE EXCEPTION 'before smart count was not 3';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'after' AND table_name = 'sca_dossiers' AND reason = 'count') <> 3 THEN
    RAISE EXCEPTION 'after dossier count was not logged as 3';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'after' AND table_name = 'sca_contacts' AND reason = 'count') <> 3 THEN
    RAISE EXCEPTION 'after contact count was not logged as 3';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'before' AND table_name = 'sca_threads' AND reason = 'count') <> 2 THEN
    RAISE EXCEPTION 'before thread count was not 2';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'before' AND table_name = 'sca_messages' AND reason = 'count') <> 3 THEN
    RAISE EXCEPTION 'before message count was not 3';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'after' AND table_name = 'sca_legacy_threads' AND reason = 'count') <> 2 THEN
    RAISE EXCEPTION 'after legacy thread count was not 2';
  END IF;
  IF (SELECT row_count FROM public.sca_legacy_migration_log WHERE phase = 'after' AND table_name = 'sca_legacy_messages' AND reason = 'count') <> 3 THEN
    RAISE EXCEPTION 'after legacy message count was not 3';
  END IF;
END;
$assert$;
