export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
/** Web OAuth client — must match Supabase Auth → Google provider client ID. */
export const GOOGLE_OAUTH_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ??
  "36491268427-jc3k2darhhc1tit2v7gv6r356vm94a5k.apps.googleusercontent.com";
