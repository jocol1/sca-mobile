import { getScaDossier, parseDossierId } from "../server/dossierRepo.ts";
import { writeRelationComment } from "../server/relationTrend.ts";
import { adminOf, aiFail, clientOf, fail, type AppContext } from "./http.ts";

export function registerRelationTrendRoutes(api: { post: Function }) {
  api.post("/relation-trend", async (c: AppContext) => {
    let id: string;
    try {
      id = parseDossierId(((await c.req.json()) as { id?: unknown }).id);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const dossier = await getScaDossier(clientOf(c), c.get("userId"), id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      return c.json({ comment: await writeRelationComment(admin, c.get("userId"), dossier) });
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
