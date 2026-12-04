-- T3.3: vector search exists, Google tokens are ciphertext only, reset leaves no rows.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    RAISE EXCEPTION 'pgvector is not installed';
  END IF;
  IF to_regclass('public.sca_embeddings') IS NULL THEN
    RAISE EXCEPTION 'sca_embeddings missing';
  END IF;
  IF to_regclass('public.sca_index_queue') IS NULL THEN
    RAISE EXCEPTION 'sca_index_queue missing';
  END IF;
  IF to_regprocedure('public.sca_match_contacts(extensions.vector,integer,double precision,uuid)') IS NULL
     AND to_regprocedure('public.sca_match_contacts(vector,integer,double precision,uuid)') IS NULL THEN
    RAISE EXCEPTION 'sca_match_contacts missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_google_accounts' AND column_name IN ('access_token', 'refresh_token')
  ) THEN
    RAISE EXCEPTION 'sca_google_accounts still has plaintext token columns';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_integrations' AND column_name IN ('access_token', 'refresh_token')
  ) THEN
    RAISE EXCEPTION 'sca_integrations still has plaintext token columns';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_google_accounts' AND column_name = 'access_token_ciphertext'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_integrations' AND column_name = 'refresh_token_ciphertext'
  ) THEN
    RAISE EXCEPTION 'ciphertext token columns missing';
  END IF;
  IF (SELECT count(*) FROM public.sca_embeddings) <> 0
     OR (SELECT count(*) FROM public.sca_index_queue) <> 0
     OR (SELECT count(*) FROM public.sca_contacts) <> 0 THEN
    RAISE EXCEPTION 'reset is not empty';
  END IF;
END $$;
