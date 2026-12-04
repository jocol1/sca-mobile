import { mergeSearches, searchTerms, sourceHitKey } from "../../_shared/sca/core/search.ts";
import { searchSources } from "../server/searchSources.ts";
import { clientOf, fail, type AppContext } from "./http.ts";

const KEYWORDS_MAX = 4;

export function registerSearchRoutes(api: { post: Function }) {
  api.post("/search", async (c: AppContext) => {
    let queries: string[];
    try {
      const body = (await c.req.json()) as { query?: unknown; keywords?: unknown };
      const query = typeof body.query === "string" ? body.query.trim() : "";
      if (!query || query.length > 200) throw new Error("Nhập từ cần tìm (dưới 200 ký tự).");
      const keywords = (Array.isArray(body.keywords) ? body.keywords : [])
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, KEYWORDS_MAX);
      queries = [...new Set([query, ...keywords])];
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const found = await Promise.all(queries.map((query) => searchSources(clientOf(c), searchTerms(query))));
      const merged = mergeSearches(
        found.map((result) => ({ items: result.hits, exact: result.exact })),
        sourceHitKey,
      );
      return c.json({ hits: merged.items, exact: merged.exact });
    } catch (err) {
      return fail(c, err, 502);
    }
  });
}
