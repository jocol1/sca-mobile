/**
 * Google sends the OAuth `code` here with a plain GET (no JWT). We only hand it back to the app;
 * the app then POSTs it with its own session to `/sai/integrations/google/callback`.
 * `state` carries the app's return URL; only the app scheme, Expo Go and localhost are allowed.
 */
export function isAllowedGoogleReturn(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const target = new URL(raw);
    if (target.protocol === "sca:" || target.protocol === "exp:") return true;
    if (target.protocol !== "http:" && target.protocol !== "https:") return false;
    return target.hostname === "localhost" || target.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function googleBounceTarget(requestUrl: string): string | null {
  const url = new URL(requestUrl);
  const state = url.searchParams.get("state");
  if (!isAllowedGoogleReturn(state)) return null;
  const target = new URL(state!);
  for (const key of ["code", "error"]) {
    const value = url.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }
  return target.toString();
}
