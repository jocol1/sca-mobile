-- 1) Security: "GRANT UPDATE ON profiles TO authenticated" let any user change their own role (become admin),
--    clear disabled_at (unblock themselves) or set someone else's phone/email (pose as them in chat).
--    Nothing in the app writes profiles directly; admin writes go through service-role functions.
REVOKE UPDATE ON public.profiles FROM authenticated;

-- 2) An account's phone numbers, each proven by an OTP sent to it. One number belongs to one account.
--    Written only by sca-api (service role) after it checks the OTP on Supabase Auth.
CREATE TABLE public.sca_user_phones (
  phone text PRIMARY KEY CHECK (phone = public.sca_norm_phone(phone) AND length(phone) >= 8),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sca_user_phones_user_idx ON public.sca_user_phones (user_id);
CREATE UNIQUE INDEX sca_user_phones_one_primary ON public.sca_user_phones (user_id) WHERE is_primary;

ALTER TABLE public.sca_user_phones ENABLE ROW LEVEL SECURITY;

CREATE POLICY sca_user_phones_select_own ON public.sca_user_phones
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.sca_user_phones FROM anon, authenticated;
GRANT SELECT ON public.sca_user_phones TO authenticated;
GRANT ALL ON public.sca_user_phones TO service_role;

-- Phone sign-ups already proved their number at login.
INSERT INTO public.sca_user_phones (phone, user_id, is_primary, verified_at)
SELECT public.sca_norm_phone(u.phone), u.id, true, u.phone_confirmed_at
FROM auth.users u
WHERE COALESCE(u.phone, '') <> ''
  AND u.phone_confirmed_at IS NOT NULL
  AND length(public.sca_norm_phone(u.phone)) >= 8
ON CONFLICT (phone) DO NOTHING;

-- 3) Chat matching uses only verified numbers (all of an account's numbers) and confirmed emails.
--    profiles.phone / profiles.email are no longer trusted.
CREATE OR REPLACE FUNCTION public.sca_user_ids_by_contacts(phones text[], emails text[])
RETURNS TABLE(kind text, match_key text, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT (SELECT auth.uid()) AS id
  ),
  wanted_phones AS (
    SELECT DISTINCT public.sca_norm_phone(x) AS k
    FROM unnest(COALESCE(phones, ARRAY[]::text[])) AS x
    WHERE length(public.sca_norm_phone(x)) >= 8
  ),
  wanted_emails AS (
    SELECT DISTINCT lower(btrim(x)) AS k
    FROM unnest(COALESCE(emails, ARRAY[]::text[])) AS x
    WHERE position('@' IN btrim(x)) > 1
  ),
  open_accounts AS (
    SELECT u.id, u.phone, u.phone_confirmed_at, u.email, u.email_confirmed_at
    FROM auth.users u
    JOIN public.profiles p ON p.id = u.id
    CROSS JOIN me
    WHERE me.id IS NOT NULL
      AND p.disabled_at IS NULL
      AND u.id IS DISTINCT FROM me.id
  ),
  account_phones AS (
    SELECT up.phone AS k, up.user_id AS id, 0 AS rank
    FROM public.sca_user_phones up
    JOIN open_accounts a ON a.id = up.user_id
    UNION ALL
    SELECT public.sca_norm_phone(a.phone), a.id, 1
    FROM open_accounts a
    WHERE COALESCE(a.phone, '') <> '' AND a.phone_confirmed_at IS NOT NULL
  ),
  account_emails AS (
    SELECT lower(btrim(a.email)) AS k, a.id
    FROM open_accounts a
    WHERE COALESCE(a.email, '') <> '' AND a.email_confirmed_at IS NOT NULL
  )
  SELECT * FROM (
    SELECT DISTINCT ON (w.k) 'phone'::text, w.k, ap.id
    FROM wanted_phones w
    JOIN account_phones ap ON ap.k = w.k
    ORDER BY w.k, ap.rank
  ) by_phone
  UNION ALL
  SELECT * FROM (
    SELECT DISTINCT ON (w.k) 'email'::text, w.k, ae.id
    FROM wanted_emails w
    JOIN account_emails ae ON ae.k = w.k
    ORDER BY w.k
  ) by_email;
$$;

REVOKE ALL ON FUNCTION public.sca_user_ids_by_contacts(text[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sca_user_ids_by_contacts(text[], text[]) TO authenticated, service_role;
