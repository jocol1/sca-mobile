import { MENTION_SPLIT_MAX } from "../../_shared/sca/core/mentionSplit.ts";
import { splitMentions } from "../server/mentionSplit.ts";
import { adminOf, aiFail, fail, type AppContext } from "./http.ts";

export function registerMentionSplitRoutes(api: { post: Function }) {
  api.post("/mention-split", async (c: AppContext) => {
    let texts: string[];
    try {
      const body = (await c.req.json()) as { texts?: unknown };
      texts = (Array.isArray(body.texts) ? body.texts : [])
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 600))
        .filter(Boolean)
        .slice(0, MENTION_SPLIT_MAX);
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    if (texts.length === 0) return c.json({ items: [] });
    try {
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      const parts = await splitMentions(admin, c.get("userId"), texts);
      const unique = [...new Set(texts.map((text) => text.replace(/\s+/g, " ").trim()))];
      return c.json({ items: unique.map((text, index) => ({ text, ...parts[index]! })) });
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
