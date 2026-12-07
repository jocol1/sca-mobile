-- Supabase grants EXECUTE on new public functions to anon directly, so REVOKE ... FROM PUBLIC leaves it.
-- These lookups already return nothing without a signed-in user; take anon off as a second guard.
REVOKE EXECUTE ON FUNCTION public.sca_user_ids_by_contacts(text[], text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.sca_user_ids_by_phones(text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.sca_user_id_by_phone(text) FROM anon;
