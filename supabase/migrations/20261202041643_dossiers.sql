-- Smart Contact app — one dossier per person. Independent of the CRM database.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.sca_dossiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  source_text text NOT NULL,
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_favorite boolean NOT NULL DEFAULT false,
  pinned_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_dossiers_source_len CHECK (char_length(source_text) BETWEEN 1 AND 8000),
  CONSTRAINT sca_dossiers_fields_array CHECK (jsonb_typeof(fields) = 'array')
);

CREATE INDEX sca_dossiers_owner_created_idx
  ON public.sca_dossiers (owner_id, created_at DESC);

CREATE INDEX sca_dossiers_owner_favorite_idx
  ON public.sca_dossiers (owner_id)
  WHERE is_favorite;

CREATE INDEX sca_dossiers_owner_pinned_idx
  ON public.sca_dossiers (owner_id, pinned_at DESC)
  WHERE pinned_at IS NOT NULL;

CREATE TRIGGER sca_dossiers_updated_at
  BEFORE UPDATE ON public.sca_dossiers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_dossiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_dossiers_select ON public.sca_dossiers
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_dossiers_insert ON public.sca_dossiers
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_dossiers_update ON public.sca_dossiers
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_dossiers_delete ON public.sca_dossiers
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_dossiers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_dossiers TO service_role;
