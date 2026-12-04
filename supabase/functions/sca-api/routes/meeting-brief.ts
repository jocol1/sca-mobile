import { advisorById, isAdvisorId } from "../../_shared/sca/core/advisors.ts";
import { getScaAnalysis, getScaDossier, parseDossierId } from "../server/dossierRepo.ts";
import { libraryPromptForDossier } from "../server/libraryRepo.ts";
import { writeMeetingBrief } from "../server/meetingBrief.ts";
import { adminOf, aiFail, clientOf, fail, type AppContext } from "./http.ts";

const CLIP = 200;

function clip(value: unknown, max = CLIP): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function registerMeetingBriefRoutes(api: { post: Function }) {
  api.post("/meeting-brief", async (c: AppContext) => {
    let id: string;
    let title: string;
    let when: string;
    let location: string;
    let advisorId: string | undefined;
    try {
      const body = (await c.req.json()) as { id?: unknown; title?: unknown; when?: unknown; location?: unknown; advisorId?: unknown };
      id = parseDossierId(body.id);
      title = clip(body.title);
      when = clip(body.when, 80);
      location = clip(body.location);
      advisorId = typeof body.advisorId === "string" && isAdvisorId(body.advisorId) ? body.advisorId : undefined;
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const client = clientOf(c);
      const userId = c.get("userId");
      const dossier = await getScaDossier(client, userId, id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      const stored = await getScaAnalysis(client, userId, id);
      const libraryText = await libraryPromptForDossier(client, userId, id);
      const advisor = advisorId ? advisorById(advisorId) : undefined;
      const brief = await writeMeetingBrief(admin, userId, dossier, { title, when, location }, stored.analysis, libraryText, advisor);
      return c.json({ brief });
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
