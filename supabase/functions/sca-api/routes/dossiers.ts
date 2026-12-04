import type { Context } from "https://esm.sh/hono@4.6.15";
import type { ContentfulStatusCode } from "https://esm.sh/hono@4.6.15/utils/http-status";
import { applyProposals, parseAnalyzeExtra, parseAnalyzeItemIds, readStoredAnalysis } from "../../_shared/sca/core/analyze.ts";
import { CONTACTS_IMPORT_BATCH } from "../../_shared/sca/core/contactsTransfer.ts";
import { z } from "npm:zod@4.4.3";
import { deleteDossiers, parseDeleteIds } from "../server/deleteDossiers.ts";
import { demoteDossierToSource, parseDemoteIds } from "../server/demoteToSource.ts";
import {
  getScaAnalysis,
  getScaDossier,
  insertScaDossier,
  listScaDossiers,
  parseDossierId,
  parseSaveInput,
  saveScaAnalysis,
  saveScaFieldsAndAnalysis,
  setScaDossierFavorite,
  setScaDossierPinned,
  updateScaDossier,
} from "../server/dossierRepo.ts";
import { analyzeDossier } from "../server/analyzeDossier.ts";
import { importContacts } from "../server/importContacts.ts";
import { libraryPromptForDossier } from "../server/libraryRepo.ts";
import { parsePromoteAssignee, parsePromoteContacts, promoteDirectoryContacts } from "../server/promoteFromDirectory.ts";
import { scaErrorMessage, scaHttpStatus } from "../app.ts";

type AppContext = Context<{ Variables: { userId: string; supabase: unknown; admin: unknown } }>;

function clientOf(c: AppContext) {
  return c.get("supabase") as Parameters<typeof listScaDossiers>[0];
}

function fail(c: AppContext, err: unknown, status: ContentfulStatusCode) {
  return c.json({ error: scaErrorMessage(err) }, status);
}

const decisionSchema = z.object({
  accept: z.array(z.object({ id: z.string().min(1).max(64), value: z.string().max(1000).optional() })).max(50).default([]),
  reject: z.array(z.string().min(1).max(64)).max(50).default([]),
});

function adminOf(c: AppContext) {
  return c.get("admin") as Parameters<typeof analyzeDossier>[0];
}

function aiStatus(err: unknown): 502 | 503 {
  const message = err instanceof Error ? err.message : "";
  if (err instanceof Error && (err.name === "ScaNotConfiguredError" || /SCA_SECRET_ENC_KEY|AI_KEY_SECRET/.test(message))) return 503;
  return 502;
}

export function registerDossierRoutes(api: { post: Function; get: Function; patch: Function; put: Function }) {
  api.get("/dossiers", async (c: AppContext) => {
    try {
      const dossiers = await listScaDossiers(clientOf(c), c.get("userId"));
      return c.json({ dossiers });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers", async (c: AppContext) => {
    try {
      const input = parseSaveInput(await c.req.json());
      const dossier = await insertScaDossier(clientOf(c), c.get("userId"), input);
      return c.json({ dossier }, 201);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      return fail(c, err, message.startsWith("Không lưu") ? 500 : 400);
    }
  });

  api.patch("/dossiers", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { id?: unknown };
      const id = parseDossierId(body.id);
      const input = parseSaveInput(body);
      const dossier = await updateScaDossier(clientOf(c), c.get("userId"), id, input);
      return c.json({ dossier });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      return fail(c, err, message.startsWith("Không lưu") ? 500 : 400);
    }
  });

  api.post("/dossiers/favorite", async (c: AppContext) => {
    let id: string;
    let favorite: boolean;
    try {
      const body = (await c.req.json()) as { id?: unknown; favorite?: unknown };
      id = parseDossierId(body.id);
      if (typeof body.favorite !== "boolean") throw new Error("Thiếu trạng thái yêu thích.");
      favorite = body.favorite;
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      await setScaDossierFavorite(clientOf(c), c.get("userId"), id, favorite);
      return c.json({ id, favorite });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers/pin", async (c: AppContext) => {
    let id: string;
    let pinned: boolean;
    try {
      const body = (await c.req.json()) as { id?: unknown; pinned?: unknown };
      id = parseDossierId(body.id);
      if (typeof body.pinned !== "boolean") throw new Error("Thiếu trạng thái ghim.");
      pinned = body.pinned;
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      await setScaDossierPinned(clientOf(c), c.get("userId"), id, pinned);
      return c.json({ id, pinned });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers/delete", async (c: AppContext) => {
    let ids: string[];
    try {
      ids = parseDeleteIds(await c.req.json());
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      return c.json({ deleted: await deleteDossiers(clientOf(c), c.get("userId"), ids) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers/demote", async (c: AppContext) => {
    try {
      const ids = parseDemoteIds(await c.req.json());
      if (ids.length === 1) {
        const dossier = await demoteDossierToSource(clientOf(c), c.get("userId"), ids[0]!);
        return c.json({ dossier });
      }
      for (const id of ids) await demoteDossierToSource(clientOf(c), c.get("userId"), id);
      return c.json({ ok: ids.length });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      return fail(c, err, message.startsWith("Không") ? 500 : 400);
    }
  });

  api.post("/dossiers/import", async (c: AppContext) => {
    let contacts: unknown[];
    try {
      const body = (await c.req.json()) as { contacts?: unknown };
      if (!Array.isArray(body.contacts) || body.contacts.length === 0) throw new Error("Không có hồ sơ nào để nhập.");
      contacts = body.contacts.slice(0, CONTACTS_IMPORT_BATCH * 2);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      return c.json(await importContacts(clientOf(c), c.get("userId"), contacts));
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers/proposals", async (c: AppContext) => {
    let id: string;
    let decision: z.infer<typeof decisionSchema>;
    try {
      const body = (await c.req.json()) as { id?: unknown };
      id = parseDossierId(body.id);
      const parsed = decisionSchema.safeParse(body);
      if (!parsed.success) throw new Error("Lựa chọn đề xuất chưa hợp lệ.");
      decision = parsed.data;
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const client = clientOf(c);
      const ownerId = c.get("userId");
      const dossier = await getScaDossier(client, ownerId, id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      const { analysis } = await getScaAnalysis(client, ownerId, id);
      if (!analysis) return c.json({ error: "Hồ sơ chưa có phân tích AI." }, 409);
      const next = applyProposals(dossier.fields, analysis, decision);
      const saved = await saveScaFieldsAndAnalysis(client, ownerId, dossier, next.fields, next.analysis);
      return c.json({ dossier: saved, analysis: next.analysis, added: next.added });
    } catch (err) {
      return fail(c, err, scaHttpStatus(err) === 503 ? 503 : 500);
    }
  });

  api.get("/dossiers/analyze", async (c: AppContext) => {
    let id: string;
    try {
      id = parseDossierId(c.req.query("id"));
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      return c.json(await getScaAnalysis(clientOf(c), c.get("userId"), id));
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers/analyze", async (c: AppContext) => {
    let id: string;
    let extra: string;
    let itemIds: string[] | undefined;
    let preview = false;
    try {
      const body = (await c.req.json()) as { id?: unknown; extra?: unknown; itemIds?: unknown; preview?: unknown };
      id = parseDossierId(body.id);
      extra = parseAnalyzeExtra(body.extra);
      itemIds = parseAnalyzeItemIds(body.itemIds);
      preview = body.preview === true;
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const client = clientOf(c);
      const ownerId = c.get("userId");
      const dossier = await getScaDossier(client, ownerId, id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      const documentsOnly = Boolean(itemIds?.length);
      const libraryText = await libraryPromptForDossier(client, ownerId, id, itemIds, documentsOnly);
      if (documentsOnly && !libraryText) {
        return c.json({ error: "Chưa có nội dung để phân tích: tài liệu đã chọn chưa có tóm tắt hoặc ghi chú." }, 422);
      }
      const analysis = await analyzeDossier(admin, ownerId, dossier, extra, libraryText, documentsOnly);
      if (!preview) await saveScaAnalysis(client, ownerId, id, analysis);
      return c.json({ analysis, available: true });
    } catch (err) {
      return fail(c, err, aiStatus(err));
    }
  });

  api.put("/dossiers/analyze", async (c: AppContext) => {
    let id: string;
    let analysis: ReturnType<typeof readStoredAnalysis>;
    let accept: string[] | null = null;
    try {
      const body = (await c.req.json()) as { id?: unknown; analysis?: unknown; accept?: unknown };
      id = parseDossierId(body.id);
      analysis = readStoredAnalysis(body.analysis);
      if (!analysis) throw new Error("Kết quả phân tích chưa hợp lệ.");
      if (Array.isArray(body.accept)) accept = body.accept.filter((item): item is string => typeof item === "string").slice(0, 60);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const client = clientOf(c);
      const ownerId = c.get("userId");
      const dossier = await getScaDossier(client, ownerId, id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      if (!accept) {
        await saveScaAnalysis(client, ownerId, id, analysis);
        return c.json({ analysis, available: true });
      }
      const ticked = new Set(accept);
      const next = applyProposals(dossier.fields, analysis, {
        accept: analysis.proposals.filter((proposal) => ticked.has(proposal.id)).map((proposal) => ({ id: proposal.id })),
        reject: analysis.proposals.filter((proposal) => !ticked.has(proposal.id)).map((proposal) => proposal.id),
      });
      const saved = await saveScaFieldsAndAnalysis(client, ownerId, dossier, next.fields, next.analysis);
      return c.json({ analysis: next.analysis, available: true, dossier: saved, added: next.added });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/dossiers/promote", async (c: AppContext) => {
    try {
      const body = await c.req.json();
      const keys = parsePromoteContacts(body);
      const result = await promoteDirectoryContacts(clientOf(c), c.get("userId"), keys, { assignedTo: parsePromoteAssignee(body) });
      return c.json(
        {
          dossiers: result.dossiers.map((item) => ({ id: item.id })),
          created: result.created,
          reused: result.reused,
          failed: result.failed,
          results: result.results,
        },
        result.created > 0 ? 201 : 200,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      return fail(c, err, message.startsWith("Không") ? 500 : 400);
    }
  });
}
