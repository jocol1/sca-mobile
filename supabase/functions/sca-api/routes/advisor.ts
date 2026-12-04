import { SCA_FIELD_MAX } from "../../_shared/sca/constants.ts";
import {
  parseAdvisorId,
  parseAdvisorIds,
  parseAdvisorMode,
  readAdvisorAfterHappened,
  readAdvisorNotes,
  readAdvisorPlanBody,
  readAdvisorSteps,
  readCouncilAnalyses,
  requireAdvisor,
  SCA_ADVISOR_GOAL_MAX,
} from "../../_shared/sca/core/advisorCounsel.ts";
import { writeHistoryEntry } from "../../_shared/sca/core/review.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { advisorAiStatus, loadDossierForAdvisor } from "../server/advisorRoute.ts";
import {
  analyzeCouncil,
  analyzeWithAdvisor,
  suggestAdvisors,
  writeAdvisorAfter,
  writeAdvisorPlan,
  writeCouncilPlan,
} from "../server/advisorCounsel.ts";
import { deleteAdvisorPlan, listAdvisorPlans, parsePlanId, saveAdvisorPlan } from "../server/advisorPlanRepo.ts";
import { getScaDossier, parseDossierId, updateScaDossier } from "../server/dossierRepo.ts";
import { formatDateGMT7 } from "../server/dates.ts";
import { adminOf, clientOf, fail, type AppContext } from "./http.ts";

async function appendHistory(supabase: Parameters<typeof updateScaDossier>[0], userId: string, dossier: ScaDossier, line: string) {
  if (dossier.fields.length >= SCA_FIELD_MAX) {
    return { error: "Hồ sơ đã đủ trường, chưa ghi được mốc lịch sử." as const };
  }
  const updated = await updateScaDossier(supabase, userId, dossier.id, {
    sourceText: dossier.sourceText,
    fields: [
      ...dossier.fields,
      { key: "interaction", value: writeHistoryEntry(formatDateGMT7(new Date()), line), kind: "fact", excerpt: `qs-after:${Date.now()}` },
    ],
  });
  return { dossier: updated };
}

export function registerAdvisorRoutes(api: { get: Function; post: Function; delete: Function }) {
  api.post("/advisor/analyze", async (c: AppContext) => {
    let id: string;
    let advisorId: ReturnType<typeof parseAdvisorId>;
    try {
      const body = (await c.req.json()) as { id?: unknown; advisorId?: unknown };
      id = parseDossierId(body.id);
      advisorId = parseAdvisorId(body.advisorId);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const loaded = await loadDossierForAdvisor(clientOf(c), c.get("userId"), id, adminOf(c));
      if ("error" in loaded) return c.json({ error: loaded.error }, loaded.status);
      const steps = await analyzeWithAdvisor(loaded.admin, c.get("userId"), loaded.dossier, requireAdvisor(advisorId), loaded.libraryText);
      return c.json({ steps });
    } catch (err) {
      return fail(c, err, advisorAiStatus(err));
    }
  });

  api.post("/advisor/plan", async (c: AppContext) => {
    let input: { id: string; advisorId: ReturnType<typeof parseAdvisorId>; steps: ReturnType<typeof readAdvisorSteps>; notes: string[] };
    try {
      const body = (await c.req.json()) as { id?: unknown; advisorId?: unknown; steps?: unknown; notes?: unknown };
      input = {
        id: parseDossierId(body.id),
        advisorId: parseAdvisorId(body.advisorId),
        steps: readAdvisorSteps(body.steps),
        notes: readAdvisorNotes(body.notes),
      };
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const loaded = await loadDossierForAdvisor(clientOf(c), c.get("userId"), input.id, adminOf(c));
      if ("error" in loaded) return c.json({ error: loaded.error }, loaded.status);
      const plan = await writeAdvisorPlan(
        loaded.admin,
        c.get("userId"),
        loaded.dossier,
        requireAdvisor(input.advisorId),
        input.steps,
        input.notes,
        loaded.libraryText,
      );
      return c.json({ plan });
    } catch (err) {
      return fail(c, err, advisorAiStatus(err));
    }
  });

  api.post("/advisor/suggest", async (c: AppContext) => {
    let id: string;
    let goal: string;
    try {
      const body = (await c.req.json()) as { id?: unknown; goal?: unknown };
      id = parseDossierId(body.id);
      goal = typeof body.goal === "string" ? body.goal.trim().slice(0, SCA_ADVISOR_GOAL_MAX) : "";
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const loaded = await loadDossierForAdvisor(clientOf(c), c.get("userId"), id, adminOf(c));
      if ("error" in loaded) return c.json({ error: loaded.error }, loaded.status);
      const picks = await suggestAdvisors(loaded.admin, c.get("userId"), loaded.dossier, goal, loaded.libraryText);
      return c.json({ picks });
    } catch (err) {
      return fail(c, err, advisorAiStatus(err));
    }
  });

  api.post("/advisor/council", async (c: AppContext) => {
    let id: string;
    let advisorIds: ReturnType<typeof parseAdvisorIds>;
    try {
      const body = (await c.req.json()) as { id?: unknown; advisorIds?: unknown };
      id = parseDossierId(body.id);
      advisorIds = parseAdvisorIds(body.advisorIds);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const loaded = await loadDossierForAdvisor(clientOf(c), c.get("userId"), id, adminOf(c));
      if ("error" in loaded) return c.json({ error: loaded.error }, loaded.status);
      const analyses = await analyzeCouncil(loaded.admin, c.get("userId"), loaded.dossier, advisorIds.map(requireAdvisor), loaded.libraryText);
      return c.json({ analyses });
    } catch (err) {
      return fail(c, err, advisorAiStatus(err));
    }
  });

  api.post("/advisor/council/plan", async (c: AppContext) => {
    let id: string;
    let analyses: ReturnType<typeof readCouncilAnalyses>;
    try {
      const body = (await c.req.json()) as { id?: unknown; advisorIds?: unknown; analyses?: unknown };
      id = parseDossierId(body.id);
      const advisorIds = parseAdvisorIds(body.advisorIds);
      analyses = readCouncilAnalyses(body.analyses, advisorIds);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const loaded = await loadDossierForAdvisor(clientOf(c), c.get("userId"), id, adminOf(c));
      if ("error" in loaded) return c.json({ error: loaded.error }, loaded.status);
      const plan = await writeCouncilPlan(loaded.admin, c.get("userId"), loaded.dossier, analyses, loaded.libraryText);
      return c.json({ plan });
    } catch (err) {
      return fail(c, err, advisorAiStatus(err));
    }
  });

  api.post("/advisor/after", async (c: AppContext) => {
    let id: string;
    let advisorId: ReturnType<typeof parseAdvisorId>;
    let happened = "";
    let saveHistory = false;
    let historyLine = "";
    try {
      const body = (await c.req.json()) as { id?: unknown; advisorId?: unknown; happened?: unknown; saveHistory?: unknown; historyLine?: unknown };
      id = parseDossierId(body.id);
      advisorId = parseAdvisorId(body.advisorId);
      saveHistory = body.saveHistory === true;
      historyLine = typeof body.historyLine === "string" ? body.historyLine.trim().slice(0, 240) : "";
      if (!saveHistory || !historyLine) happened = readAdvisorAfterHappened(body.happened);
    } catch (err) {
      return fail(c, err, 400);
    }
    if (saveHistory && historyLine) {
      try {
        const client = clientOf(c);
        const dossier = await getScaDossier(client, c.get("userId"), id);
        if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
        const saved = await appendHistory(client, c.get("userId"), dossier, historyLine);
        return c.json(saved);
      } catch (err) {
        return fail(c, err, 500);
      }
    }
    try {
      const loaded = await loadDossierForAdvisor(clientOf(c), c.get("userId"), id, adminOf(c));
      if ("error" in loaded) return c.json({ error: loaded.error }, loaded.status);
      const after = await writeAdvisorAfter(loaded.admin, c.get("userId"), loaded.dossier, requireAdvisor(advisorId), happened, loaded.libraryText);
      return c.json({ after });
    } catch (err) {
      return fail(c, err, advisorAiStatus(err));
    }
  });

  api.get("/advisor/plans", async (c: AppContext) => {
    let id: string;
    try {
      id = parseDossierId(c.req.query("id"));
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      return c.json(await listAdvisorPlans(clientOf(c), c.get("userId"), id));
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/advisor/plans", async (c: AppContext) => {
    let input: Parameters<typeof saveAdvisorPlan>[2];
    try {
      const body = (await c.req.json()) as {
        id?: unknown;
        mode?: unknown;
        advisorId?: unknown;
        advisorIds?: unknown;
        steps?: unknown;
        notes?: unknown;
        plan?: unknown;
      };
      const plan = readAdvisorPlanBody(body.plan);
      if (!plan || !plan.summary) throw new Error("Chưa có bản tham mưu để lưu. Bấm \"Tạo bản tham mưu\" trước.");
      const mode = parseAdvisorMode(body.mode);
      input = {
        dossierId: parseDossierId(body.id),
        mode,
        advisorIds: mode === "council" ? parseAdvisorIds(body.advisorIds) : [parseAdvisorId(body.advisorId ?? (Array.isArray(body.advisorIds) ? body.advisorIds[0] : undefined))],
        steps: readAdvisorSteps(body.steps),
        notes: readAdvisorNotes(body.notes),
        plan,
      };
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const client = clientOf(c);
      const dossier = await getScaDossier(client, c.get("userId"), input.dossierId);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      const saved = await saveAdvisorPlan(client, c.get("userId"), input);
      return c.json({ plan: saved });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.delete("/advisor/plans", async (c: AppContext) => {
    let planId: string;
    try {
      planId = parsePlanId(c.req.query("planId"));
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      await deleteAdvisorPlan(clientOf(c), c.get("userId"), planId);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 500);
    }
  });
}
