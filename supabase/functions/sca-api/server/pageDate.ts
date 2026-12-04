import { isPublicHttpUrl } from "../../_shared/sca/core/librarySummary.ts";
import { pageDateFromHtml, pageTitleFromHtml } from "../../_shared/sca/core/pageDate.ts";

const MAX_HOPS = 4;
const MAX_BYTES = 500_000;

/**
 * Opens a public page and returns its HTML. Redirects are followed by hand, a few hops, and every hop must again be a
 * public address — a redirect to an internal host is never fetched. Anything that goes wrong (blocked, slow, not HTML)
 * is simply null: what is read from a page is a convenience, never a reason to fail a save.
 */
async function fetchPageHtml(url: string): Promise<string | null> {
  let current = url;
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    if (!isPublicHttpUrl(current)) return null;
    const response = await fetch(current, {
      redirect: "manual",
      headers: { Accept: "text/html,application/xhtml+xml;q=0.9", "User-Agent": "Mozilla/5.0 (compatible; SmartContactLibrary/1)" },
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (!response) return null;
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return null;
      try {
        current = new URL(location, current).toString();
      } catch {
        return null;
      }
      continue;
    }
    if (!response.ok) return null;
    if (!(response.headers.get("content-type") ?? "").includes("html")) return null;
    return (await response.text().catch(() => "")).slice(0, MAX_BYTES);
  }
  return null;
}

/** The article's publication date and title (see core/pageDate); each null when the page does not say. */
export async function fetchPageInfo(url: string): Promise<{ date: string | null; title: string | null }> {
  const html = await fetchPageHtml(url);
  if (!html) return { date: null, title: null };
  return { date: pageDateFromHtml(html), title: pageTitleFromHtml(html) };
}

export async function fetchPageDate(url: string): Promise<string | null> {
  return (await fetchPageInfo(url)).date;
}
