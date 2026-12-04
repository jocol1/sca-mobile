/**
 * Hooks and client libs are copied from the web, so they still name web URLs.
 * `/api/sca/x` → sca-api `x`; `/api/smart-contact-ai/x` → sca-api `sai/x`.
 */
export function scaApiPath(url: string): string {
  if (url.startsWith("/api/sca/")) return url.slice("/api/sca/".length);
  if (url.startsWith("/api/smart-contact-ai/")) return `sai/${url.slice("/api/smart-contact-ai/".length)}`;
  return url.replace(/^\//, "");
}
