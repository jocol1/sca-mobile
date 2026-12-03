-- Contact Source hub: notes + Google account sync (standalone SCA DB).

CREATE TABLE IF NOT EXISTS public.sca_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sca_notes_owner_updated_idx
  ON public.sca_notes (owner_id, updated_at DESC);

CREATE TRIGGER sca_notes_updated_at
  BEFORE UPDATE ON public.sca_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_notes_all ON public.sca_notes
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.sca_google_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  access_token text NOT NULL DEFAULT '',
  refresh_token text NOT NULL DEFAULT '',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, email)
);

CREATE INDEX IF NOT EXISTS sca_google_accounts_owner_idx
  ON public.sca_google_accounts (owner_id);

CREATE TRIGGER sca_google_accounts_updated_at
  BEFORE UPDATE ON public.sca_google_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_google_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_google_accounts_all ON public.sca_google_accounts
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_notes TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_google_accounts TO authenticated, service_role;
