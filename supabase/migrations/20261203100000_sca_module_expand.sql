-- Expand standalone SCA meetings + messages (still independent of CRM).

ALTER TABLE public.sca_meetings
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'planned';

ALTER TABLE public.sca_meetings
  DROP CONSTRAINT IF EXISTS sca_meetings_status_check;

ALTER TABLE public.sca_meetings
  ADD CONSTRAINT sca_meetings_status_check
  CHECK (status IN ('planned', 'done', 'cancelled'));

ALTER TABLE public.sca_meetings
  ADD COLUMN IF NOT EXISTS all_day boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS sca_meetings_owner_status_starts_idx
  ON public.sca_meetings (owner_id, status, starts_at);

ALTER TABLE public.sca_threads
  ADD COLUMN IF NOT EXISTS last_body text NOT NULL DEFAULT '';

ALTER TABLE public.sca_threads
  ADD COLUMN IF NOT EXISTS last_at timestamptz;

ALTER TABLE public.sca_messages
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'out';

ALTER TABLE public.sca_messages
  DROP CONSTRAINT IF EXISTS sca_messages_direction_check;

ALTER TABLE public.sca_messages
  ADD CONSTRAINT sca_messages_direction_check
  CHECK (direction IN ('out', 'in'));

CREATE OR REPLACE FUNCTION public.sca_touch_thread_on_message()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.sca_threads
  SET
    updated_at = now(),
    last_at = NEW.created_at,
    last_body = left(NEW.body, 280)
  WHERE id = NEW.thread_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sca_messages_touch_thread ON public.sca_messages;
CREATE TRIGGER sca_messages_touch_thread
  AFTER INSERT ON public.sca_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.sca_touch_thread_on_message();
