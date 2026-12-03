export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
/** Web OAuth client — same Google Cloud project as Supabase Google login. */
export const GOOGLE_OAUTH_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ??
  "296604259423-1c3k4rce77hl4at2n1khn0cteksc5enn.apps.googleusercontent.com";
