-- Chat peers: a saved Smart Contact can be messaged when its phone OR email belongs to an app account.
-- Phone sign-ups keep their number only in auth.users.phone (profiles.phone is empty), and email lives in
-- profiles.email or auth.users.email, so match against both. Returns only ids of the numbers/emails asked for.
CREATE OR REPLACE FUNCTION public.sca_user_ids_by_contacts(phones text[], emails text[])
RETURNS TABLE(kind text, match_key text, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH wanted_phones AS (
    SELECT DISTINCT public.sca_norm_phone(x) AS k
    FROM unnest(COALESCE(phones, ARRAY[]::text[])) AS x
    WHERE public.sca_norm_phone(x) IS NOT NULL AND length(public.sca_norm_phone(x)) >= 8
  ),
  wanted_emails AS (
    SELECT DISTINCT lower(btrim(x)) AS k
    FROM unnest(COALESCE(emails, ARRAY[]::text[])) AS x
    WHERE position('@' IN btrim(x)) > 1
  ),
  people AS (
    SELECT
      p.id,
      public.sca_norm_phone(p.phone) AS profile_phone,
      public.sca_norm_phone(u.phone) AS auth_phone,
      lower(btrim(NULLIF(p.email, ''))) AS profile_email,
      lower(btrim(NULLIF(u.email, ''))) AS auth_email
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p.disabled_at IS NULL
      AND p.id IS DISTINCT FROM (SELECT auth.uid())
  )
  SELECT DISTINCT ON (w.k) 'phone'::text, w.k, pe.id
  FROM wanted_phones w
  JOIN people pe ON w.k IN (pe.profile_phone, pe.auth_phone)
  UNION ALL
  SELECT DISTINCT ON (w.k) 'email'::text, w.k, pe.id
  FROM wanted_emails w
  JOIN people pe ON w.k IN (pe.profile_email, pe.auth_email);
$$;

REVOKE ALL ON FUNCTION public.sca_user_ids_by_contacts(text[], text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sca_user_ids_by_contacts(text[], text[]) TO authenticated, service_role;
