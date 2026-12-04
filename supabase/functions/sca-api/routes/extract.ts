import { assertSourceText, extractScaFields, parseExistingFields } from "../server/extractDraft.ts";
import { adminOf, aiFail, fail, type AppContext } from "./http.ts";

export function registerExtractRoutes(api: { post: Function }) {
  api.post("/extract", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { text?: unknown; existing?: unknown };
      const sourceText = assertSourceText(body.text);
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 500);
      const fields = await extractScaFields(admin, c.get("userId"), sourceText, parseExistingFields(body.existing));
      return c.json({ fields });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (err instanceof Error && (err.name === "ScaNotConfiguredError" || /SCA_SECRET_ENC_KEY|AI_KEY_SECRET/.test(message))) {
        return aiFail(c, err);
      }
      return fail(c, err, message.startsWith("Dán") || message.startsWith("Đoạn") ? 400 : 502);
    }
  });
}
