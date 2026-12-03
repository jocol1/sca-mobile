-- Standalone SCA module: Contact Source stage, meetings, messages, settings.
-- Independent of CRM — same project as sca_dossiers only.

ALTER TABLE public.sca_dossiers
  ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'smart';

ALTER TABLE public.sca_dossiers
  DROP CONSTRAINT IF EXISTS sca_dossiers_stage_check;

ALTER TABLE public.sca_dossiers
  ADD CONSTRAINT sca_dossiers_stage_check CHECK (stage IN ('source', 'smart'));

CREATE INDEX IF NOT EXISTS sca_dossiers_owner_stage_idx
  ON public.sca_dossiers (owner_id, stage, created_at DESC);

CREATE TABLE IF NOT EXISTS public.sca_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dossier_id uuid REFERENCES public.sca_dossiers(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  location text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sca_meetings_owner_starts_idx
  ON public.sca_meetings (owner_id, starts_at);

CREATE TRIGGER sca_meetings_updated_at
  BEFORE UPDATE ON public.sca_meetings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_meetings_select ON public.sca_meetings
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_meetings_insert ON public.sca_meetings
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_meetings_update ON public.sca_meetings
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_meetings_delete ON public.sca_meetings
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.sca_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dossier_id uuid REFERENCES public.sca_dossiers(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sca_threads_owner_updated_idx
  ON public.sca_threads (owner_id, updated_at DESC);

CREATE TRIGGER sca_threads_updated_at
  BEFORE UPDATE ON public.sca_threads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sca_threads ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_threads_select ON public.sca_threads
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_threads_insert ON public.sca_threads
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_threads_update ON public.sca_threads
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_threads_delete ON public.sca_threads
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.sca_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.sca_threads(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sca_messages_thread_created_idx
  ON public.sca_messages (thread_id, created_at);

ALTER TABLE public.sca_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_messages_select ON public.sca_messages
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_messages_insert ON public.sca_messages
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_messages_delete ON public.sca_messages
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.sca_user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  language text NOT NULL DEFAULT 'vi',
  reminders_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sca_user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_user_settings_select ON public.sca_user_settings
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY sca_user_settings_upsert ON public.sca_user_settings
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_meetings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_threads TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_messages TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_user_settings TO authenticated, service_role;
