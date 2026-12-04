-- T2.3 / T2.3b: move the old dossier shape onto the web tables.
-- stage=source → sca_contacts. stage=smart → sca_dossiers + sca_smart_profiles.
-- counsel_* → sca_advisor_plans. library_doc → sca_library_items (local paths are logged and dropped).
-- source_relation → sca_contact_relations when both people are Source contacts.
-- interaction / upcoming on a smart dossier stay in fields, rewritten to the web history line.
-- A meeting that pointed at a Source dossier logs source_ref of the matching contact before dossier_id is cleared.
-- T2.3b: rename sca_threads / sca_messages to sca_legacy_* (rows stay), owner-only RLS, drop the old triggers.
-- Then drop stage. Old threads are dossier role-play, not a user DM, and are not copied into rooms.
-- Safe to run again: if stage is already gone, the data move is skipped and chat tables are only renamed.

CREATE TABLE IF NOT EXISTS public.sca_legacy_migration_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ran_at timestamptz NOT NULL DEFAULT now(),
  phase text NOT NULL CHECK (phase IN ('before', 'after', 'skip', 'info')),
  table_name text NOT NULL,
  row_count integer,
  owner_id uuid,
  record_id uuid,
  reason text NOT NULL,
  detail text NOT NULL DEFAULT '',
  source_ref text
);

COMMENT ON TABLE public.sca_legacy_migration_log IS
  'T2.3 audit of the legacy dossier move: before/after counts and rows that could not be copied.';

ALTER TABLE public.sca_legacy_migration_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sca_legacy_migration_log_select ON public.sca_legacy_migration_log;
CREATE POLICY sca_legacy_migration_log_select ON public.sca_legacy_migration_log
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

GRANT SELECT ON public.sca_legacy_migration_log TO authenticated;
GRANT SELECT, INSERT ON public.sca_legacy_migration_log TO service_role;

CREATE OR REPLACE FUNCTION public.sca_legacy_log(
  p_phase text,
  p_table text,
  p_count integer,
  p_owner uuid,
  p_record uuid,
  p_reason text,
  p_detail text,
  p_source_ref text DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO public.sca_legacy_migration_log (
    phase, table_name, row_count, owner_id, record_id, reason, detail, source_ref
  )
  VALUES (
    p_phase, p_table, p_count, p_owner, p_record, p_reason, COALESCE(p_detail, ''),
    NULLIF(btrim(COALESCE(p_source_ref, '')), '')
  );
$$;

CREATE OR REPLACE FUNCTION public.sca_legacy_field(fields jsonb, wanted text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT btrim(elem->>'value')
  FROM jsonb_array_elements(COALESCE(fields, '[]'::jsonb)) elem
  WHERE elem->>'key' = wanted
    AND btrim(COALESCE(elem->>'value', '')) <> ''
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sca_legacy_is_local_file(raw text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  value text := btrim(COALESCE(raw, ''));
  tail text := value;
BEGIN
  IF value = '' THEN
    RETURN false;
  END IF;
  IF position(' · ' IN value) > 0 THEN
    tail := btrim(substr(value, position(' · ' IN value) + 3));
  END IF;
  RETURN tail ~* '^(file:|content:|ph:|assets-library:|asset:|blob:)'
    OR tail ~ '^[A-Za-z]:\\'
    OR tail ~ '^\\\\'
    OR tail ~ '^/(data|storage|sdcard|var|private|Users|tmp|mnt)/'
    OR value ~* '(file:|content:|ph:|assets-library:|asset:|blob:)';
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_legacy_http_url(raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  found text;
BEGIN
  found := (regexp_match(btrim(COALESCE(raw, '')), 'https?://[^[:space:]]+'))[1];
  IF found IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN regexp_replace(found, '[.,);]+$', '');
END;
$$;

-- Same order as lib/sca/core/historyKind.ts inferHistoryKind.
CREATE OR REPLACE FUNCTION public.sca_legacy_infer_kind(note text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  text_value text := lower(COALESCE(note, ''));
BEGIN
  IF text_value ~ '(email|e-mail|(^|[^[:alnum:]])thư([^[:alnum:]]|$))' THEN
    RETURN 'email';
  END IF;
  IF text_value ~ '(gọi|cuộc gọi|điện thoại|(^|[^[:alnum:]])call([^[:alnum:]]|$))' THEN
    RETURN 'call';
  END IF;
  IF text_value ~ '(zalo|tin nhắn|nhắn|(^|[^[:alnum:]])chat([^[:alnum:]]|$)|(^|[^[:alnum:]])sms([^[:alnum:]]|$))' THEN
    RETURN 'message';
  END IF;
  IF text_value ~ '(gặp|họp|(^|[^[:alnum:]])meeting([^[:alnum:]]|$))' THEN
    RETURN 'meet';
  END IF;
  RETURN 'other';
END;
$$;

-- Ngày: dd/mm/yyyy \n Loại: <kind> \n <title> \n <body>. Rows that already have Loại stay as stored.
CREATE OR REPLACE FUNCTION public.sca_legacy_history_value(raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  value text := btrim(COALESCE(raw, ''));
  when_text text := '';
  rest text := value;
  break_at integer;
  kind text;
  type_kind text;
  title text;
  body text;
  note text;
BEGIN
  IF value = '' THEN
    RETURN '';
  END IF;
  IF left(value, 6) = 'Ngày: ' THEN
    break_at := position(E'\n' IN value);
    IF break_at = 0 THEN
      when_text := btrim(substr(value, 7));
      rest := '';
    ELSE
      when_text := btrim(substr(value, 7, break_at - 7));
      rest := substr(value, break_at + 1);
    END IF;
    type_kind := substring(rest FROM '^Loại:[[:space:]]*([A-Za-z]+)');
    IF type_kind IN ('meet', 'call', 'message', 'email', 'other') THEN
      RETURN left(value, 500);
    END IF;
  END IF;

  kind := public.sca_legacy_infer_kind(rest);
  break_at := position(E'\n' IN rest);
  IF break_at = 0 THEN
    title := btrim(rest);
    body := '';
  ELSE
    title := btrim(substr(rest, 1, break_at - 1));
    body := btrim(substr(rest, break_at + 1));
  END IF;
  IF title <> '' AND body <> '' THEN
    note := title || E'\n' || body;
  ELSE
    note := COALESCE(NULLIF(title, ''), body);
  END IF;
  RETURN left(concat_ws(
    E'\n',
    CASE WHEN when_text <> '' THEN 'Ngày: ' || left(when_text, 40) END,
    'Loại: ' || kind,
    NULLIF(note, '')
  ), 500);
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_legacy_vi_date(raw text)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  matched text[];
  parsed date;
BEGIN
  matched := regexp_match(btrim(COALESCE(raw, '')), '^(\d{1,2})/(\d{1,2})/(\d{4})$');
  IF matched IS NULL THEN
    RETURN NULL;
  END IF;
  BEGIN
    parsed := make_date(matched[3]::integer, matched[2]::integer, matched[1]::integer);
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  RETURN parsed;
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_legacy_lines(raw text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT jsonb_agg(left(line, 240) ORDER BY ord)
    FROM (
      SELECT btrim(part) AS line, ord
      FROM regexp_split_to_table(COALESCE(raw, ''), E'\n') WITH ORDINALITY AS s(part, ord)
      WHERE btrim(part) <> ''
      ORDER BY ord
      LIMIT 5
    ) clipped
  ), '[]'::jsonb);
$$;

CREATE OR REPLACE FUNCTION public.sca_legacy_advisor_ids(raw text)
RETURNS text[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  part text;
  found text;
  ids text[] := '{}';
BEGIN
  IF btrim(COALESCE(raw, '')) = '' THEN
    RETURN ids;
  END IF;
  FOREACH part IN ARRAY regexp_split_to_array(raw, '[·,|]')
  LOOP
    part := btrim(part);
    IF part = '' THEN
      CONTINUE;
    END IF;
    SELECT advisor.id INTO found
    FROM (
      VALUES
        ('gia_hu', 'Giả Hủ'),
        ('quach_gia', 'Quách Gia'),
        ('truong_luong', 'Trương Lương'),
        ('gia_cat_luong', 'Gia Cát Lượng'),
        ('tuan_uc', 'Tuân Úc'),
        ('tu_ma_y', 'Tư Mã Ý'),
        ('tao_thao', 'Tào Tháo'),
        ('luu_bi', 'Lưu Bị'),
        ('ton_quyen', 'Tôn Quyền'),
        ('ly_the_dan', 'Lý Thế Dân'),
        ('chu_nguyen_chuong', 'Chu Nguyên Chương'),
        ('han_tin', 'Hàn Tín')
    ) AS advisor(id, name)
    WHERE advisor.id = part
       OR public.vn_normalize(advisor.name) = public.vn_normalize(part)
    LIMIT 1;
    IF found IS NOT NULL AND NOT found = ANY (ids) THEN
      ids := ids || found;
    END IF;
    EXIT WHEN cardinality(ids) = 3;
  END LOOP;
  RETURN ids;
END;
$$;

-- T2.3b: keep the old dossier chat. Rename, owner-only RLS, no triggers that write sca_threads.
CREATE OR REPLACE FUNCTION public.sca_legacy_keep_chat()
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF to_regclass('public.sca_messages') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS sca_messages_touch_thread ON public.sca_messages;
  END IF;
  IF to_regclass('public.sca_legacy_messages') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS sca_messages_touch_thread ON public.sca_legacy_messages;
  END IF;
  IF to_regclass('public.sca_threads') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS sca_threads_updated_at ON public.sca_threads;
  END IF;
  IF to_regclass('public.sca_legacy_threads') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS sca_threads_updated_at ON public.sca_legacy_threads;
  END IF;
  DROP FUNCTION IF EXISTS public.sca_touch_thread_on_message();

  IF to_regclass('public.sca_messages') IS NOT NULL AND to_regclass('public.sca_legacy_messages') IS NULL THEN
    ALTER TABLE public.sca_messages RENAME TO sca_legacy_messages;
  END IF;
  IF to_regclass('public.sca_threads') IS NOT NULL AND to_regclass('public.sca_legacy_threads') IS NULL THEN
    ALTER TABLE public.sca_threads RENAME TO sca_legacy_threads;
  END IF;

  IF to_regclass('public.sca_legacy_threads') IS NOT NULL THEN
    ALTER TABLE public.sca_legacy_threads ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS sca_threads_select ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_threads_insert ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_threads_update ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_threads_delete ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_legacy_threads_select ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_legacy_threads_insert ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_legacy_threads_update ON public.sca_legacy_threads;
    DROP POLICY IF EXISTS sca_legacy_threads_delete ON public.sca_legacy_threads;
    CREATE POLICY sca_legacy_threads_select ON public.sca_legacy_threads
      FOR SELECT TO authenticated
      USING (owner_id = (SELECT auth.uid()));
    CREATE POLICY sca_legacy_threads_insert ON public.sca_legacy_threads
      FOR INSERT TO authenticated
      WITH CHECK (owner_id = (SELECT auth.uid()));
    CREATE POLICY sca_legacy_threads_update ON public.sca_legacy_threads
      FOR UPDATE TO authenticated
      USING (owner_id = (SELECT auth.uid()))
      WITH CHECK (owner_id = (SELECT auth.uid()));
    CREATE POLICY sca_legacy_threads_delete ON public.sca_legacy_threads
      FOR DELETE TO authenticated
      USING (owner_id = (SELECT auth.uid()));
    COMMENT ON TABLE public.sca_legacy_threads IS
      'T2.3b: hội thoại cũ theo dossier. Giữ nguyên dòng, không copy sang rooms.';
  END IF;

  IF to_regclass('public.sca_legacy_messages') IS NOT NULL THEN
    ALTER TABLE public.sca_legacy_messages ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS sca_messages_select ON public.sca_legacy_messages;
    DROP POLICY IF EXISTS sca_messages_insert ON public.sca_legacy_messages;
    DROP POLICY IF EXISTS sca_messages_delete ON public.sca_legacy_messages;
    DROP POLICY IF EXISTS sca_legacy_messages_select ON public.sca_legacy_messages;
    DROP POLICY IF EXISTS sca_legacy_messages_insert ON public.sca_legacy_messages;
    DROP POLICY IF EXISTS sca_legacy_messages_delete ON public.sca_legacy_messages;
    CREATE POLICY sca_legacy_messages_select ON public.sca_legacy_messages
      FOR SELECT TO authenticated
      USING (owner_id = (SELECT auth.uid()));
    CREATE POLICY sca_legacy_messages_insert ON public.sca_legacy_messages
      FOR INSERT TO authenticated
      WITH CHECK (owner_id = (SELECT auth.uid()));
    CREATE POLICY sca_legacy_messages_delete ON public.sca_legacy_messages
      FOR DELETE TO authenticated
      USING (owner_id = (SELECT auth.uid()));
    COMMENT ON TABLE public.sca_legacy_messages IS
      'T2.3b: tin của hội thoại cũ. Giữ nguyên dòng.';
  END IF;
END;
$$;

DO $migrate$
DECLARE
  rec record;
  elem jsonb;
  cleaned jsonb;
  key text;
  val text;
  library_url text;
  library_title text;
  captured date;
  date_parts text[];
  rels text[] := '{}';
  hist text[] := '{}';
  ups text[] := '{}';
  notes_parts text[] := '{}';
  extra_keys text[] := '{}';
  parsed jsonb;
  entry jsonb;
  seen text[] := '{}';
  situation text;
  move text;
  avoid text;
  ask text;
  advisor_label text;
  advisor_ids text[];
  plan_mode text;
  plan_body jsonb;
  step_items jsonb;
  note_items jsonb;
  plan_at timestamptz;
  sig text;
  part text;
  unknown_parts text[] := '{}';
  person_name text;
  alias_name text;
  person_phone text;
  person_email text;
  person_company text;
  person_title text;
  person_sector text;
  person_birthday date;
  note_text text;
  has_name boolean;
  has_phone boolean;
  format_ok boolean;
  data_status text;
  profile_status text;
  bit record;
  rel_name text;
  rel_role text;
  rel_pos integer;
  match_ids uuid[];
  self_match boolean;
  new_relation uuid;
  when_text text;
  parsed_date date;
  occurred timestamptz;
  history_kind text;
  interaction_kind text;
  thread record;
  meeting record;
  dossiers_before integer;
  source_before integer;
  smart_before integer;
  contacts_before integer;
  profiles_before integer;
  plans_before integer;
  library_before integer;
  relations_before integer;
  interactions_before integer;
  follow_ups_before integer;
  threads_before integer;
  messages_before integer;
  meetings_before integer;
  rooms_before integer;
  room_messages_before integer;
  smart_interaction_before integer := 0;
  smart_upcoming_before integer := 0;
  smart_interaction_after integer;
  smart_upcoming_after integer;
  skip_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_dossiers' AND column_name = 'stage'
  ) THEN
    PERFORM public.sca_legacy_keep_chat();
    PERFORM public.sca_legacy_log(
      'info', 'sca_dossiers', NULL, NULL, NULL, 'already_migrated',
      'Cột stage không còn. Bỏ qua chuyển dữ liệu. Hội thoại cũ nằm ở sca_legacy_threads / sca_legacy_messages.'
    );
    RETURN;
  END IF;

  DROP TABLE IF EXISTS legacy_source_rows;
  DROP TABLE IF EXISTS legacy_source_bits;
  CREATE TEMP TABLE legacy_source_rows (
    dossier_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    full_name text NOT NULL,
    nickname text,
    job_title text,
    company text,
    industry text,
    phone text,
    email text,
    birthday date,
    city text,
    notes text NOT NULL DEFAULT '',
    is_important boolean NOT NULL DEFAULT false,
    archived_at timestamptz,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    sectors text[] NOT NULL DEFAULT '{}'
  ) ON COMMIT DROP;
  CREATE TEMP TABLE legacy_source_bits (
    dossier_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    kind text NOT NULL,
    value text NOT NULL
  ) ON COMMIT DROP;

  SELECT count(*)::integer INTO dossiers_before FROM public.sca_dossiers;
  SELECT count(*)::integer INTO source_before FROM public.sca_dossiers WHERE stage = 'source';
  SELECT count(*)::integer INTO smart_before FROM public.sca_dossiers WHERE stage = 'smart';
  SELECT count(*)::integer INTO contacts_before FROM public.sca_contacts;
  SELECT count(*)::integer INTO profiles_before FROM public.sca_smart_profiles;
  SELECT count(*)::integer INTO plans_before FROM public.sca_advisor_plans;
  SELECT count(*)::integer INTO library_before FROM public.sca_library_items;
  SELECT count(*)::integer INTO relations_before FROM public.sca_contact_relations;
  SELECT count(*)::integer INTO interactions_before FROM public.sca_interactions;
  SELECT count(*)::integer INTO follow_ups_before FROM public.sca_follow_ups;
  SELECT count(*)::integer INTO threads_before FROM public.sca_threads;
  SELECT count(*)::integer INTO messages_before FROM public.sca_messages;
  SELECT count(*)::integer INTO meetings_before FROM public.sca_meetings;
  SELECT count(*)::integer INTO rooms_before FROM public.rooms;
  SELECT count(*)::integer INTO room_messages_before FROM public.room_messages;

  PERFORM public.sca_legacy_log('before', 'sca_dossiers', dossiers_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_dossiers_source', source_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_dossiers_smart', smart_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_contacts', contacts_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_smart_profiles', profiles_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_advisor_plans', plans_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_library_items', library_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_contact_relations', relations_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_interactions', interactions_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_follow_ups', follow_ups_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_threads', threads_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_messages', messages_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'sca_meetings', meetings_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'rooms', rooms_before, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('before', 'room_messages', room_messages_before, NULL, NULL, 'count', '');

  FOR rec IN
    SELECT id, owner_id, display_name, fields, stage, is_favorite, archived_at, created_at, updated_at
    FROM public.sca_dossiers
    ORDER BY created_at, id
  LOOP
    cleaned := '[]'::jsonb;
    rels := '{}';
    hist := '{}';
    ups := '{}';
    notes_parts := '{}';
    extra_keys := '{}';
    seen := '{}';

    FOR elem IN
      SELECT value FROM jsonb_array_elements(COALESCE(rec.fields, '[]'::jsonb)) AS t(value)
    LOOP
      key := COALESCE(elem->>'key', '');
      val := btrim(COALESCE(elem->>'value', ''));

      IF key = 'library_doc' THEN
        IF val <> '' AND public.sca_legacy_is_local_file(val) THEN
          PERFORM public.sca_legacy_log(
            'skip', 'sca_library_items', NULL, rec.owner_id, rec.id, 'library_local_path',
            'File thư viện chỉ có đường dẫn trên máy, không có object trong bucket sca-files: ' || left(val, 500)
          );
        ELSIF val <> '' AND rec.stage = 'source' THEN
          notes_parts := notes_parts || val;
          PERFORM public.sca_legacy_log(
            'info', 'sca_contacts', NULL, rec.owner_id, rec.id, 'library_source_note',
            'library_doc của hồ sơ Source không còn dossier sau khi chuyển, đã ghi vào ghi chú contact: ' || left(val, 500)
          );
        ELSIF val <> '' THEN
          library_url := public.sca_legacy_http_url(val);
          date_parts := regexp_match(val, '(\d{1,2})/(\d{1,2})/(\d{4})');
          captured := NULL;
          IF date_parts IS NOT NULL THEN
            captured := public.sca_legacy_vi_date(date_parts[1] || '/' || date_parts[2] || '/' || date_parts[3]);
          END IF;
          captured := COALESCE(captured, (timezone('utc', now()))::date);
          IF library_url IS NOT NULL THEN
            library_title := left(btrim(regexp_replace(val, 'https?://[^[:space:]]+', '', 'g')), 200);
            IF library_title = '' THEN
              library_title := left(library_url, 200);
            END IF;
            INSERT INTO public.sca_library_items (owner_id, dossier_id, kind, title, url, note, captured_at)
            VALUES (rec.owner_id, rec.id, 'link', library_title, left(library_url, 2000), '', captured);
          ELSE
            library_title := left(btrim(split_part(val, E'\n', 1)), 200);
            IF library_title = '' THEN
              library_title := 'Tài liệu';
            END IF;
            INSERT INTO public.sca_library_items (owner_id, dossier_id, kind, title, url, note, captured_at)
            VALUES (rec.owner_id, rec.id, 'note', library_title, '', left(val, 2000), captured);
          END IF;
        END IF;
        CONTINUE;
      END IF;

      IF key IN (
        'counsel', 'counsel_situation', 'counsel_move', 'counsel_avoid', 'counsel_ask', 'counsel_advisor', 'counsel_plans'
      ) THEN
        CONTINUE;
      END IF;

      IF rec.stage = 'source' AND key = 'source_relation' AND val <> '' THEN
        rels := rels || val;
      ELSIF rec.stage = 'source' AND key IN ('source_history', 'interaction') AND val <> '' THEN
        hist := hist || val;
      ELSIF rec.stage = 'source' AND key = 'upcoming' AND val <> '' THEN
        ups := ups || val;
      ELSIF rec.stage = 'source' AND key = 'source_note' AND val <> '' THEN
        notes_parts := notes_parts || val;
      ELSIF rec.stage = 'source' AND val <> '' AND key NOT IN (
        'alias', 'full_name', 'phone', 'email', 'birth_date', 'company', 'title', 'sector', 'hometown'
      ) THEN
        notes_parts := notes_parts || (key || ': ' || val);
        extra_keys := extra_keys || key;
      ELSIF rec.stage = 'smart' AND key IN ('interaction', 'upcoming') THEN
        IF key = 'interaction' THEN
          smart_interaction_before := smart_interaction_before + 1;
        ELSE
          smart_upcoming_before := smart_upcoming_before + 1;
        END IF;
        elem := jsonb_set(elem, '{value}', to_jsonb(public.sca_legacy_history_value(elem->>'value')));
        cleaned := cleaned || jsonb_build_array(elem);
      ELSIF rec.stage = 'smart' THEN
        cleaned := cleaned || jsonb_build_array(elem);
      END IF;
    END LOOP;

    IF rec.stage = 'smart' THEN
      parsed := NULL;
      BEGIN
        IF public.sca_legacy_field(rec.fields, 'counsel_plans') IS NOT NULL THEN
          parsed := public.sca_legacy_field(rec.fields, 'counsel_plans')::jsonb;
        END IF;
      EXCEPTION WHEN others THEN
        parsed := NULL;
        PERFORM public.sca_legacy_log(
          'skip', 'sca_advisor_plans', NULL, rec.owner_id, rec.id, 'counsel_json',
          'counsel_plans không phải JSON, bỏ qua lịch sử quân sư này.'
        );
      END;

      IF parsed IS NOT NULL AND jsonb_typeof(parsed) = 'array' THEN
        FOR entry IN
          SELECT value FROM jsonb_array_elements(parsed) AS t(value)
        LOOP
          IF jsonb_typeof(entry) <> 'object' THEN
            CONTINUE;
          END IF;
          situation := btrim(COALESCE(entry->>'situation', ''));
          move := btrim(COALESCE(entry->>'move', ''));
          avoid := btrim(COALESCE(entry->>'avoid', ''));
          ask := btrim(COALESCE(entry->>'ask', ''));
          advisor_label := btrim(COALESCE(entry->>'advisor', ''));
          advisor_ids := public.sca_legacy_advisor_ids(advisor_label);
          unknown_parts := '{}';
          IF advisor_label <> '' THEN
            FOREACH part IN ARRAY regexp_split_to_array(advisor_label, '[·,|]')
            LOOP
              part := btrim(part);
              IF part <> '' AND cardinality(public.sca_legacy_advisor_ids(part)) = 0 THEN
                unknown_parts := unknown_parts || part;
              END IF;
            END LOOP;
          END IF;
          IF cardinality(advisor_ids) = 0 THEN
            advisor_ids := ARRAY['gia_hu'];
          END IF;
          IF cardinality(unknown_parts) > 0 THEN
            PERFORM public.sca_legacy_log(
              'skip', 'sca_advisor_plans', NULL, rec.owner_id, rec.id, 'advisor_unknown',
              'Không nhận quân sư "' || array_to_string(unknown_parts, ', ') || '", dùng gia_hu.'
            );
          END IF;
          IF COALESCE(entry->>'mode', '') = 'council' AND cardinality(advisor_ids) >= 2 THEN
            plan_mode := 'council';
          ELSE
            plan_mode := 'single';
          END IF;
          plan_body := jsonb_build_object(
            'summary', left(situation, 800),
            'approach', public.sca_legacy_lines(move),
            'talkPoints', '[]'::jsonb,
            'avoid', public.sca_legacy_lines(avoid),
            'nextQuestions', public.sca_legacy_lines(ask)
          );
          IF situation = '' AND plan_body->'approach' = '[]'::jsonb
             AND plan_body->'avoid' = '[]'::jsonb AND plan_body->'nextQuestions' = '[]'::jsonb THEN
            CONTINUE;
          END IF;
          sig := lower(situation) || '|' || lower(move) || '|' || lower(avoid) || '|' || lower(ask);
          seen := seen || sig;
          step_items := '[]'::jsonb;
          note_items := '[]'::jsonb;
          IF jsonb_typeof(entry->'steps') = 'array' THEN
            SELECT
              COALESCE(jsonb_agg(jsonb_build_object(
                'found', CASE WHEN answer <> '' THEN jsonb_build_array(left(answer, 240)) ELSE '[]'::jsonb END,
                'insight', left(answer, 500),
                'confidence', CASE WHEN answer <> '' THEN 70 ELSE 0 END,
                'sources', '[]'::jsonb
              ) ORDER BY ord), '[]'::jsonb),
              COALESCE(jsonb_agg(to_jsonb(answer) ORDER BY ord), '[]'::jsonb)
            INTO step_items, note_items
            FROM (
              SELECT left(btrim(COALESCE(item->>'answer', '')), 500) AS answer, ord
              FROM jsonb_array_elements(entry->'steps') WITH ORDINALITY AS s(item, ord)
              ORDER BY ord
              LIMIT 5
            ) steps_in;
            step_items := COALESCE(step_items, '[]'::jsonb);
            note_items := COALESCE(note_items, '[]'::jsonb);
          END IF;
          BEGIN
            plan_at := (entry->>'at')::timestamptz;
          EXCEPTION WHEN others THEN
            plan_at := rec.created_at;
          END;
          INSERT INTO public.sca_advisor_plans (
            owner_id, dossier_id, mode, advisor_ids, steps, notes, plan, created_at
          ) VALUES (
            rec.owner_id, rec.id, plan_mode, advisor_ids, step_items, note_items, plan_body, COALESCE(plan_at, rec.created_at)
          );
        END LOOP;
      ELSIF parsed IS NOT NULL THEN
        PERFORM public.sca_legacy_log(
          'skip', 'sca_advisor_plans', NULL, rec.owner_id, rec.id, 'counsel_json',
          'counsel_plans không phải mảng JSON.'
        );
      END IF;

      situation := COALESCE(public.sca_legacy_field(rec.fields, 'counsel_situation'), '');
      IF situation = '' THEN
        situation := COALESCE(public.sca_legacy_field(rec.fields, 'counsel'), '');
      END IF;
      move := COALESCE(public.sca_legacy_field(rec.fields, 'counsel_move'), '');
      avoid := COALESCE(public.sca_legacy_field(rec.fields, 'counsel_avoid'), '');
      ask := COALESCE(public.sca_legacy_field(rec.fields, 'counsel_ask'), '');
      advisor_label := COALESCE(public.sca_legacy_field(rec.fields, 'counsel_advisor'), '');
      sig := lower(situation) || '|' || lower(move) || '|' || lower(avoid) || '|' || lower(ask);
      IF (situation <> '' OR move <> '' OR avoid <> '' OR ask <> '') AND NOT sig = ANY (seen) THEN
        advisor_ids := public.sca_legacy_advisor_ids(advisor_label);
        IF advisor_label <> '' AND cardinality(advisor_ids) = 0 THEN
          PERFORM public.sca_legacy_log(
            'skip', 'sca_advisor_plans', NULL, rec.owner_id, rec.id, 'advisor_unknown',
            'Không nhận quân sư "' || advisor_label || '", dùng gia_hu.'
          );
        ELSIF advisor_label <> '' THEN
          unknown_parts := '{}';
          FOREACH part IN ARRAY regexp_split_to_array(advisor_label, '[·,|]')
          LOOP
            part := btrim(part);
            IF part <> '' AND cardinality(public.sca_legacy_advisor_ids(part)) = 0 THEN
              unknown_parts := unknown_parts || part;
            END IF;
          END LOOP;
          IF cardinality(unknown_parts) > 0 THEN
            PERFORM public.sca_legacy_log(
              'skip', 'sca_advisor_plans', NULL, rec.owner_id, rec.id, 'advisor_unknown',
              'Không nhận quân sư "' || array_to_string(unknown_parts, ', ') || '".'
            );
          END IF;
        END IF;
        IF cardinality(advisor_ids) = 0 THEN
          advisor_ids := ARRAY['gia_hu'];
        END IF;
        plan_mode := CASE WHEN cardinality(advisor_ids) >= 2 THEN 'council' ELSE 'single' END;
        plan_body := jsonb_build_object(
          'summary', left(situation, 800),
          'approach', public.sca_legacy_lines(move),
          'talkPoints', '[]'::jsonb,
          'avoid', public.sca_legacy_lines(avoid),
          'nextQuestions', public.sca_legacy_lines(ask)
        );
        INSERT INTO public.sca_advisor_plans (
          owner_id, dossier_id, mode, advisor_ids, steps, notes, plan, created_at
        ) VALUES (
          rec.owner_id, rec.id, plan_mode, advisor_ids, '[]'::jsonb, '[]'::jsonb, plan_body, rec.created_at
        );
      END IF;

      UPDATE public.sca_dossiers
      SET fields = cleaned
      WHERE id = rec.id;

      person_name := COALESCE(NULLIF(public.sca_legacy_field(rec.fields, 'full_name'), ''), NULLIF(btrim(rec.display_name), ''), '');
      alias_name := COALESCE(public.sca_legacy_field(rec.fields, 'alias'), '');
      person_phone := COALESCE(public.sca_legacy_field(rec.fields, 'phone'), '');
      person_email := COALESCE(public.sca_legacy_field(rec.fields, 'email'), '');
      person_company := COALESCE(public.sca_legacy_field(rec.fields, 'company'), '');
      person_title := COALESCE(public.sca_legacy_field(rec.fields, 'title'), '');
      has_name := (person_name <> '' OR alias_name <> '');
      has_phone := (person_phone <> '' OR person_email <> '');
      format_ok := (person_phone = '' OR length(regexp_replace(person_phone, '[^0-9]', '', 'g')) BETWEEN 8 AND 15)
        AND (person_email = '' OR (position('@' IN person_email) > 1 AND position('@' IN person_email) < length(person_email) AND position(' ' IN person_email) = 0));
      IF rec.archived_at IS NOT NULL THEN
        data_status := 'discarded';
        profile_status := 'smart_archived';
      ELSIF has_name AND has_phone AND format_ok THEN
        data_status := 'valid';
        profile_status := 'smart_active';
      ELSIF has_name OR has_phone OR person_company <> '' OR person_title <> '' THEN
        data_status := 'needs_data';
        profile_status := 'smart_active';
      ELSE
        data_status := 'unprocessed';
        profile_status := 'smart_active';
      END IF;

      INSERT INTO public.sca_smart_profiles (
        owner_id, source, source_ref, status, data_status, dossier_id, activated_at, archived_at, created_at
      ) VALUES (
        rec.owner_id,
        'external',
        rec.id::text,
        profile_status,
        data_status,
        rec.id,
        rec.created_at,
        rec.archived_at,
        rec.created_at
      );
    ELSE
      IF public.sca_legacy_field(rec.fields, 'counsel_situation') IS NOT NULL
         OR public.sca_legacy_field(rec.fields, 'counsel') IS NOT NULL
         OR public.sca_legacy_field(rec.fields, 'counsel_plans') IS NOT NULL THEN
        PERFORM public.sca_legacy_log(
          'info', 'sca_advisor_plans', NULL, rec.owner_id, rec.id, 'counsel_source_dropped',
          'Hồ sơ Source không giữ bảng quân sư. counsel_* không chuyển cùng contact.'
        );
      END IF;

      person_name := COALESCE(
        NULLIF(public.sca_legacy_field(rec.fields, 'full_name'), ''),
        NULLIF(public.sca_legacy_field(rec.fields, 'alias'), ''),
        NULLIF(btrim(rec.display_name), ''),
        'Không tên'
      );
      IF person_name = 'Không tên' THEN
        PERFORM public.sca_legacy_log(
          'info', 'sca_contacts', NULL, rec.owner_id, rec.id, 'name_missing',
          'Hồ sơ Source không có tên. full_name đặt là Không tên.'
        );
      END IF;
      alias_name := NULLIF(public.sca_legacy_field(rec.fields, 'alias'), '');
      IF alias_name IS NOT NULL AND alias_name = person_name THEN
        alias_name := NULL;
      END IF;
      person_phone := NULLIF(public.sca_legacy_field(rec.fields, 'phone'), '');
      person_email := NULLIF(public.sca_legacy_field(rec.fields, 'email'), '');
      person_company := NULLIF(public.sca_legacy_field(rec.fields, 'company'), '');
      person_title := NULLIF(public.sca_legacy_field(rec.fields, 'title'), '');
      person_sector := NULLIF(public.sca_legacy_field(rec.fields, 'sector'), '');
      person_birthday := NULL;
      IF public.sca_legacy_field(rec.fields, 'birth_date') IS NOT NULL THEN
        person_birthday := public.sca_legacy_vi_date(public.sca_legacy_field(rec.fields, 'birth_date'));
        IF person_birthday IS NULL THEN
          PERFORM public.sca_legacy_log(
            'skip', 'sca_contacts', NULL, rec.owner_id, rec.id, 'birthday_invalid',
            'Ngày sinh không đọc được, bỏ trống: ' || public.sca_legacy_field(rec.fields, 'birth_date')
          );
        END IF;
      END IF;
      IF cardinality(extra_keys) > 0 THEN
        PERFORM public.sca_legacy_log(
          'info', 'sca_contacts', NULL, rec.owner_id, rec.id, 'source_fields_folded',
          'Field không có cột contact, ghi vào notes: ' || array_to_string(extra_keys, ', ')
        );
      END IF;
      note_text := btrim(array_to_string(notes_parts, E'\n'));

      INSERT INTO legacy_source_rows (
        dossier_id, owner_id, full_name, nickname, job_title, company, industry, phone, email,
        birthday, city, notes, is_important, archived_at, created_at, updated_at, sectors
      ) VALUES (
        rec.id, rec.owner_id, person_name, alias_name, person_title, person_company, person_sector, person_phone, person_email,
        person_birthday, NULLIF(public.sca_legacy_field(rec.fields, 'hometown'), ''), note_text, rec.is_favorite,
        rec.archived_at, rec.created_at, rec.updated_at,
        CASE WHEN person_sector IS NULL THEN '{}'::text[] ELSE ARRAY[person_sector] END
      );
      IF cardinality(rels) > 0 THEN
        INSERT INTO legacy_source_bits (dossier_id, owner_id, kind, value)
        SELECT rec.id, rec.owner_id, 'relation', item FROM unnest(rels) AS item;
      END IF;
      IF cardinality(hist) > 0 THEN
        INSERT INTO legacy_source_bits (dossier_id, owner_id, kind, value)
        SELECT rec.id, rec.owner_id, 'history', item FROM unnest(hist) AS item;
      END IF;
      IF cardinality(ups) > 0 THEN
        INSERT INTO legacy_source_bits (dossier_id, owner_id, kind, value)
        SELECT rec.id, rec.owner_id, 'upcoming', item FROM unnest(ups) AS item;
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.sca_contacts (
    id, owner_id, created_by, full_name, nickname, job_title, company, industry,
    phone, email, birthday, city, notes, source_kind, visibility, sectors, is_important,
    archived_at, created_at, updated_at
  )
  SELECT
    src.dossier_id, src.owner_id, src.owner_id, src.full_name, src.nickname, src.job_title, src.company, src.industry,
    src.phone, src.email, src.birthday, src.city, NULLIF(src.notes, ''), 'manual', 'private', src.sectors, src.is_important,
    src.archived_at, src.created_at, src.updated_at
  FROM legacy_source_rows src;

  FOR bit IN
    SELECT dossier_id, owner_id, value FROM legacy_source_bits WHERE kind = 'relation'
  LOOP
    rel_pos := position(' · ' IN bit.value);
    IF rel_pos > 0 THEN
      rel_name := btrim(substr(bit.value, 1, rel_pos - 1));
      rel_role := btrim(substr(bit.value, rel_pos + 3));
    ELSE
      rel_name := btrim(bit.value);
      rel_role := '';
    END IF;
    IF rel_name = '' THEN
      PERFORM public.sca_legacy_log(
        'skip', 'sca_contact_relations', NULL, bit.owner_id, bit.dossier_id, 'relation_empty',
        'source_relation không có tên.'
      );
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.sca_contacts c WHERE c.id = bit.dossier_id AND c.owner_id = bit.owner_id) THEN
      PERFORM public.sca_legacy_log(
        'skip', 'sca_contact_relations', NULL, bit.owner_id, bit.dossier_id, 'relation_unmatched',
        'Không có contact Sources để làm đầu mối: ' || left(bit.value, 300)
      );
      CONTINUE;
    END IF;
    SELECT COALESCE(array_agg(c.id), '{}') INTO match_ids
    FROM public.sca_contacts c
    WHERE c.owner_id = bit.owner_id
      AND c.id <> bit.dossier_id
      AND (
        public.vn_normalize(c.full_name) = public.vn_normalize(rel_name)
        OR (c.nickname IS NOT NULL AND public.vn_normalize(c.nickname) = public.vn_normalize(rel_name))
      );
    SELECT EXISTS (
      SELECT 1 FROM public.sca_contacts c
      WHERE c.id = bit.dossier_id
        AND (
          public.vn_normalize(c.full_name) = public.vn_normalize(rel_name)
          OR (c.nickname IS NOT NULL AND public.vn_normalize(c.nickname) = public.vn_normalize(rel_name))
        )
    ) INTO self_match;
    IF cardinality(match_ids) = 1 THEN
      new_relation := NULL;
      INSERT INTO public.sca_contact_relations (
        owner_id, from_source, from_ref, to_source, to_ref, relation_type, notes
      ) VALUES (
        bit.owner_id, 'external', bit.dossier_id::text, 'external', match_ids[1]::text,
        CASE WHEN rel_role = '' THEN 'knows' ELSE left(rel_role, 80) END,
        bit.value
      )
      ON CONFLICT (owner_id, from_source, from_ref, to_source, to_ref, relation_type) DO NOTHING
      RETURNING id INTO new_relation;
      IF new_relation IS NULL THEN
        PERFORM public.sca_legacy_log(
          'info', 'sca_contact_relations', NULL, bit.owner_id, bit.dossier_id, 'relation_duplicate',
          'Quan hệ đã có: ' || left(bit.value, 300)
        );
      END IF;
    ELSIF cardinality(match_ids) > 1 THEN
      PERFORM public.sca_legacy_log(
        'skip', 'sca_contact_relations', NULL, bit.owner_id, bit.dossier_id, 'relation_ambiguous',
        'Nhiều contact trùng tên, không chọn: ' || left(bit.value, 300)
      );
    ELSIF self_match THEN
      PERFORM public.sca_legacy_log(
        'skip', 'sca_contact_relations', NULL, bit.owner_id, bit.dossier_id, 'relation_self',
        'source_relation trỏ vào chính contact: ' || left(bit.value, 300)
      );
    ELSE
      PERFORM public.sca_legacy_log(
        'skip', 'sca_contact_relations', NULL, bit.owner_id, bit.dossier_id, 'relation_unmatched',
        'Không khớp đúng một contact Source: ' || left(bit.value, 300)
      );
    END IF;
  END LOOP;

  FOR bit IN
    SELECT b.dossier_id, b.owner_id, b.value, s.created_at
    FROM legacy_source_bits b
    JOIN legacy_source_rows s ON s.dossier_id = b.dossier_id
    WHERE b.kind = 'history'
  LOOP
    history_kind := public.sca_legacy_infer_kind(bit.value);
    interaction_kind := CASE history_kind WHEN 'other' THEN 'note' ELSE history_kind END;
    when_text := '';
    IF left(bit.value, 6) = 'Ngày: ' THEN
      IF position(E'\n' IN bit.value) = 0 THEN
        when_text := btrim(substr(bit.value, 7));
      ELSE
        when_text := btrim(substr(bit.value, 7, position(E'\n' IN bit.value) - 7));
      END IF;
    END IF;
    parsed_date := public.sca_legacy_vi_date(when_text);
    occurred := COALESCE(parsed_date::timestamp AT TIME ZONE 'UTC', bit.created_at);
    INSERT INTO public.sca_interactions (owner_id, source, source_ref, kind, content, occurred_at)
    VALUES (bit.owner_id, 'external', bit.dossier_id::text, interaction_kind, bit.value, occurred);
  END LOOP;

  FOR bit IN
    SELECT b.dossier_id, b.owner_id, b.value
    FROM legacy_source_bits b
    WHERE b.kind = 'upcoming'
  LOOP
    when_text := '';
    IF left(bit.value, 6) = 'Ngày: ' THEN
      IF position(E'\n' IN bit.value) = 0 THEN
        when_text := btrim(substr(bit.value, 7));
      ELSE
        when_text := btrim(substr(bit.value, 7, position(E'\n' IN bit.value) - 7));
      END IF;
    END IF;
    parsed_date := public.sca_legacy_vi_date(when_text);
    IF parsed_date IS NULL THEN
      PERFORM public.sca_legacy_log(
        'skip', 'sca_follow_ups', NULL, bit.owner_id, bit.dossier_id, 'upcoming_no_date',
        'Việc sắp tới của Source không có ngày dd/mm/yyyy, không tạo follow-up: ' || left(bit.value, 300)
      );
    ELSE
      INSERT INTO public.sca_follow_ups (owner_id, source, source_ref, due_at, note, status)
      VALUES (bit.owner_id, 'external', bit.dossier_id::text, parsed_date, bit.value, 'pending');
    END IF;
  END LOOP;

  FOR meeting IN
    SELECT m.id, m.owner_id, m.dossier_id, m.title
    FROM public.sca_meetings m
    JOIN legacy_source_rows s ON s.dossier_id = m.dossier_id
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.sca_contacts c
      WHERE c.id = meeting.dossier_id AND c.owner_id = meeting.owner_id
    ) THEN
      PERFORM public.sca_legacy_log(
        'info', 'sca_meetings', NULL, meeting.owner_id, meeting.id, 'meeting_source_ref',
        'Cuộc hẹn trỏ hồ sơ Source đã khớp contact. dossier_id sẽ trống sau khi hồ sơ chuyển: ' || COALESCE(meeting.title, ''),
        meeting.dossier_id::text
      );
    ELSE
      PERFORM public.sca_legacy_log(
        'info', 'sca_meetings', NULL, meeting.owner_id, meeting.id, 'meeting_source_detached',
        'Cuộc hẹn trỏ hồ sơ Source nhưng không khớp contact Source. dossier_id sẽ trống: ' || COALESCE(meeting.title, '')
      );
    END IF;
  END LOOP;

  DELETE FROM public.sca_dossiers d
  USING legacy_source_rows s
  WHERE d.id = s.dossier_id;

  FOR thread IN
    SELECT t.id, t.owner_id, t.dossier_id, t.title,
      (SELECT count(*)::integer FROM public.sca_messages m WHERE m.thread_id = t.id) AS message_count
    FROM public.sca_threads t
  LOOP
    PERFORM public.sca_legacy_log(
      'skip', 'rooms', NULL, thread.owner_id, thread.id, 'thread_not_dm',
      'Hội thoại sca_threads là DM giả theo dossier, không có user đối ứng, không chuyển sang rooms. title='
        || COALESCE(thread.title, '') || ' messages=' || thread.message_count
    );
  END LOOP;

  PERFORM public.sca_legacy_keep_chat();

  DROP INDEX IF EXISTS public.sca_dossiers_owner_stage_idx;
  ALTER TABLE public.sca_dossiers DROP CONSTRAINT IF EXISTS sca_dossiers_stage_check;
  ALTER TABLE public.sca_dossiers DROP COLUMN stage;

  IF (SELECT count(*)::integer FROM public.sca_dossiers) <> smart_before THEN
    RAISE EXCEPTION 'T2.3 dossier count mismatch: after %, smart before %',
      (SELECT count(*) FROM public.sca_dossiers), smart_before;
  END IF;
  IF (SELECT count(*)::integer FROM public.sca_contacts) <> contacts_before + source_before THEN
    RAISE EXCEPTION 'T2.3 contact count mismatch: after %, before % + source %',
      (SELECT count(*) FROM public.sca_contacts), contacts_before, source_before;
  END IF;
  IF (SELECT count(*)::integer FROM public.sca_smart_profiles) <> profiles_before + smart_before THEN
    RAISE EXCEPTION 'T2.3 profile count mismatch: after %, before % + smart %',
      (SELECT count(*) FROM public.sca_smart_profiles), profiles_before, smart_before;
  END IF;

  SELECT count(*)::integer INTO smart_interaction_after
  FROM public.sca_dossiers d
  CROSS JOIN jsonb_array_elements(d.fields) field_row
  WHERE field_row->>'key' = 'interaction';
  SELECT count(*)::integer INTO smart_upcoming_after
  FROM public.sca_dossiers d
  CROSS JOIN jsonb_array_elements(d.fields) field_row
  WHERE field_row->>'key' = 'upcoming';
  IF smart_interaction_after <> smart_interaction_before OR smart_upcoming_after <> smart_upcoming_before THEN
    RAISE EXCEPTION 'T2.3 history field mismatch: interaction %→%, upcoming %→%',
      smart_interaction_before, smart_interaction_after, smart_upcoming_before, smart_upcoming_after;
  END IF;

  PERFORM public.sca_legacy_log('after', 'sca_dossiers', (SELECT count(*)::integer FROM public.sca_dossiers), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_contacts', (SELECT count(*)::integer FROM public.sca_contacts), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_smart_profiles', (SELECT count(*)::integer FROM public.sca_smart_profiles), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_advisor_plans', (SELECT count(*)::integer FROM public.sca_advisor_plans), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_library_items', (SELECT count(*)::integer FROM public.sca_library_items), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_contact_relations', (SELECT count(*)::integer FROM public.sca_contact_relations), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_interactions', (SELECT count(*)::integer FROM public.sca_interactions), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'sca_follow_ups', (SELECT count(*)::integer FROM public.sca_follow_ups), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log(
    'after', 'sca_legacy_threads',
    (SELECT count(*)::integer FROM public.sca_legacy_threads),
    NULL, NULL, 'count', 'renamed from sca_threads'
  );
  PERFORM public.sca_legacy_log(
    'after', 'sca_legacy_messages',
    (SELECT count(*)::integer FROM public.sca_legacy_messages),
    NULL, NULL, 'count', 'renamed from sca_messages'
  );
  PERFORM public.sca_legacy_log('after', 'sca_meetings', (SELECT count(*)::integer FROM public.sca_meetings), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'rooms', (SELECT count(*)::integer FROM public.rooms), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'room_messages', (SELECT count(*)::integer FROM public.room_messages), NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'interaction_fields', smart_interaction_after, NULL, NULL, 'count', '');
  PERFORM public.sca_legacy_log('after', 'upcoming_fields', smart_upcoming_after, NULL, NULL, 'count', '');

  SELECT count(*)::integer INTO skip_count FROM public.sca_legacy_migration_log WHERE phase = 'skip';
  RAISE NOTICE 'T2.3 before dossiers=% source=% smart=% contacts=% profiles=% plans=% library=% relations=% interactions=% follow_ups=% threads=% messages=% meetings=% rooms=%',
    dossiers_before, source_before, smart_before, contacts_before, profiles_before, plans_before, library_before,
    relations_before, interactions_before, follow_ups_before, threads_before, messages_before, meetings_before, rooms_before;
  RAISE NOTICE 'T2.3 after dossiers=% contacts=% profiles=% plans=% library=% relations=% interactions=% follow_ups=% legacy_threads=% legacy_messages=% meetings=% rooms=% interaction_fields=% upcoming_fields=% skips=%',
    (SELECT count(*) FROM public.sca_dossiers),
    (SELECT count(*) FROM public.sca_contacts),
    (SELECT count(*) FROM public.sca_smart_profiles),
    (SELECT count(*) FROM public.sca_advisor_plans),
    (SELECT count(*) FROM public.sca_library_items),
    (SELECT count(*) FROM public.sca_contact_relations),
    (SELECT count(*) FROM public.sca_interactions),
    (SELECT count(*) FROM public.sca_follow_ups),
    (SELECT count(*) FROM public.sca_legacy_threads),
    (SELECT count(*) FROM public.sca_legacy_messages),
    (SELECT count(*) FROM public.sca_meetings),
    (SELECT count(*) FROM public.rooms),
    smart_interaction_after, smart_upcoming_after, skip_count;
END;
$migrate$;

DROP FUNCTION IF EXISTS public.sca_legacy_log(text, text, integer, uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.sca_legacy_log(text, text, integer, uuid, uuid, text, text, text);
DROP FUNCTION IF EXISTS public.sca_legacy_field(jsonb, text);
DROP FUNCTION IF EXISTS public.sca_legacy_is_local_file(text);
DROP FUNCTION IF EXISTS public.sca_legacy_http_url(text);
DROP FUNCTION IF EXISTS public.sca_legacy_infer_kind(text);
DROP FUNCTION IF EXISTS public.sca_legacy_history_value(text);
DROP FUNCTION IF EXISTS public.sca_legacy_vi_date(text);
DROP FUNCTION IF EXISTS public.sca_legacy_lines(text);
DROP FUNCTION IF EXISTS public.sca_legacy_advisor_ids(text);
DROP FUNCTION IF EXISTS public.sca_legacy_keep_chat();
