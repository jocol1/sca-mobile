-- T2.2: Sources directory and smart-contact-ai tables on the standalone database.
-- Omitted (no CRM tenant / HR / internal staff / superadmin):
--   internal + pending arms of sca_directory, sca_directory_full, sca_hr_lifecycle_text,
--   company-wide overlay writes, company visibility sharing,
--   vector index (sca_embeddings, sca_index_queue, sca_match_contacts),
--   import worker RPCs that count embeddings,
--   group / task / accounting chat rooms.

DROP FUNCTION IF EXISTS public.sca_directory_quick_search(text[], integer);
DROP VIEW IF EXISTS public.sca_directory;

CREATE OR REPLACE FUNCTION public.sca_norm_email(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT NULLIF(lower(btrim(raw)), '');
$$;

-- ---------------------------------------------------------------------------
-- Contacts (personal Sources). Company people are not copied in.
-- ---------------------------------------------------------------------------

CREATE TABLE public.sca_import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('vcf', 'xlsx', 'csv')),
  total_rows integer NOT NULL DEFAULT 0,
  imported_rows integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'completed',
  storage_path text,
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  failed_rows integer NOT NULL DEFAULT 0,
  indexed_rows integer NOT NULL DEFAULT 0,
  cursor_offset integer NOT NULL DEFAULT 0,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 20,
  lease_until timestamptz,
  last_error text,
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  progress_dismissed_at timestamptz,
  CONSTRAINT sca_import_batches_status_check CHECK (status IN (
    'pending_upload', 'ready', 'importing', 'indexing', 'paused', 'completed', 'failed'
  ))
);

CREATE INDEX sca_import_batches_owner_idx
  ON public.sca_import_batches (owner_id, created_at DESC);
CREATE INDEX sca_import_batches_worker_idx
  ON public.sca_import_batches (status, lease_until, updated_at)
  WHERE status IN ('importing', 'indexing');

COMMENT ON COLUMN public.sca_import_batches.progress_dismissed_at IS
  'When set, the import progress overlay hides this batch for the owner.';
COMMENT ON COLUMN public.sca_import_batches.status IS
  'pending_upload|ready|importing|indexing|paused|completed|failed. indexed_rows is not tied to embeddings on this database.';

CREATE TABLE public.sca_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  nickname text,
  avatar_url text,
  job_title text,
  company text,
  industry text,
  phone text,
  email text,
  address text,
  birthday date,
  notes text,
  source_kind text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  visibility text NOT NULL DEFAULT 'private',
  website text,
  confidence numeric(4, 3),
  card_file_id uuid,
  gender text,
  nationality text,
  phone_landline text,
  zalo text,
  whatsapp text,
  linkedin text,
  facebook text,
  telegram text,
  city text,
  region text,
  country text,
  expertise text,
  department text,
  sectors text[] NOT NULL DEFAULT '{}',
  is_important boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  source_account text,
  import_batch_id uuid REFERENCES public.sca_import_batches(id) ON DELETE SET NULL,
  import_row_number integer,
  CONSTRAINT sca_contacts_visibility_check CHECK (visibility IN ('private', 'company')),
  CONSTRAINT sca_contacts_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female', 'other'))
);

CREATE INDEX sca_contacts_owner_idx ON public.sca_contacts (owner_id);
CREATE INDEX sca_contacts_created_by_idx ON public.sca_contacts (created_by)
  WHERE created_by IS NOT NULL;
CREATE INDEX sca_contacts_email_idx ON public.sca_contacts (owner_id, lower(email))
  WHERE email IS NOT NULL;
CREATE INDEX sca_contacts_owner_active_idx ON public.sca_contacts (owner_id)
  WHERE archived_at IS NULL;
CREATE INDEX sca_contacts_owner_important_idx ON public.sca_contacts (owner_id)
  WHERE is_important;
CREATE INDEX sca_contacts_sectors_gin ON public.sca_contacts USING gin (sectors);
CREATE INDEX sca_contacts_norm_phone_idx
  ON public.sca_contacts (owner_id, public.sca_norm_phone(phone))
  WHERE phone IS NOT NULL;
CREATE INDEX sca_contacts_norm_email_idx
  ON public.sca_contacts (owner_id, public.sca_norm_email(email))
  WHERE email IS NOT NULL;
CREATE INDEX sca_contacts_full_name_btree ON public.sca_contacts (full_name)
  WHERE archived_at IS NULL;
CREATE INDEX sca_contacts_updated_at_btree ON public.sca_contacts (updated_at DESC);
CREATE INDEX sca_contacts_company_btree ON public.sca_contacts (company);
CREATE UNIQUE INDEX sca_contacts_import_row_ux
  ON public.sca_contacts (import_batch_id, import_row_number)
  WHERE import_batch_id IS NOT NULL;
CREATE INDEX sca_contacts_import_batch_idx
  ON public.sca_contacts (import_batch_id)
  WHERE import_batch_id IS NOT NULL;

CREATE TRIGGER sca_contacts_updated_at
  BEFORE UPDATE ON public.sca_contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.sca_contacts IS
  'Smart Contact AI — personal contacts (scan, import, manual). No HR directory.';

CREATE TABLE public.sca_contact_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('namecard', 'document', 'image')),
  bucket text NOT NULL DEFAULT 'sca-files',
  path text NOT NULL,
  mime_type text,
  size_bytes integer,
  page_index integer NOT NULL DEFAULT 0,
  ocr_text text,
  ai_summary text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_contact_files_owner_idx ON public.sca_contact_files (owner_id);
CREATE INDEX sca_contact_files_contact_idx ON public.sca_contact_files (source, source_ref);

ALTER TABLE public.sca_contacts
  ADD CONSTRAINT sca_contacts_card_file_fk
  FOREIGN KEY (card_file_id) REFERENCES public.sca_contact_files(id) ON DELETE SET NULL;

CREATE INDEX sca_contacts_card_file_idx ON public.sca_contacts (card_file_id)
  WHERE card_file_id IS NOT NULL;

COMMENT ON TABLE public.sca_contact_files IS
  'Scan/attachment files for a directory row. Object path is {owner}/{uuid}.ext in bucket sca-files.';

CREATE TABLE public.sca_contact_overlays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  tags text[] NOT NULL DEFAULT '{}',
  notes text,
  ai_summary text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX sca_overlays_global_ux
  ON public.sca_contact_overlays (source, source_ref)
  WHERE owner_id IS NULL;
CREATE INDEX sca_contact_overlays_updated_by_idx
  ON public.sca_contact_overlays (updated_by)
  WHERE updated_by IS NOT NULL;
CREATE UNIQUE INDEX sca_overlays_personal_ux
  ON public.sca_contact_overlays (source, source_ref, owner_id)
  WHERE owner_id IS NOT NULL;

CREATE TRIGGER sca_contact_overlays_updated_at
  BEFORE UPDATE ON public.sca_contact_overlays
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.sca_contact_overlays IS
  'Personal enrichment for a directory row. Company-wide rows (owner_id NULL) are not writable here.';

CREATE TABLE public.sca_contact_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  from_source text NOT NULL CHECK (from_source IN ('internal', 'pending', 'external')),
  from_ref text NOT NULL,
  to_source text NOT NULL CHECK (to_source IN ('internal', 'pending', 'external')),
  to_ref text NOT NULL,
  relation_type text NOT NULL DEFAULT 'knows',
  notes text,
  event_context text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_relations_owner_idx ON public.sca_contact_relations (owner_id);
CREATE INDEX sca_relations_from_idx ON public.sca_contact_relations (from_source, from_ref);
CREATE INDEX sca_relations_to_idx ON public.sca_contact_relations (to_source, to_ref);
CREATE UNIQUE INDEX sca_relations_owner_pair_type_uidx
  ON public.sca_contact_relations (owner_id, from_source, from_ref, to_source, to_ref, relation_type);

CREATE TABLE public.sca_contact_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL DEFAULT 'manual',
  preset text,
  rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (owner_id, name),
  CONSTRAINT sca_contact_groups_kind_check CHECK (kind IN ('manual', 'smart')),
  CONSTRAINT sca_contact_groups_preset_check CHECK (
    preset IS NULL OR preset IN ('customer', 'partner', 'friend', 'vip')
  )
);

CREATE INDEX sca_contact_groups_owner_idx
  ON public.sca_contact_groups (owner_id, sort_order, name);
CREATE UNIQUE INDEX sca_contact_groups_owner_preset_uidx
  ON public.sca_contact_groups (owner_id, preset)
  WHERE preset IS NOT NULL;

CREATE TABLE public.sca_contact_group_members (
  group_id uuid NOT NULL REFERENCES public.sca_contact_groups(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.sca_contacts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL,
  source_ref text NOT NULL,
  PRIMARY KEY (group_id, source, source_ref),
  CONSTRAINT sca_contact_group_members_source_check
    CHECK (source IN ('internal', 'pending', 'external'))
);

CREATE INDEX sca_contact_group_members_contact_idx
  ON public.sca_contact_group_members (contact_id);
CREATE INDEX sca_contact_group_members_dir_idx
  ON public.sca_contact_group_members (source, source_ref);

CREATE TABLE public.sca_contact_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name)
);

CREATE INDEX sca_contact_tags_owner_idx ON public.sca_contact_tags (owner_id, name);

CREATE TABLE public.sca_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('call', 'meet', 'email', 'message', 'note', 'created')),
  content text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_interactions_contact_idx
  ON public.sca_interactions (owner_id, source, source_ref, occurred_at DESC);

CREATE TABLE public.sca_follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  due_at date NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_follow_ups_owner_due_idx
  ON public.sca_follow_ups (owner_id, status, due_at);

CREATE TRIGGER sca_follow_ups_updated_at
  BEFORE UPDATE ON public.sca_follow_ups
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.sca_duplicate_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  a_source text NOT NULL CHECK (a_source IN ('internal', 'pending', 'external')),
  a_ref text NOT NULL,
  b_source text NOT NULL CHECK (b_source IN ('internal', 'pending', 'external')),
  b_ref text NOT NULL,
  score numeric(5, 4) NOT NULL DEFAULT 1,
  reason text NOT NULL CHECK (reason IN ('phone', 'email', 'vector')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'merged', 'ignored')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sca_dup_ordered CHECK ((a_source, a_ref) < (b_source, b_ref))
);

CREATE UNIQUE INDEX sca_dup_pair_ux
  ON public.sca_duplicate_suggestions (owner_id, a_source, a_ref, b_source, b_ref);
CREATE INDEX sca_dup_owner_status_idx
  ON public.sca_duplicate_suggestions (owner_id, status);

COMMENT ON TABLE public.sca_duplicate_suggestions IS
  'Duplicate pairs. Dismissal is status = ignored. Vector pairs are not scanned on this database.';

-- Personal scratch notes already exist (title/body). Add the web columns beside body.
ALTER TABLE public.sca_notes
  ADD COLUMN content text;

UPDATE public.sca_notes
SET content = COALESCE(body, '')
WHERE content IS NULL;

ALTER TABLE public.sca_notes
  ALTER COLUMN content SET DEFAULT '',
  ALTER COLUMN content SET NOT NULL;

ALTER TABLE public.sca_notes
  ADD COLUMN preview text GENERATED ALWAYS AS (left(content, 240)) STORED;

ALTER TABLE public.sca_notes
  ADD COLUMN sync_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN candidate_count integer NOT NULL DEFAULT 0,
  ADD COLUMN synced_count integer NOT NULL DEFAULT 0,
  ADD COLUMN ai_draft jsonb,
  ADD COLUMN last_converted_at timestamptz;

ALTER TABLE public.sca_notes
  DROP CONSTRAINT IF EXISTS sca_notes_sync_status_check;
ALTER TABLE public.sca_notes
  ADD CONSTRAINT sca_notes_sync_status_check
  CHECK (sync_status IN ('pending', 'partial', 'synced'));

ALTER TABLE public.sca_notes
  ADD COLUMN entry_mode text;

UPDATE public.sca_notes
SET entry_mode = 'free'
WHERE entry_mode IS NULL;

ALTER TABLE public.sca_notes
  ALTER COLUMN entry_mode SET DEFAULT 'rows',
  ALTER COLUMN entry_mode SET NOT NULL;

ALTER TABLE public.sca_notes
  DROP CONSTRAINT IF EXISTS sca_notes_entry_mode_check;
ALTER TABLE public.sca_notes
  ADD CONSTRAINT sca_notes_entry_mode_check
  CHECK (entry_mode IN ('rows', 'free'));

ALTER TABLE public.sca_notes
  ADD COLUMN "rows" jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX sca_notes_owner_status_idx
  ON public.sca_notes (owner_id, sync_status);

COMMENT ON TABLE public.sca_notes IS
  'Personal scratch notes. content is the web column; body stays so the current notes screen still writes.';
COMMENT ON COLUMN public.sca_notes.entry_mode IS
  'rows = one contact per row; free = free-text textarea.';
COMMENT ON COLUMN public.sca_notes."rows" IS
  'JSON string array of contact rows when entry_mode = rows. content stays the joined canonical text.';

CREATE OR REPLACE FUNCTION public.sca_notes_mirror_body()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.content, '') = '' AND COALESCE(NEW.body, '') <> '' THEN
      NEW.content := NEW.body;
    ELSIF COALESCE(NEW.body, '') = '' AND COALESCE(NEW.content, '') <> '' THEN
      NEW.body := NEW.content;
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.content IS DISTINCT FROM OLD.content AND NEW.body IS NOT DISTINCT FROM OLD.body THEN
    NEW.body := COALESCE(NEW.content, '');
  ELSIF NEW.body IS DISTINCT FROM OLD.body AND NEW.content IS NOT DISTINCT FROM OLD.content THEN
    NEW.content := COALESCE(NEW.body, '');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sca_notes_mirror_body ON public.sca_notes;
CREATE TRIGGER sca_notes_mirror_body
  BEFORE INSERT OR UPDATE ON public.sca_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.sca_notes_mirror_body();

CREATE TABLE public.sca_contact_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('internal', 'pending', 'external')),
  source_ref text NOT NULL,
  title text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_contact_notes_contact_idx
  ON public.sca_contact_notes (source, source_ref, updated_at DESC);
CREATE INDEX sca_contact_notes_owner_idx
  ON public.sca_contact_notes (owner_id);

CREATE TRIGGER sca_contact_notes_updated_at
  BEFORE UPDATE ON public.sca_contact_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.sca_contact_notes IS
  'Multiple notes per contact. AI index status is not computed here (no embeddings table).';

CREATE TABLE public.sca_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (
    provider IN ('google_contacts', 'facebook', 'zalo', 'linkedin', 'file_import')
  ),
  google_sub text,
  google_email text,
  refresh_token text,
  access_token text,
  token_expires_at timestamptz,
  sync_token text,
  last_synced_at timestamptz,
  contacts_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'error', 'disconnected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_integrations_owner_idx ON public.sca_integrations (owner_id);
CREATE UNIQUE INDEX sca_integrations_google_account_uidx
  ON public.sca_integrations (owner_id, google_sub)
  WHERE provider = 'google_contacts' AND google_sub IS NOT NULL;
CREATE UNIQUE INDEX sca_integrations_other_provider_uidx
  ON public.sca_integrations (owner_id, provider)
  WHERE provider <> 'google_contacts';

CREATE TRIGGER sca_integrations_updated_at
  BEFORE UPDATE ON public.sca_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.sca_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Cuộc trò chuyện mới',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_chat_sessions_owner_idx
  ON public.sca_chat_sessions (owner_id, last_message_at DESC);

CREATE TABLE public.sca_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sca_chat_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  proposal jsonb,
  action jsonb,
  agent_result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_chat_messages_session_idx
  ON public.sca_chat_messages (session_id, created_at);

CREATE OR REPLACE FUNCTION public.sca_chat_touch_session()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.sca_chat_sessions
  SET last_message_at = COALESCE(NEW.created_at, now())
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sca_chat_messages_touch_session
  AFTER INSERT ON public.sca_chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.sca_chat_touch_session();

CREATE TABLE public.sca_relation_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  focal_source text CHECK (
    focal_source IS NULL OR focal_source IN ('internal', 'pending', 'external')
  ),
  focal_ref text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (focal_source IS NULL AND focal_ref IS NULL)
    OR (focal_source IS NOT NULL AND focal_ref IS NOT NULL AND length(btrim(focal_ref)) > 0)
  )
);

CREATE INDEX sca_relation_lists_owner_idx
  ON public.sca_relation_lists (owner_id, updated_at DESC);

CREATE TRIGGER sca_relation_lists_updated_at
  BEFORE UPDATE ON public.sca_relation_lists
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.sca_relation_lists IS
  'Named relationship-list documents, per owner.';

CREATE TABLE public.sca_relation_tier_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  focal_source text,
  focal_ref text,
  to_source text,
  to_ref text,
  to_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  list_id uuid REFERENCES public.sca_relation_lists(id) ON DELETE CASCADE,
  relation_id uuid REFERENCES public.sca_contact_relations(id) ON DELETE SET NULL,
  relation_type text,
  tier smallint NOT NULL DEFAULT 1,
  from_source text,
  from_ref text,
  from_name text,
  anchor text NOT NULL DEFAULT 'from',
  CONSTRAINT sca_relation_tier_drafts_focal_source_check CHECK (
    focal_source IS NULL OR focal_source IN ('internal', 'pending', 'external')
  ),
  CONSTRAINT sca_relation_tier_drafts_to_source_check CHECK (
    to_source IS NULL OR to_source IN ('internal', 'pending', 'external')
  ),
  CONSTRAINT sca_relation_tier_drafts_from_source_chk CHECK (
    from_source IS NULL OR from_source IN ('internal', 'pending', 'external')
  ),
  CONSTRAINT sca_relation_tier_drafts_to_pair_chk CHECK (
    (to_source IS NULL AND to_ref IS NULL)
    OR (to_source IS NOT NULL AND to_ref IS NOT NULL AND length(btrim(to_ref)) > 0)
  ),
  CONSTRAINT sca_relation_tier_drafts_from_pair_chk CHECK (
    (from_source IS NULL AND from_ref IS NULL)
    OR (from_source IS NOT NULL AND from_ref IS NOT NULL AND length(btrim(from_ref)) > 0)
  ),
  CONSTRAINT sca_relation_tier_drafts_focal_pair_chk CHECK (
    (focal_source IS NULL AND focal_ref IS NULL)
    OR (focal_source IS NOT NULL AND focal_ref IS NOT NULL AND length(btrim(focal_ref)) > 0)
  ),
  CONSTRAINT sca_relation_tier_drafts_scope_chk CHECK (focal_ref IS NOT NULL OR list_id IS NOT NULL),
  CONSTRAINT sca_relation_tier_drafts_tier_chk CHECK (tier BETWEEN 1 AND 3),
  CONSTRAINT sca_relation_tier_drafts_anchor_chk CHECK (anchor IN ('from', 'to'))
);

CREATE INDEX sca_relation_tier_drafts_focal_idx
  ON public.sca_relation_tier_drafts (owner_id, focal_source, focal_ref, created_at);
CREATE INDEX sca_relation_tier_drafts_list_idx
  ON public.sca_relation_tier_drafts (owner_id, list_id);
CREATE INDEX sca_relation_tier_drafts_relation_idx
  ON public.sca_relation_tier_drafts (relation_id);

COMMENT ON TABLE public.sca_relation_tier_drafts IS
  'Unsaved relation-tier popup rows, per owner.';

CREATE TABLE public.sca_graph_layout (
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope text NOT NULL,
  node_key text NOT NULL,
  x double precision NOT NULL,
  y double precision NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, scope, node_key)
);

CREATE INDEX sca_graph_layout_scope_idx ON public.sca_graph_layout (owner_id, scope);

CREATE TRIGGER sca_graph_layout_updated_at
  BEFORE UPDATE ON public.sca_graph_layout
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.sca_graph_layout IS
  'Saved x/y of relationship graph nodes, keyed by focal contact scope.';

-- ---------------------------------------------------------------------------
-- DM rooms between app users. Not the CRM group/task/accounting chat.
-- ---------------------------------------------------------------------------

CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  type text NOT NULL DEFAULT 'dm' CHECK (type = 'dm'),
  dm_key text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz,
  last_message_id uuid,
  is_archived boolean NOT NULL DEFAULT false
);

CREATE INDEX idx_rooms_created_by ON public.rooms (created_by);
CREATE INDEX idx_rooms_last_message_at ON public.rooms (last_message_at DESC);
CREATE UNIQUE INDEX idx_rooms_dm_key_unique ON public.rooms (dm_key) WHERE dm_key IS NOT NULL;

CREATE TABLE public.room_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_message_id uuid,
  UNIQUE (room_id, user_id)
);

CREATE INDEX idx_room_participants_user_id ON public.room_participants (user_id);
CREATE INDEX idx_room_participants_room_id ON public.room_participants (room_id);

CREATE TABLE public.room_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id),
  content text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'image', 'file', 'system')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  deleted_at timestamptz,
  parent_message_id uuid REFERENCES public.room_messages(id) ON DELETE SET NULL,
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_room_messages_room_id ON public.room_messages (room_id, id DESC);
CREATE INDEX idx_room_messages_sender_id ON public.room_messages (sender_id);
CREATE INDEX idx_room_messages_parent_idx ON public.room_messages (parent_message_id);

CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.room_participants
      WHERE room_id = p_room_id AND user_id = (SELECT auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION public.is_room_admin(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.room_participants
      WHERE room_id = p_room_id
        AND user_id = (SELECT auth.uid())
        AND role = 'admin'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_message_in_member_room(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_room_member(p_room_id);
$$;

CREATE OR REPLACE FUNCTION public.is_room_creator(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = p_room_id
        AND r.created_by = (SELECT auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION public.room_dm_has_seat(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT count(*) FROM public.room_participants WHERE room_id = p_room_id) < 2;
$$;

CREATE OR REPLACE FUNCTION public.rooms_freeze_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.type IS DISTINCT FROM OLD.type
     OR NEW.dm_key IS DISTINCT FROM OLD.dm_key
     OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'cannot change room identity';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER rooms_freeze_identity
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.rooms_freeze_identity();

CREATE OR REPLACE FUNCTION public.update_room_last_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.deleted_at IS NULL THEN
    UPDATE public.rooms
    SET last_message_at = NEW.created_at,
        last_message_id = NEW.id
    WHERE id = NEW.room_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_update_room_last_message
  AFTER INSERT ON public.room_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_room_last_message();

CREATE OR REPLACE FUNCTION public.update_room_messages_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_update_room_messages_updated_at
  BEFORE UPDATE ON public.room_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_room_messages_updated_at();

CREATE OR REPLACE FUNCTION public.create_room(
  p_type text,
  p_name text,
  p_dm_key text,
  p_member_ids uuid[],
  p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_peer uuid;
  v_key text;
  v_room_id uuid;
BEGIN
  IF v_uid IS NULL OR v_uid IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_type IS DISTINCT FROM 'dm' THEN
    RAISE EXCEPTION 'only dm rooms';
  END IF;
  IF p_member_ids IS NULL OR (
    SELECT count(*) FROM unnest(p_member_ids) AS member_id WHERE member_id IS DISTINCT FROM v_uid
  ) <> 1 THEN
    RAISE EXCEPTION 'dm requires one peer';
  END IF;

  SELECT member_id INTO v_peer
  FROM unnest(p_member_ids) AS member_id
  WHERE member_id IS DISTINCT FROM v_uid
  LIMIT 1;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_peer AND p.disabled_at IS NULL
  ) THEN
    RAISE EXCEPTION 'user not found';
  END IF;

  v_key := 'dm_' || least(v_uid::text, v_peer::text) || '_' || greatest(v_uid::text, v_peer::text);
  IF p_dm_key IS NOT NULL AND btrim(p_dm_key) <> '' AND p_dm_key IS DISTINCT FROM v_key THEN
    RAISE EXCEPTION 'dm_key does not match the two participants';
  END IF;

  SELECT id INTO v_room_id FROM public.rooms WHERE dm_key = v_key AND type = 'dm';
  IF v_room_id IS NOT NULL THEN
    UPDATE public.rooms SET is_archived = false WHERE id = v_room_id AND is_archived;
    INSERT INTO public.room_participants (room_id, user_id, role)
    VALUES (v_room_id, v_uid, 'admin')
    ON CONFLICT (room_id, user_id) DO NOTHING;
    INSERT INTO public.room_participants (room_id, user_id, role)
    VALUES (v_room_id, v_peer, 'member')
    ON CONFLICT (room_id, user_id) DO NOTHING;
    RETURN v_room_id;
  END IF;

  INSERT INTO public.rooms (type, name, dm_key, created_by)
  VALUES ('dm', NULL, v_key, v_uid)
  RETURNING id INTO v_room_id;

  INSERT INTO public.room_participants (room_id, user_id, role)
  VALUES (v_room_id, v_uid, 'admin'), (v_room_id, v_peer, 'member');

  RETURN v_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.send_room_message(
  p_room_id uuid,
  p_sender_id uuid,
  p_content text,
  p_type text DEFAULT 'text',
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_msg_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR (SELECT auth.uid()) IS DISTINCT FROM p_sender_id THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF NOT public.is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'not a member';
  END IF;
  IF p_type IS NULL OR p_type NOT IN ('text', 'image', 'file', 'system') THEN
    RAISE EXCEPTION 'invalid message type';
  END IF;

  INSERT INTO public.room_messages (room_id, sender_id, content, type, metadata)
  VALUES (p_room_id, p_sender_id, COALESCE(p_content, ''), p_type, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_msg_id;

  RETURN v_msg_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.sca_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_overlays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_duplicate_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_contact_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_relation_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_relation_tier_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sca_graph_layout ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_import_batches_all ON public.sca_import_batches
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_contacts_select ON public.sca_contacts
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contacts_insert ON public.sca_contacts
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contacts_update ON public.sca_contacts
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contacts_delete ON public.sca_contacts
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_contact_files_select ON public.sca_contact_files
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contact_files_write ON public.sca_contact_files
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_overlays_select ON public.sca_contact_overlays
  FOR SELECT TO authenticated
  USING (owner_id IS NULL OR owner_id = (SELECT auth.uid()));
CREATE POLICY sca_overlays_write_personal ON public.sca_contact_overlays
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_relations_select ON public.sca_contact_relations
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relations_write ON public.sca_contact_relations
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_contact_groups_all ON public.sca_contact_groups
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_contact_group_members_all ON public.sca_contact_group_members
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sca_contact_groups g
      WHERE g.id = sca_contact_group_members.group_id
        AND g.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sca_contact_groups g
      WHERE g.id = sca_contact_group_members.group_id
        AND g.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY sca_contact_tags_all ON public.sca_contact_tags
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_interactions_all ON public.sca_interactions
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_follow_ups_all ON public.sca_follow_ups
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_dup_select ON public.sca_duplicate_suggestions
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_dup_write ON public.sca_duplicate_suggestions
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS sca_notes_all ON public.sca_notes;
DROP POLICY IF EXISTS sca_notes_select ON public.sca_notes;
DROP POLICY IF EXISTS sca_notes_insert ON public.sca_notes;
DROP POLICY IF EXISTS sca_notes_update ON public.sca_notes;
DROP POLICY IF EXISTS sca_notes_delete ON public.sca_notes;

CREATE POLICY sca_notes_select ON public.sca_notes
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_notes_insert ON public.sca_notes
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_notes_update ON public.sca_notes
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_notes_delete ON public.sca_notes
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_contact_notes_select ON public.sca_contact_notes
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contact_notes_insert ON public.sca_contact_notes
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contact_notes_update ON public.sca_contact_notes
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_contact_notes_delete ON public.sca_contact_notes
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_integrations_all ON public.sca_integrations
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_chat_sessions_all ON public.sca_chat_sessions
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_chat_messages_select ON public.sca_chat_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sca_chat_sessions s
      WHERE s.id = sca_chat_messages.session_id
        AND s.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY sca_chat_messages_write ON public.sca_chat_messages
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sca_chat_sessions s
      WHERE s.id = sca_chat_messages.session_id
        AND s.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sca_chat_sessions s
      WHERE s.id = sca_chat_messages.session_id
        AND s.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY sca_relation_lists_select ON public.sca_relation_lists
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relation_lists_insert ON public.sca_relation_lists
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relation_lists_update ON public.sca_relation_lists
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relation_lists_delete ON public.sca_relation_lists
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_relation_tier_drafts_select ON public.sca_relation_tier_drafts
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relation_tier_drafts_insert ON public.sca_relation_tier_drafts
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relation_tier_drafts_update ON public.sca_relation_tier_drafts
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_relation_tier_drafts_delete ON public.sca_relation_tier_drafts
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY sca_graph_layout_select ON public.sca_graph_layout
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_graph_layout_insert ON public.sca_graph_layout
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_graph_layout_update ON public.sca_graph_layout
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY sca_graph_layout_delete ON public.sca_graph_layout
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

CREATE POLICY rooms_select ON public.rooms
  FOR SELECT TO authenticated
  USING (public.is_room_member(id));
CREATE POLICY rooms_insert ON public.rooms
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()) AND type = 'dm');
CREATE POLICY rooms_update ON public.rooms
  FOR UPDATE TO authenticated
  USING (public.is_room_member(id))
  WITH CHECK (public.is_room_member(id) AND type = 'dm');
CREATE POLICY rooms_delete ON public.rooms
  FOR DELETE TO authenticated
  USING (created_by = (SELECT auth.uid()));

CREATE POLICY room_participants_select ON public.room_participants
  FOR SELECT TO authenticated
  USING (public.is_room_member(room_id));
CREATE POLICY room_participants_insert ON public.room_participants
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      user_id = (SELECT auth.uid())
      AND public.is_room_creator(room_id)
    )
    OR (
      public.is_room_admin(room_id)
      AND public.room_dm_has_seat(room_id)
    )
  );
CREATE POLICY room_participants_update ON public.room_participants
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_room_admin(room_id))
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_room_admin(room_id));
CREATE POLICY room_participants_delete ON public.room_participants
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_room_admin(room_id));

CREATE POLICY room_messages_select ON public.room_messages
  FOR SELECT TO authenticated
  USING (public.is_message_in_member_room(room_id));
CREATE POLICY room_messages_insert ON public.room_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND public.is_message_in_member_room(room_id)
  );
CREATE POLICY room_messages_update ON public.room_messages
  FOR UPDATE TO authenticated
  USING (sender_id = (SELECT auth.uid()))
  WITH CHECK (sender_id = (SELECT auth.uid()));
CREATE POLICY room_messages_delete ON public.room_messages
  FOR DELETE TO authenticated
  USING (sender_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- Directory: personal contacts only. Replaces the T2.1 dossier placeholder.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sca_pick_overlay(p_source text, p_ref text)
RETURNS TABLE (tags text[], notes text, ai_summary text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT o.tags, o.notes, o.ai_summary
  FROM public.sca_contact_overlays o
  WHERE o.source = p_source
    AND o.source_ref = p_ref
    AND (o.owner_id IS NULL OR o.owner_id = (SELECT auth.uid()))
  ORDER BY CASE WHEN o.owner_id IS NOT NULL THEN 0 ELSE 1 END
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sca_directory_group_arrays(p_source text, p_ref text)
RETURNS TABLE(group_ids uuid[], group_names text[])
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    COALESCE(array_agg(g.id ORDER BY g.sort_order, g.name), '{}'::uuid[]) AS group_ids,
    COALESCE(array_agg(g.name ORDER BY g.sort_order, g.name), '{}'::text[]) AS group_names
  FROM public.sca_contact_group_members m
  JOIN public.sca_contact_groups g ON g.id = m.group_id
  WHERE m.source = p_source AND m.source_ref = p_ref;
$$;

CREATE VIEW public.sca_directory
WITH (security_invoker = true) AS
SELECT
  'external'::text AS source,
  c.id::text AS source_ref,
  c.owner_id,
  c.full_name,
  c.job_title,
  c.company,
  c.industry,
  c.phone,
  c.email,
  c.address,
  c.birthday,
  c.avatar_url,
  c.department,
  'active'::text AS status,
  o.tags,
  COALESCE(o.notes, c.notes) AS notes,
  o.ai_summary,
  c.updated_at,
  c.visibility,
  c.website,
  NULL::text AS hr_lifecycle,
  c.nickname,
  c.gender,
  c.nationality,
  c.phone_landline,
  c.zalo,
  c.whatsapp,
  c.linkedin,
  c.facebook,
  c.telegram,
  c.city,
  c.region,
  c.country,
  c.expertise,
  COALESCE(c.sectors, '{}'::text[]) AS sectors,
  c.is_important,
  c.archived_at,
  COALESCE(grp.group_ids, '{}'::uuid[]) AS group_ids,
  COALESCE(grp.group_names, '{}'::text[]) AS group_names,
  c.source_kind,
  CASE
    WHEN c.source_kind = 'google' THEN c.source_account
    WHEN c.source_kind = 'import' THEN b.file_name
    ELSE NULL
  END AS source_detail
FROM public.sca_contacts c
LEFT JOIN public.sca_import_batches b ON b.id = c.import_batch_id
LEFT JOIN LATERAL (
  SELECT ov.tags, ov.notes, ov.ai_summary
  FROM public.sca_contact_overlays ov
  WHERE ov.source = 'external'
    AND ov.source_ref = c.id::text
    AND (ov.owner_id IS NULL OR ov.owner_id = (SELECT auth.uid()))
  ORDER BY CASE WHEN ov.owner_id IS NOT NULL THEN 0 ELSE 1 END
  LIMIT 1
) o ON true
LEFT JOIN LATERAL (
  SELECT
    COALESCE(array_agg(x.id ORDER BY x.sort_order, x.name), '{}'::uuid[]) AS group_ids,
    COALESCE(array_agg(x.name ORDER BY x.sort_order, x.name), '{}'::text[]) AS group_names
  FROM (
    SELECT DISTINCT g.id, g.name, g.sort_order
    FROM public.sca_contact_group_members m
    JOIN public.sca_contact_groups g ON g.id = m.group_id
    WHERE m.contact_id = c.id
       OR (m.source = 'external' AND m.source_ref = c.id::text)
  ) x
) grp ON true;

COMMENT ON VIEW public.sca_directory IS
  'Personal Sources directory (sca_contacts). No HR profiles, pending staff, or tenant directory.';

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

CREATE OR REPLACE FUNCTION public.sca_directory_facets()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH d AS MATERIALIZED (
    SELECT
      tags, company, department, source, source_kind, source_detail,
      city, sectors, industry,
      gender, nationality, region, zalo, linkedin, facebook, whatsapp,
      telegram, website, phone, email
    FROM public.sca_directory
    WHERE archived_at IS NULL
  )
  SELECT jsonb_build_object(
    'tags', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', tag, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT unnest(tags) AS tag, count(*)::int AS cnt
        FROM d
        WHERE tags IS NOT NULL AND cardinality(tags) > 0
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'companies', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', company, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT company, count(*)::int AS cnt
        FROM d
        WHERE company IS NOT NULL AND btrim(company) <> ''
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'departments', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', department, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT department, count(*)::int AS cnt
        FROM d
        WHERE department IS NOT NULL AND btrim(department) <> ''
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'sources', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', value, 'count', cnt) ORDER BY sort_key, value), '[]'::jsonb)
      FROM (
        SELECT
          CASE
            WHEN source = 'internal' THEN 'internal'
            WHEN source = 'pending' THEN 'pending'
            WHEN coalesce(nullif(btrim(source_kind), ''), 'manual') = 'google'
              AND nullif(btrim(source_detail), '') IS NOT NULL
              THEN 'google:' || btrim(source_detail)
            WHEN coalesce(nullif(btrim(source_kind), ''), 'manual') = 'google'
              THEN 'google'
            WHEN source_kind = 'import' AND nullif(btrim(source_detail), '') IS NOT NULL
              THEN 'import:' || btrim(source_detail)
            WHEN source_kind = 'import'
              THEN 'import'
            WHEN source_kind = 'scan_card'
              THEN 'scan_card'
            WHEN source = 'external'
              THEN 'manual'
            ELSE source
          END AS value,
          CASE
            WHEN source = 'internal' THEN 0
            WHEN source = 'pending' THEN 1
            WHEN coalesce(nullif(btrim(source_kind), ''), 'manual') = 'google' THEN 2
            WHEN source_kind = 'import' THEN 3
            WHEN source_kind = 'scan_card' THEN 4
            ELSE 5
          END AS sort_key,
          count(*)::int AS cnt
        FROM d
        GROUP BY 1, 2
      ) t
    ),
    'cities', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', city, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT city, count(*)::int AS cnt
        FROM d
        WHERE city IS NOT NULL AND btrim(city) <> ''
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'sectors', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', sector, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT sector, count(*)::int AS cnt
        FROM (
          SELECT unnest(sectors) AS sector
          FROM d
          WHERE sectors IS NOT NULL AND cardinality(sectors) > 0
          UNION ALL
          SELECT industry
          FROM d
          WHERE industry IS NOT NULL AND btrim(industry) <> ''
        ) s
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'groups', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', g.id::text, 'label', g.name, 'count', cnt) ORDER BY g.sort_order, g.name), '[]'::jsonb)
      FROM (
        SELECT m.group_id, count(*)::int AS cnt
        FROM public.sca_contact_group_members m
        JOIN public.sca_contacts c ON c.id = m.contact_id
        WHERE c.archived_at IS NULL
        GROUP BY 1
      ) t
      JOIN public.sca_contact_groups g ON g.id = t.group_id
    ),
    'genders', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', gender, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT gender, count(*)::int AS cnt
        FROM d
        WHERE gender IS NOT NULL AND btrim(gender) <> ''
        GROUP BY 1
      ) t
    ),
    'nationalities', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', nationality, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT nationality, count(*)::int AS cnt
        FROM d
        WHERE nationality IS NOT NULL AND btrim(nationality) <> ''
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'areas', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', area, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT COALESCE(NULLIF(btrim(region), ''), NULLIF(btrim(city), '')) AS area, count(*)::int AS cnt
        FROM d
        GROUP BY 1
        HAVING COALESCE(NULLIF(btrim(region), ''), NULLIF(btrim(city), '')) IS NOT NULL
        ORDER BY 2 DESC
        LIMIT 40
      ) t
    ),
    'socials', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', value, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT * FROM (VALUES
          ('zalo', (SELECT count(*)::int FROM d WHERE zalo IS NOT NULL AND btrim(zalo) <> '')),
          ('linkedin', (SELECT count(*)::int FROM d WHERE linkedin IS NOT NULL AND btrim(linkedin) <> '')),
          ('facebook', (SELECT count(*)::int FROM d WHERE facebook IS NOT NULL AND btrim(facebook) <> '')),
          ('whatsapp', (SELECT count(*)::int FROM d WHERE whatsapp IS NOT NULL AND btrim(whatsapp) <> '')),
          ('telegram', (SELECT count(*)::int FROM d WHERE telegram IS NOT NULL AND btrim(telegram) <> '')),
          ('website', (SELECT count(*)::int FROM d WHERE website IS NOT NULL AND btrim(website) <> ''))
        ) s(value, cnt)
        WHERE cnt > 0
      ) t
    ),
    'has_phone', (SELECT count(*)::int FROM d WHERE phone IS NOT NULL AND btrim(phone) <> ''),
    'has_email', (SELECT count(*)::int FROM d WHERE email IS NOT NULL AND btrim(email) <> '')
  );
$$;

CREATE OR REPLACE FUNCTION public.sca_ordered_pair(
  s1 text, r1 text, s2 text, r2 text,
  OUT a_source text, OUT a_ref text, OUT b_source text, OUT b_ref text
)
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT
    CASE WHEN (s1, r1) < (s2, r2) THEN s1 ELSE s2 END,
    CASE WHEN (s1, r1) < (s2, r2) THEN r1 ELSE r2 END,
    CASE WHEN (s1, r1) < (s2, r2) THEN s2 ELSE s1 END,
    CASE WHEN (s1, r1) < (s2, r2) THEN r2 ELSE r1 END;
$$;

CREATE OR REPLACE FUNCTION public.sca_find_duplicates(p_limit integer DEFAULT 80)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_inserted integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  WITH mine AS (
    SELECT 'external'::text AS source, c.id::text AS ref,
           public.sca_norm_phone(c.phone) AS phone,
           public.sca_norm_email(c.email) AS email
    FROM public.sca_contacts c
    WHERE c.owner_id = v_uid
  ),
  dir AS (
    SELECT d.source, d.source_ref AS ref,
           public.sca_norm_phone(d.phone) AS phone,
           public.sca_norm_email(d.email) AS email
    FROM public.sca_directory d
  ),
  phone_hits AS (
    SELECT (public.sca_ordered_pair(m.source, m.ref, d.source, d.ref)).*,
           1::numeric AS score, 'phone'::text AS reason
    FROM mine m
    JOIN dir d ON m.phone IS NOT NULL AND m.phone = d.phone
    WHERE NOT (m.source = d.source AND m.ref = d.ref)
  ),
  email_hits AS (
    SELECT (public.sca_ordered_pair(m.source, m.ref, d.source, d.ref)).*,
           1::numeric AS score, 'email'::text AS reason
    FROM mine m
    JOIN dir d ON m.email IS NOT NULL AND m.email = d.email
    WHERE NOT (m.source = d.source AND m.ref = d.ref)
  ),
  combined AS (
    SELECT * FROM phone_hits
    UNION ALL
    SELECT * FROM email_hits
  )
  INSERT INTO public.sca_duplicate_suggestions (
    owner_id, a_source, a_ref, b_source, b_ref, score, reason, status
  )
  SELECT v_uid, a_source, a_ref, b_source, b_ref, max(score), min(reason), 'pending'
  FROM combined
  GROUP BY a_source, a_ref, b_source, b_ref
  LIMIT GREATEST(COALESCE(p_limit, 80), 1)
  ON CONFLICT (owner_id, a_source, a_ref, b_source, b_ref) DO UPDATE
  SET
    score = EXCLUDED.score,
    reason = EXCLUDED.reason,
    status = 'pending'
  WHERE public.sca_duplicate_suggestions.status = 'merged';

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_merge_contacts(p_target uuid, p_source uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_target public.sca_contacts%ROWTYPE;
  v_source public.sca_contacts%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_target = p_source THEN
    RAISE EXCEPTION 'cannot merge a contact with itself';
  END IF;

  SELECT * INTO v_target FROM public.sca_contacts WHERE id = p_target AND owner_id = v_uid;
  SELECT * INTO v_source FROM public.sca_contacts WHERE id = p_source AND owner_id = v_uid;
  IF v_target.id IS NULL OR v_source.id IS NULL THEN
    RAISE EXCEPTION 'both contacts must be external and owned by you';
  END IF;

  UPDATE public.sca_contacts t SET
    nickname = COALESCE(t.nickname, s.nickname),
    avatar_url = COALESCE(t.avatar_url, s.avatar_url),
    job_title = COALESCE(t.job_title, s.job_title),
    company = COALESCE(t.company, s.company),
    industry = COALESCE(t.industry, s.industry),
    phone = COALESCE(t.phone, s.phone),
    email = COALESCE(t.email, s.email),
    address = COALESCE(t.address, s.address),
    birthday = COALESCE(t.birthday, s.birthday),
    website = COALESCE(t.website, s.website),
    notes = CASE
      WHEN t.notes IS NULL OR btrim(t.notes) = '' THEN s.notes
      WHEN s.notes IS NULL OR btrim(s.notes) = '' THEN t.notes
      ELSE t.notes || E'\n' || s.notes
    END,
    visibility = CASE WHEN t.visibility = 'company' OR s.visibility = 'company' THEN 'company' ELSE t.visibility END,
    card_file_id = COALESCE(t.card_file_id, s.card_file_id),
    updated_at = now()
  FROM public.sca_contacts s
  WHERE t.id = p_target AND s.id = p_source AND t.owner_id = v_uid;

  UPDATE public.sca_contact_files
  SET source_ref = p_target::text
  WHERE owner_id = v_uid AND source = 'external' AND source_ref = p_source::text;

  DELETE FROM public.sca_contact_relations
  WHERE owner_id = v_uid
    AND from_source = 'external' AND to_source = 'external'
    AND (
      (from_ref = p_source::text AND to_ref = p_target::text)
      OR (from_ref = p_target::text AND to_ref = p_source::text)
    );

  UPDATE public.sca_contact_relations
  SET from_ref = p_target::text
  WHERE owner_id = v_uid AND from_source = 'external' AND from_ref = p_source::text;
  UPDATE public.sca_contact_relations
  SET to_ref = p_target::text
  WHERE owner_id = v_uid AND to_source = 'external' AND to_ref = p_source::text;

  DELETE FROM public.sca_contact_overlays
  WHERE source = 'external' AND source_ref = p_source::text
    AND (owner_id = v_uid OR owner_id IS NULL);

  UPDATE public.sca_duplicate_suggestions
  SET status = 'merged'
  WHERE owner_id = v_uid AND status = 'pending'
    AND (
      (a_source = 'external' AND a_ref = p_source::text)
      OR (b_source = 'external' AND b_ref = p_source::text)
    );

  DELETE FROM public.sca_contacts WHERE id = p_source AND owner_id = v_uid;

  RETURN p_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  RETURN jsonb_build_object(
    'total', (SELECT count(*)::int FROM public.sca_directory),
    'new_7d', (
      SELECT count(*)::int FROM public.sca_directory
      WHERE updated_at >= now() - interval '7 days'
    ),
    'follow_ups_due', (
      SELECT count(*)::int FROM public.sca_follow_ups
      WHERE owner_id = v_uid AND status = 'pending' AND due_at <= CURRENT_DATE
    ),
    'duplicates_pending', (
      SELECT count(*)::int
      FROM public.sca_duplicate_suggestions d
      WHERE d.owner_id = v_uid
        AND d.status = 'pending'
        AND EXISTS (
          SELECT 1 FROM public.sca_directory dir
          WHERE dir.source = d.a_source AND dir.source_ref = d.a_ref
        )
        AND EXISTS (
          SELECT 1 FROM public.sca_directory dir
          WHERE dir.source = d.b_source AND dir.source_ref = d.b_ref
        )
    ),
    'birthdays_today', (
      SELECT count(*)::int FROM public.sca_directory
      WHERE birthday IS NOT NULL
        AND extract(month FROM birthday::date) = extract(month FROM CURRENT_DATE)
        AND extract(day FROM birthday::date) = extract(day FROM CURRENT_DATE)
    ),
    'by_source', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', source, 'count', cnt) ORDER BY source), '[]'::jsonb)
      FROM (
        SELECT source, count(*)::int AS cnt
        FROM public.sca_directory
        GROUP BY source
      ) t
    ),
    'by_source_kind', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', source_kind, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
      FROM (
        SELECT COALESCE(source_kind, 'manual') AS source_kind, count(*)::int AS cnt
        FROM public.sca_contacts
        WHERE owner_id = v_uid
        GROUP BY 1
      ) t
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_storage_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  RETURN jsonb_build_object(
    'file_count', (
      SELECT count(*)::int FROM public.sca_contact_files WHERE owner_id = v_uid
    ),
    'total_bytes', (
      SELECT COALESCE(sum(size_bytes), 0)::bigint FROM public.sca_contact_files WHERE owner_id = v_uid
    ),
    'by_kind', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value', kind, 'count', cnt, 'bytes', bytes) ORDER BY kind), '[]'::jsonb)
      FROM (
        SELECT kind, count(*)::int AS cnt, COALESCE(sum(size_bytes), 0)::bigint AS bytes
        FROM public.sca_contact_files
        WHERE owner_id = v_uid
        GROUP BY kind
      ) t
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_stale_contacts(p_days integer DEFAULT 90)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_days integer := LEAST(GREATEST(COALESCE(p_days, 90), 14), 365);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'source', d.source,
      'source_ref', d.source_ref,
      'full_name', d.full_name,
      'job_title', d.job_title,
      'company', d.company,
      'updated_at', d.updated_at
    ) ORDER BY d.updated_at NULLS FIRST)
    FROM (
      SELECT d.*
      FROM public.sca_directory d
      WHERE d.source = 'external'
        AND d.owner_id = v_uid
        AND NOT EXISTS (
          SELECT 1 FROM public.sca_interactions i
          WHERE i.owner_id = v_uid
            AND i.source = d.source
            AND i.source_ref = d.source_ref
            AND i.occurred_at >= now() - make_interval(days => v_days)
        )
      ORDER BY d.updated_at NULLS FIRST
      LIMIT 8
    ) d
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_birthdays_today()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.full_name)
    FROM (
      SELECT d.*
      FROM public.sca_directory d
      WHERE d.birthday IS NOT NULL
        AND extract(month FROM d.birthday) = extract(month FROM CURRENT_DATE)
        AND extract(day FROM d.birthday) = extract(day FROM CURRENT_DATE)
      ORDER BY d.full_name
      LIMIT 20
    ) t
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_list_contact_notes(
  p_source text,
  p_source_ref text
)
RETURNS TABLE (
  id uuid,
  source text,
  source_ref text,
  title text,
  content text,
  created_at timestamptz,
  updated_at timestamptz,
  ai_indexed boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    n.id,
    n.source,
    n.source_ref,
    n.title,
    n.content,
    n.created_at,
    n.updated_at,
    false AS ai_indexed
  FROM public.sca_contact_notes n
  WHERE n.source = p_source
    AND n.source_ref = p_source_ref
  ORDER BY n.updated_at DESC;
$$;

COMMENT ON FUNCTION public.sca_list_contact_notes(text, text) IS
  'Contact notes. ai_indexed is false: this database has no sca_embeddings.';

CREATE OR REPLACE FUNCTION public.sca_relation_graph(
  p_source text,
  p_ref text,
  p_depth integer DEFAULT 2
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_depth integer := LEAST(GREATEST(COALESCE(p_depth, 2), 1), 3);
  v_nodes jsonb;
  v_edges jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  WITH RECURSIVE walk AS (
    SELECT
      p_source AS source,
      p_ref AS ref,
      0 AS depth,
      ARRAY[p_source || ':' || p_ref]::text[] AS seen
    UNION ALL
    SELECT
      n.source,
      n.ref,
      w.depth + 1,
      w.seen || (n.source || ':' || n.ref)
    FROM walk w
    CROSS JOIN LATERAL (
      SELECT DISTINCT
        CASE
          WHEN r.from_source = w.source AND r.from_ref = w.ref THEN r.to_source
          ELSE r.from_source
        END AS source,
        CASE
          WHEN r.from_source = w.source AND r.from_ref = w.ref THEN r.to_ref
          ELSE r.from_ref
        END AS ref
      FROM public.sca_contact_relations r
      WHERE r.owner_id = v_uid
        AND (
          (r.from_source = w.source AND r.from_ref = w.ref)
          OR (r.to_source = w.source AND r.to_ref = w.ref)
        )
    ) n
    WHERE w.depth < v_depth
      AND NOT (n.source || ':' || n.ref) = ANY (w.seen)
  ),
  node_keys AS (
    SELECT DISTINCT source, ref FROM walk
  ),
  edge_rows AS (
    SELECT DISTINCT ON (r.id)
      r.id, r.from_source, r.from_ref, r.to_source, r.to_ref,
      r.relation_type, r.notes, r.event_context
    FROM public.sca_contact_relations r
    JOIN node_keys a ON a.source = r.from_source AND a.ref = r.from_ref
    JOIN node_keys b ON b.source = r.to_source AND b.ref = r.to_ref
    WHERE r.owner_id = v_uid
    ORDER BY r.id
  ),
  graph_nodes AS (
    SELECT
      'external'::text AS source,
      c.id::text AS source_ref,
      c.full_name,
      c.job_title,
      c.company,
      c.department,
      c.avatar_url,
      c.visibility
    FROM node_keys k
    JOIN public.sca_contacts c ON k.source = 'external' AND c.id = k.ref::uuid
    WHERE c.owner_id = v_uid
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'source', g.source,
        'source_ref', g.source_ref,
        'full_name', g.full_name,
        'job_title', g.job_title,
        'company', g.company,
        'department', g.department,
        'avatar_url', g.avatar_url,
        'visibility', g.visibility
      ) ORDER BY g.full_name)
      FROM graph_nodes g
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', e.id,
        'from_source', e.from_source,
        'from_ref', e.from_ref,
        'to_source', e.to_source,
        'to_ref', e.to_ref,
        'relation_type', e.relation_type,
        'notes', e.notes,
        'event_context', e.event_context
      ))
      FROM edge_rows e
    ), '[]'::jsonb)
  INTO v_nodes, v_edges;

  IF v_nodes = '[]'::jsonb THEN
    v_nodes := jsonb_build_array(jsonb_build_object(
      'source', p_source,
      'source_ref', p_ref,
      'full_name', p_ref,
      'job_title', NULL,
      'company', NULL,
      'department', NULL,
      'avatar_url', NULL,
      'visibility', NULL
    ));
  END IF;

  RETURN jsonb_build_object('nodes', v_nodes, 'edges', v_edges);
END;
$$;

CREATE OR REPLACE FUNCTION public.sca_relation_path(
  p_from_source text,
  p_from_ref text,
  p_to_source text,
  p_to_ref text,
  p_max_hops integer DEFAULT 4
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_max integer := LEAST(GREATEST(COALESCE(p_max_hops, 4), 1), 4);
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_from_source = p_to_source AND p_from_ref = p_to_ref THEN
    RETURN '[]'::jsonb;
  END IF;

  WITH RECURSIVE bfs AS (
    SELECT
      p_from_source AS cur_source,
      p_from_ref AS cur_ref,
      ARRAY[p_from_source || ':' || p_from_ref] AS visited,
      '[]'::jsonb AS hops,
      0 AS depth
    UNION ALL
    SELECT
      CASE
        WHEN r.from_source = b.cur_source AND r.from_ref = b.cur_ref THEN r.to_source
        ELSE r.from_source
      END,
      CASE
        WHEN r.from_source = b.cur_source AND r.from_ref = b.cur_ref THEN r.to_ref
        ELSE r.from_ref
      END,
      b.visited || ARRAY[
        CASE
          WHEN r.from_source = b.cur_source AND r.from_ref = b.cur_ref
            THEN r.to_source || ':' || r.to_ref
          ELSE r.from_source || ':' || r.from_ref
        END
      ],
      b.hops || jsonb_build_object(
        'id', r.id,
        'from_source', r.from_source,
        'from_ref', r.from_ref,
        'to_source', r.to_source,
        'to_ref', r.to_ref,
        'relation_type', r.relation_type,
        'event_context', r.event_context
      ),
      b.depth + 1
    FROM bfs b
    JOIN public.sca_contact_relations r
      ON r.owner_id = v_uid
     AND (
       (r.from_source = b.cur_source AND r.from_ref = b.cur_ref)
       OR (r.to_source = b.cur_source AND r.to_ref = b.cur_ref)
     )
    WHERE b.depth < v_max
      AND NOT (
        (
          CASE
            WHEN r.from_source = b.cur_source AND r.from_ref = b.cur_ref
              THEN r.to_source || ':' || r.to_ref
            ELSE r.from_source || ':' || r.from_ref
          END
        ) = ANY (b.visited)
      )
  )
  SELECT hops INTO v_result
  FROM bfs
  WHERE cur_source = p_to_source AND cur_ref = p_to_ref
  ORDER BY depth
  LIMIT 1;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contacts TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_overlays TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_files TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_relations TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_groups TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_group_members TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_tags TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_interactions TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_follow_ups TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_duplicate_suggestions TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_contact_notes TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_import_batches TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_integrations TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_chat_sessions TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_chat_messages TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_relation_lists TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_relation_tier_drafts TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sca_graph_layout TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rooms TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_participants TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_messages TO authenticated, service_role;
GRANT SELECT ON public.sca_directory TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.sca_norm_email(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_pick_overlay(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_directory_group_arrays(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_directory_quick_search(text[], integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_directory_facets() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_ordered_pair(text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_find_duplicates(integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_merge_contacts(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_dashboard_stats() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_storage_summary() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_stale_contacts(integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_birthdays_today() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_list_contact_notes(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_relation_graph(text, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_relation_path(text, text, text, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_chat_touch_session() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sca_notes_mirror_body() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_room_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_room_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_message_in_member_room(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_room_creator(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.room_dm_has_seat(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rooms_freeze_identity() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_room_last_message() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_room_messages_updated_at() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_room(text, text, text, uuid[], uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.send_room_message(uuid, uuid, text, text, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_room_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_room_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_message_in_member_room(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_room_creator(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.room_dm_has_seat(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_room_last_message() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_room(text, text, text, uuid[], uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.send_room_message(uuid, uuid, text, text, jsonb) FROM PUBLIC, anon;

-- ---------------------------------------------------------------------------
-- Storage. Contact files are {owner}/{uuid}.ext. Library stays {owner}/library/{dossier}/…
-- ---------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'sca-imports',
  'sca-imports',
  false,
  52428800,
  ARRAY[
    'text/vcard',
    'text/x-vcard',
    'text/csv',
    'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS sca_imports_auth_select ON storage.objects;
CREATE POLICY sca_imports_auth_select
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'sca-imports'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS sca_imports_auth_insert ON storage.objects;
CREATE POLICY sca_imports_auth_insert
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'sca-imports'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS sca_imports_auth_update ON storage.objects;
CREATE POLICY sca_imports_auth_update
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'sca-imports'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'sca-imports'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS sca_imports_auth_delete ON storage.objects;
CREATE POLICY sca_imports_auth_delete
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'sca-imports'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS sca_files_auth_select ON storage.objects;
CREATE POLICY sca_files_auth_select
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (
    (storage.foldername(name))[2] IS NULL
    OR (
      (storage.foldername(name))[2] = 'library'
      AND (storage.foldername(name))[3] IN (
        SELECT d.id::text FROM public.sca_dossiers d WHERE d.owner_id = (SELECT auth.uid())
      )
    )
  )
);

DROP POLICY IF EXISTS sca_files_auth_insert ON storage.objects;
CREATE POLICY sca_files_auth_insert
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (
    (storage.foldername(name))[2] IS NULL
    OR (
      (storage.foldername(name))[2] = 'library'
      AND (storage.foldername(name))[3] IN (
        SELECT d.id::text FROM public.sca_dossiers d WHERE d.owner_id = (SELECT auth.uid())
      )
    )
  )
);

DROP POLICY IF EXISTS sca_files_auth_update ON storage.objects;
CREATE POLICY sca_files_auth_update
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (
    (storage.foldername(name))[2] IS NULL
    OR (storage.foldername(name))[2] = 'library'
  )
)
WITH CHECK (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (
    (storage.foldername(name))[2] IS NULL
    OR (
      (storage.foldername(name))[2] = 'library'
      AND (storage.foldername(name))[3] IN (
        SELECT d.id::text FROM public.sca_dossiers d WHERE d.owner_id = (SELECT auth.uid())
      )
    )
  )
);

DROP POLICY IF EXISTS sca_files_auth_delete ON storage.objects;
CREATE POLICY sca_files_auth_delete
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'sca-files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND (
    (storage.foldername(name))[2] IS NULL
    OR (storage.foldername(name))[2] = 'library'
  )
);

-- Google account tokens: ciphertext columns use the same AES-GCM payload as ai_providers.api_key_ciphertext.
ALTER TABLE public.sca_google_accounts
  ADD COLUMN access_token_ciphertext text,
  ADD COLUMN refresh_token_ciphertext text;

COMMENT ON COLUMN public.sca_google_accounts.access_token_ciphertext IS
  'AES-GCM payload from encryptSecret, same encoding as ai_providers.api_key_ciphertext. The client still writes access_token until the edge function owns Google sync.';
COMMENT ON COLUMN public.sca_google_accounts.refresh_token_ciphertext IS
  'AES-GCM payload from encryptSecret, same encoding as ai_providers.api_key_ciphertext.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_participants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_participants;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_messages;
  END IF;
END $$;
