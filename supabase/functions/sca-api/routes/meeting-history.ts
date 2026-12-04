import { logMeetingHistory, parseMeetingHistoryInput } from "../server/logMeetingHistory.ts";
import { clientOf, fail, type AppContext } from "./http.ts";

export function registerMeetingHistoryRoutes(api: { post: Function }) {
  api.post("/meeting-history", async (c: AppContext) => {
    try {
      const input = parseMeetingHistoryInput(await c.req.json());
      await logMeetingHistory(clientOf(c), c.get("userId"), input);
      return c.json({ ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      return fail(c, err, message.startsWith("Thiếu") || message.includes("chưa hợp lệ") ? 400 : 500);
    }
  });
}
