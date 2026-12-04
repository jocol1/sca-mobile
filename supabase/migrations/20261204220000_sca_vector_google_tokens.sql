-- T3.3: pgvector search for personal contacts, and Google tokens only as ciphertext.
-- No sca_ai_models (the app stores the model name on the row). No HR profiles or pending staff,
-- so the index trigger watches sca_contacts only.

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.sca_embeddings (
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  embedding extensions.vector(1536) NOT NULL,
  content_hash text NOT NULL,
  model_key text,
  indexed_at timestamptz NOT NULL DEFAULT now(),
  stale boolean NOT NULL DEFAULT false,
  PRIMARY KEY (source, source_ref)
);

CREATE INDEX sca_embeddings_hnsw
  ON public.sca_embeddings
  USING hnsw (embedding extensions.vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE TABLE public.sca_index_queue (
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  reason text NOT NULL DEFAULT 'update',
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, source_ref)
);

CREATE INDEX sca_index_queue_enqueued_idx ON public.sca_index_queue (enqueued_at);

CREATE TABLE public.sca_index_state (
  id text PRIMARY KEY DEFAULT 'default',
  embedding_model_key text,
  last_synced_at timestamptz,
  last_error text,
  module_enabled boolean NOT NULL DEFAULT true
);

INSERT INTO public.sca_index_state (id) VALUES ('default');

CREATE OR REPLACE FUNCTION public.sca_enqueue_index()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref text;
BEGIN
  IF TG_TABLE_NAME <> 'sca_contacts' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_ref := COALESCE(NEW.id, OLD.id)::text;
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.sca_embeddings WHERE source = 'external' AND source_ref = v_ref;
    DELETE FROM public.sca_index_queue WHERE source = 'external' AND source_ref = v_ref;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.full_name IS NOT DISTINCT FROM OLD.full_name
     AND NEW.phone IS NOT DISTINCT FROM OLD.phone
     AND NEW.email IS NOT DISTINCT FROM OLD.email
     AND NEW.job_title IS NOT DISTINCT FROM OLD.job_title
     AND NEW.company IS NOT DISTINCT FROM OLD.company
     AND NEW.notes IS NOT DISTINCT FROM OLD.notes
     AND NEW.city IS NOT DISTINCT FROM OLD.city
  THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.sca_index_queue (source, source_ref, reason)
  VALUES ('external', v_ref, lower(TG_OP))
  ON CONFLICT (source, source_ref) DO UPDATE
    SET reason = EXCLUDED.reason, enqueued_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sca_contacts_index_enqueue ON public.sca_contacts;
CREATE TRIGGER sca_contacts_index_enqueue
  AFTER INSERT OR UPDATE OR DELETE ON public.sca_contacts
  FOR EACH ROW EXECUTE FUNCTION public.sca_enqueue_index();

CREATE OR REPLACE FUNCTION public.sca_match_contacts(
  query_embedding extensions.vector(1536),
  match_count integer DEFAULT 10,
  match_threshold double precision DEFAULT 0.4,
  p_viewer_id uuid DEFAULT NULL
)
RETURNS TABLE (
  source text,
  source_ref text,
  full_name text,
  job_title text,
  company text,
  department text,
  email text,
  phone text,
  ai_summary text,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    d.source,
    d.source_ref,
    d.full_name,
    d.job_title,
    d.company,
    d.department,
    d.email,
    d.phone,
    d.ai_summary,
    (1 - (e.embedding <=> query_embedding))::double precision AS similarity
  FROM public.sca_embeddings e
  JOIN public.sca_directory d
    ON d.source = e.source AND d.source_ref = e.source_ref
  WHERE e.stale = false
    AND 1 - (e.embedding <=> query_embedding) > match_threshold
    AND (
      e.source IN ('internal', 'pending')
      OR (
        e.source = 'external'
        AND COALESCE(p_viewer_id, auth.uid()) IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.sca_contacts c
          WHERE c.id::text = e.source_ref
            AND (
              c.owner_id = COALESCE(p_viewer_id, auth.uid())
              OR c.visibility = 'company'
            )
        )
      )
    )
  ORDER BY e.embedding <=> query_embedding
  LIMIT LEAST(GREATEST(match_count, 1), 200);
$$;

COMMENT ON FUNCTION public.sca_match_contacts(extensions.vector, integer, double precision, uuid) IS
  'Semantic search over sca_embeddings joined to sca_directory. Personal rows are the owner''s; this database has no HR directory.';

ALTER TABLE public.sca_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_index_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_index_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_embeddings_select ON public.sca_embeddings
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sca_contacts c
      WHERE c.id::text = sca_embeddings.source_ref
        AND sca_embeddings.source = 'external'
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY sca_index_state_select ON public.sca_index_state
  FOR SELECT TO authenticated
  USING (true);

REVOKE ALL ON public.sca_index_queue FROM PUBLIC;
REVOKE ALL ON public.sca_index_queue FROM anon;
REVOKE ALL ON public.sca_index_queue FROM authenticated;
GRANT ALL ON public.sca_index_queue TO service_role;

GRANT SELECT ON public.sca_embeddings TO authenticated;
GRANT SELECT ON public.sca_index_state TO authenticated;
GRANT ALL ON public.sca_embeddings TO service_role;
GRANT ALL ON public.sca_index_state TO service_role;

REVOKE ALL ON FUNCTION public.sca_match_contacts(extensions.vector, integer, double precision, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sca_match_contacts(extensions.vector, integer, double precision, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sca_match_contacts(extensions.vector, integer, double precision, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.sca_enqueue_index() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sca_enqueue_index() TO authenticated, service_role;

-- Google tokens stay on the server. Plaintext columns are removed.
ALTER TABLE public.sca_google_accounts
  DROP COLUMN access_token,
  DROP COLUMN refresh_token;

COMMENT ON COLUMN public.sca_google_accounts.access_token_ciphertext IS
  'AES-GCM payload from encryptSecret. The app never reads or writes a plaintext Google token.';
COMMENT ON COLUMN public.sca_google_accounts.refresh_token_ciphertext IS
  'AES-GCM payload from encryptSecret. The app never reads or writes a plaintext Google token.';

ALTER TABLE public.sca_integrations
  DROP COLUMN access_token,
  DROP COLUMN refresh_token,
  ADD COLUMN access_token_ciphertext text,
  ADD COLUMN refresh_token_ciphertext text;

COMMENT ON COLUMN public.sca_integrations.access_token_ciphertext IS
  'AES-GCM payload from encryptSecret. Sync runs in the sca-api edge function.';
COMMENT ON COLUMN public.sca_integrations.refresh_token_ciphertext IS
  'AES-GCM payload from encryptSecret. Sync runs in the sca-api edge function.';

ALTER TABLE public.sca_user_settings
  ADD COLUMN birthday_reminders boolean NOT NULL DEFAULT true,
  ADD COLUMN default_view text NOT NULL DEFAULT 'list' CHECK (default_view IN ('list', 'grid'));
