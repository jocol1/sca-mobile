import { isAiLang, keysToTranslate } from "../../_shared/sca/i18n/core.ts";
import { scaSourceCatalog } from "../server/i18nCatalog.ts";
import { listUiTranslations } from "../server/i18nRepo.ts";
import { translateNextBatch } from "../server/i18nTranslate.ts";
import { adminOf, aiFail, clientOf, fail, type AppContext } from "./http.ts";

export function registerI18nRoutes(api: { get: Function; post: Function }) {
  api.get("/i18n", async (c: AppContext) => {
    const lang = c.req.query("lang");
    if (!isAiLang(lang)) return c.json({ error: "Ngôn ngữ không hợp lệ." }, 400);
    try {
      const stored = await listUiTranslations(clientOf(c), lang);
      const saved = new Map(stored.rows.map((row) => [row.id, row.hash]));
      const remaining = stored.available ? keysToTranslate(scaSourceCatalog(), saved).length : 0;
      const translations = Object.fromEntries(stored.rows.map((row) => [row.id, row.text]));
      return c.json({ translations, remaining, available: stored.available });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/i18n", async (c: AppContext) => {
    let lang: unknown;
    try {
      lang = ((await c.req.json()) as { lang?: unknown }).lang;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    if (!isAiLang(lang)) return c.json({ error: "Ngôn ngữ không hợp lệ." }, 400);
    const admin = adminOf(c);
    if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
    try {
      return c.json(await translateNextBatch(admin, c.get("userId"), lang));
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
