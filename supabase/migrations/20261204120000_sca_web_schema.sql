-- T2.1: SCA tables, RPCs and sca-files bucket from the web CRM.
-- Omitted on purpose: sca_owner_copies, sca_sync_peers, superadmin_copy_sca_owner, check_profile_access.
-- `sca_dossiers.stage` stays until T2.3. `sca_directory` here only feeds sca_directory_quick_search;
-- T2.2 replaces that view with the Sources directory.

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.vn_normalize(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT lower(extensions.unaccent(COALESCE(input, '')));
$$;

CREATE OR REPLACE FUNCTION public.sca_norm_phone(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN raw IS NULL OR btrim(raw) = '' THEN NULL
    WHEN digits LIKE '84%' AND length(digits) >= 10 THEN '0' || substr(digits, 3)
    WHEN digits <> '' THEN digits
    ELSE NULL
  END
  FROM (
    SELECT regexp_replace(raw, '[^0-9]', '', 'g') AS digits
  ) s;
$$;

-- Dossier columns the app did not have yet. Favorite, pin and archived_at already exist.
ALTER TABLE public.sca_dossiers
  ADD COLUMN IF NOT EXISTS source_key text,
  ADD COLUMN IF NOT EXISTS ai_analysis jsonb;

ALTER TABLE public.sca_dossiers
  DROP CONSTRAINT IF EXISTS sca_dossiers_ai_analysis_object;
ALTER TABLE public.sca_dossiers
  ADD CONSTRAINT sca_dossiers_ai_analysis_object
  CHECK (ai_analysis IS NULL OR jsonb_typeof(ai_analysis) = 'object');

CREATE UNIQUE INDEX IF NOT EXISTS sca_dossiers_owner_source_key_ux
  ON public.sca_dossiers (owner_id, source_key)
  WHERE source_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS sca_dossiers_owner_active_idx
  ON public.sca_dossiers (owner_id, created_at DESC)
  WHERE archived_at IS NULL;

COMMENT ON COLUMN public.sca_dossiers.source_key IS
  'Stable key of the Source row this dossier was promoted from. Unique per owner when set.';
COMMENT ON COLUMN public.sca_dossiers.ai_analysis IS
  'AI analysis object. Null until analyzed. Not overwritten by a field save.';

-- status includes smart_archived, matching the web check (source | smart_active | smart_archived).
CREATE TABLE IF NOT EXISTS public.sca_smart_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  status text NOT NULL DEFAULT 'source'
    CHECK (status IN ('source', 'smart_active', 'smart_archived')),
  data_status text NOT NULL DEFAULT 'unprocessed'
    CHECK (data_status IN ('unprocessed', 'valid', 'needs_data', 'suspected_dup', 'merged', 'discarded')),
  dossier_id uuid REFERENCES public.sca_dossiers(id) ON DELETE SET NULL,
  activated_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_smart_profiles_source_ref_len CHECK (char_length(source_ref) BETWEEN 1 AND 320),
  CONSTRAINT sca_smart_profiles_owner_key UNIQUE (owner_id, source, source_ref)
);

CREATE INDEX IF NOT EXISTS sca_smart_profiles_owner_status_idx
  ON public.sca_smart_profiles (owner_id, status);
CREATE INDEX IF NOT EXISTS sca_smart_profiles_dossier_idx
  ON public.sca_smart_profiles (dossier_id)
  WHERE dossier_id IS NOT NULL;

DROP TRIGGER IF EXISTS sca_smart_profiles_updated_at ON public.sca_smart_profiles;
CREATE TRIGGER sca_smart_profiles_updated_at
  BEFORE UPDATE ON public.sca_smart_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_smart_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_smart_profiles_select ON public.sca_smart_profiles
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_smart_profiles_insert ON public.sca_smart_profiles
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_smart_profiles_update ON public.sca_smart_profiles
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_smart_profiles_delete ON public.sca_smart_profiles
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_smart_profiles TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.sca_contact_quality_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  has_name boolean NOT NULL DEFAULT false,
  has_phone_or_email boolean NOT NULL DEFAULT false,
  has_company_or_title boolean NOT NULL DEFAULT false,
  format_ok boolean NOT NULL DEFAULT true,
  has_source_and_date boolean NOT NULL DEFAULT false,
  suggested boolean NOT NULL DEFAULT false,
  computed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_quality_source_ref_len CHECK (char_length(source_ref) BETWEEN 1 AND 320),
  CONSTRAINT sca_quality_owner_key UNIQUE (owner_id, source, source_ref)
);

ALTER TABLE public.sca_contact_quality_checks ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_quality_select ON public.sca_contact_quality_checks
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_quality_write ON public.sca_contact_quality_checks
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_quality_checks TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.sca_contact_merge_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kept_source text NOT NULL CHECK (kept_source IN ('internal', 'pending', 'external')),
  kept_ref text NOT NULL,
  dropped_source text NOT NULL CHECK (dropped_source IN ('internal', 'pending', 'external')),
  dropped_ref text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_merge_kept_ref_len CHECK (char_length(kept_ref) BETWEEN 1 AND 320),
  CONSTRAINT sca_merge_dropped_ref_len CHECK (char_length(dropped_ref) BETWEEN 1 AND 320)
);

CREATE INDEX IF NOT EXISTS sca_merge_owner_created_idx
  ON public.sca_contact_merge_history (owner_id, created_at DESC);

ALTER TABLE public.sca_contact_merge_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_merge_select ON public.sca_contact_merge_history
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_merge_write ON public.sca_contact_merge_history
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_merge_history TO authenticated, service_role;

-- Authenticated may select, insert and delete. No UPDATE policy and no UPDATE grant.
CREATE TABLE IF NOT EXISTS public.sca_advisor_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dossier_id uuid NOT NULL REFERENCES public.sca_dossiers(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'single',
  advisor_ids text[] NOT NULL DEFAULT '{}',
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  plan jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_advisor_plans_mode CHECK (mode IN ('single', 'council')),
  CONSTRAINT sca_advisor_plans_advisors CHECK (cardinality(advisor_ids) BETWEEN 1 AND 3),
  CONSTRAINT sca_advisor_plans_steps_array CHECK (jsonb_typeof(steps) = 'array'),
  CONSTRAINT sca_advisor_plans_notes_array CHECK (jsonb_typeof(notes) = 'array'),
  CONSTRAINT sca_advisor_plans_plan_object CHECK (jsonb_typeof(plan) = 'object')
);

CREATE INDEX IF NOT EXISTS sca_advisor_plans_owner_dossier_created_idx
  ON public.sca_advisor_plans (owner_id, dossier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sca_advisor_plans_dossier_idx
  ON public.sca_advisor_plans (dossier_id);

ALTER TABLE public.sca_advisor_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_advisor_plans_select ON public.sca_advisor_plans
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_advisor_plans_insert ON public.sca_advisor_plans
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sca_dossiers d
      WHERE d.id = dossier_id AND d.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY sca_advisor_plans_delete ON public.sca_advisor_plans
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

REVOKE ALL ON public.sca_advisor_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.sca_advisor_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_advisor_plans TO service_role;

CREATE TABLE IF NOT EXISTS public.sca_network_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dossier_id uuid NOT NULL REFERENCES public.sca_dossiers(id) ON DELETE CASCADE,
  person_key text NOT NULL,
  person_name text NOT NULL,
  highlight text NOT NULL DEFAULT '',
  resources text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  company text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  sector text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_network_notes_key_len CHECK (char_length(person_key) BETWEEN 1 AND 200),
  CONSTRAINT sca_network_notes_text_len CHECK (
    char_length(highlight) <= 1000 AND char_length(resources) <= 1000 AND char_length(note) <= 1000
    AND char_length(company) <= 200 AND char_length(title) <= 200
    AND char_length(sector) <= 200 AND char_length(phone) <= 40
  ),
  CONSTRAINT sca_network_notes_unique_person UNIQUE (dossier_id, person_key)
);

CREATE INDEX IF NOT EXISTS sca_network_notes_owner_dossier_idx
  ON public.sca_network_notes (owner_id, dossier_id);

DROP TRIGGER IF EXISTS sca_network_notes_updated_at ON public.sca_network_notes;
CREATE TRIGGER sca_network_notes_updated_at
  BEFORE UPDATE ON public.sca_network_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_network_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_network_notes_select ON public.sca_network_notes
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_network_notes_insert ON public.sca_network_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sca_dossiers d
      WHERE d.id = dossier_id AND d.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY sca_network_notes_update ON public.sca_network_notes
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_network_notes_delete ON public.sca_network_notes
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_network_notes TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.sca_library_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dossier_id uuid NOT NULL REFERENCES public.sca_dossiers(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  url text NOT NULL DEFAULT '',
  source_name text NOT NULL DEFAULT '',
  storage_path text,
  file_name text NOT NULL DEFAULT '',
  mime text NOT NULL DEFAULT '',
  size_bytes integer NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  captured_at date NOT NULL DEFAULT (timezone('utc', now()))::date,
  pinned boolean NOT NULL DEFAULT false,
  use_in_ai boolean NOT NULL DEFAULT false,
  ai_summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_library_kind CHECK (kind IN ('file', 'image', 'link', 'article', 'note')),
  CONSTRAINT sca_library_title_len CHECK (char_length(title) BETWEEN 1 AND 200),
  CONSTRAINT sca_library_url_len CHECK (char_length(url) <= 2000),
  CONSTRAINT sca_library_source_len CHECK (char_length(source_name) <= 120),
  CONSTRAINT sca_library_file_len CHECK (char_length(file_name) <= 240 AND char_length(mime) <= 120),
  CONSTRAINT sca_library_note_len CHECK (char_length(note) <= 2000),
  CONSTRAINT sca_library_summary_len CHECK (char_length(ai_summary) <= 1200),
  CONSTRAINT sca_library_size CHECK (size_bytes >= 0 AND size_bytes <= 52428800),
  CONSTRAINT sca_library_tags CHECK (
    tags <@ ARRAY['work', 'personal', 'press', 'photo', 'legal', 'other']::text[]
  )
);

CREATE INDEX IF NOT EXISTS sca_library_owner_dossier_idx
  ON public.sca_library_items (owner_id, dossier_id, pinned DESC, captured_at DESC);

DROP TRIGGER IF EXISTS sca_library_items_updated_at ON public.sca_library_items;
CREATE TRIGGER sca_library_items_updated_at
  BEFORE UPDATE ON public.sca_library_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_library_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_library_select ON public.sca_library_items
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_library_insert ON public.sca_library_items
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sca_dossiers d
      WHERE d.id = dossier_id AND d.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY sca_library_update ON public.sca_library_items
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_library_delete ON public.sca_library_items
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_library_items TO authenticated, service_role;

-- Shared UI strings. Any signed-in user can read. Only service_role can write.
CREATE TABLE IF NOT EXISTS public.sca_ui_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lang text NOT NULL,
  msg_id text NOT NULL,
  source_hash text NOT NULL,
  text text NOT NULL,
  status text NOT NULL DEFAULT 'ai_draft',
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_ui_translations_lang CHECK (lang IN ('zh', 'ja', 'ko', 'th', 'fr')),
  CONSTRAINT sca_ui_translations_status CHECK (status IN ('ai_draft', 'reviewed', 'approved')),
  CONSTRAINT sca_ui_translations_len CHECK (char_length(msg_id) BETWEEN 1 AND 200 AND char_length(text) BETWEEN 1 AND 2000),
  CONSTRAINT sca_ui_translations_unique UNIQUE (lang, msg_id)
);

ALTER TABLE public.sca_ui_translations ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_ui_translations_select ON public.sca_ui_translations
  FOR SELECT TO authenticated
  USING (true);

REVOKE ALL ON public.sca_ui_translations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.sca_ui_translations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_ui_translations TO service_role;

ALTER TABLE public.sca_user_settings
  DROP CONSTRAINT IF EXISTS sca_user_settings_language_check;
ALTER TABLE public.sca_user_settings
  ADD CONSTRAINT sca_user_settings_language_check
  CHECK (language IN ('vi', 'en', 'zh', 'ja', 'ko', 'th', 'fr'));

-- Phone on the app profile. CRM status/blocked is disabled_at here.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text;

CREATE INDEX IF NOT EXISTS profiles_sca_norm_phone_idx
  ON public.profiles (public.sca_norm_phone(phone))
  WHERE phone IS NOT NULL;

-- Own-row RLS would hide other accounts. DEFINER returns only an id, and only for a signed-in caller.
CREATE OR REPLACE FUNCTION public.sca_user_id_by_phone(raw text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id
  FROM public.profiles p
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND public.sca_norm_phone(p.phone) = public.sca_norm_phone(raw)
    AND p.disabled_at IS NULL
    AND p.id IS DISTINCT FROM (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sca_user_ids_by_phones(raws text[])
RETURNS TABLE(norm_phone text, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (public.sca_norm_phone(p.phone))
    public.sca_norm_phone(p.phone) AS norm_phone,
    p.id AS user_id
  FROM public.profiles p
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND public.sca_norm_phone(p.phone) = ANY (
      SELECT public.sca_norm_phone(x) FROM unnest(COALESCE(raws, ARRAY[]::text[])) AS x
    )
    AND p.disabled_at IS NULL
    AND p.id IS DISTINCT FROM (SELECT auth.uid())
  ORDER BY public.sca_norm_phone(p.phone), p.id;
$$;

REVOKE ALL ON FUNCTION public.sca_user_id_by_phone(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sca_user_ids_by_phones(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sca_user_id_by_phone(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_user_ids_by_phones(text[]) TO authenticated, service_role;

CREATE OR REPLACE VIEW public.sca_directory
WITH (security_invoker = true) AS
SELECT
  'external'::text AS source,
  d.id::text AS source_ref,
  d.owner_id,
  d.display_name AS full_name,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'alias' LIMIT 1) AS nickname,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'title' LIMIT 1) AS job_title,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'company' LIMIT 1) AS company,
  NULL::text AS department,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'sector' LIMIT 1) AS industry,
  NULL::text AS expertise,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'hometown' LIMIT 1) AS city,
  NULL::text AS region,
  NULL::text AS country,
  NULL::text AS address,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'email' LIMIT 1) AS email,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'phone' LIMIT 1) AS phone,
  (SELECT f.value FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'personal_note' LIMIT 1) AS notes,
  ARRAY[]::text[] AS tags,
  COALESCE(
    (SELECT ARRAY[f.value] FROM jsonb_to_recordset(d.fields) AS f(key text, value text) WHERE f.key = 'sector' AND btrim(f.value) <> '' LIMIT 1),
    ARRAY[]::text[]
  ) AS sectors,
  d.archived_at
FROM public.sca_dossiers d;

GRANT SELECT ON public.sca_directory TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sca_directory_quick_search(p_terms text[], p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH terms AS (
    SELECT DISTINCT
      lower(btrim(t)) AS term,
      regexp_replace(lower(btrim(t)), '([.^$*+?()\[\]{}|\\-])', '\\\1', 'g') AS term_re
    FROM unnest(COALESCE(p_terms, '{}'::text[])) AS t
    WHERE btrim(t) <> ''
    LIMIT 6
  ),
  scored AS (
    SELECT
      d.source,
      d.source_ref,
      d.full_name,
      d.nickname,
      d.job_title,
      d.company,
      d.city,
      (
        SELECT count(*)
        FROM terms tm
        CROSS JOIN LATERAL (
          SELECT CASE WHEN public.vn_normalize(tm.term) = tm.term THEN h.folded ELSE h.plain END AS hay
        ) x
        WHERE CASE
          WHEN char_length(tm.term) <= 3 THEN x.hay ~ ('(^|[^[:alnum:]])' || tm.term_re || '([^[:alnum:]]|$)')
          ELSE x.hay LIKE '%' || tm.term || '%'
        END
      )::integer AS hits
    FROM public.sca_directory d
    CROSS JOIN LATERAL (
      SELECT lower(concat_ws(' ',
        d.full_name, d.nickname, d.job_title, d.company, d.department, d.industry, d.expertise,
        d.city, d.region, d.country, d.address, d.email, d.phone, d.notes,
        array_to_string(d.tags, ' '), array_to_string(d.sectors, ' ')
      )) AS plain
    ) p
    CROSS JOIN LATERAL (SELECT p.plain, public.vn_normalize(p.plain) AS folded) h
    WHERE d.archived_at IS NULL
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.hits DESC, s.full_name), '[]'::jsonb)
  FROM (
    SELECT *
    FROM scored
    WHERE hits > 0
    ORDER BY hits DESC, full_name
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50)
  ) s;
$$;

GRANT EXECUTE ON FUNCTION public.sca_directory_quick_search(text[], integer) TO authenticated, service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'sca-files',
  'sca-files',
  false,
  52428800,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/bmp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Object name: {owner}/library/{dossier}/{uuid}.{ext}
DROP POLICY IF EXISTS sca_files_auth_select ON storage.objects;
CREATE POLICY sca_files_auth_select
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (storage.foldername(name))[2] = 'library'
  AND (storage.foldername(name))[3] IN (
    SELECT d.id::text FROM public.sca_dossiers d WHERE d.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS sca_files_auth_insert ON storage.objects;
CREATE POLICY sca_files_auth_insert
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (storage.foldername(name))[2] = 'library'
  AND (storage.foldername(name))[3] IN (
    SELECT d.id::text FROM public.sca_dossiers d WHERE d.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS sca_files_auth_update ON storage.objects;
CREATE POLICY sca_files_auth_update
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (storage.foldername(name))[2] = 'library'
)
WITH CHECK (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (storage.foldername(name))[2] = 'library'
  AND (storage.foldername(name))[3] IN (
    SELECT d.id::text FROM public.sca_dossiers d WHERE d.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS sca_files_auth_delete ON storage.objects;
CREATE POLICY sca_files_auth_delete
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (storage.foldername(name))[2] = 'library'
);
