import { SCA_FOLLOW_UP_STATUSES, type ScaFollowUpStatus } from "../../_shared/sca/vendor/scaStages.ts";
import { withContactNames } from "../server/contactNames.ts";
import { getDashboardStats, getStaleContacts, listBirthdaysThisMonth } from "../server/dashboardRepo.ts";
import { assertExternalMutable, createExternalContact, deleteExternalContact, listContactFiles, updateExternalContact } from "../server/contactRepo.ts";
import { importContactsDirect } from "../server/directImport.ts";
import { getDirectoryRow, listDirectory } from "../server/directoryRepo.ts";
import { findDuplicates, ignoreDuplicate, listDuplicates } from "../server/duplicateRepo.ts";
import { createFollowUp, listFollowUps, patchFollowUp } from "../server/followUpRepo.ts";
import { addGroupMembers, createContactGroup, deleteContactGroup, listContactGroups, updateContactGroup } from "../server/groupRepo.ts";
import { buildGoogleAuthUrl, connectGoogleCode, disconnectGoogle, listGoogleConnections, syncGoogleContacts } from "../server/googleSync.ts";
import { createInteraction, isInteractionKind, listInteractions, listRecentInteractions } from "../server/interactionRepo.ts";
import { decodeRef, parseDateScopeParam,
  parseHasSocialParam,
  parseIsoDateParam,
  parseOptionalFlagParam,
  parseSortByParam,
  parseSortDirParam,
  parseSourceOriginParam,
  parseSourceParam,
  parseVisibilityParam,
  parseYmdParam,
} from "../server/parseParams.ts";
import { listSmartProfiles } from "../server/smartProfileRepo.ts";
import { createNote, deleteNote, listNotes, updateNote } from "../server/noteRepo.ts";
import { listRelations } from "../server/relationRepo.ts";
import { getScaSettings, saveScaSettings } from "../server/settingsRepo.ts";
import { isAllowedGoogleReturn } from "../googleBounce.ts";
import { adminOf, clientOf, fail, type AppContext } from "./http.ts";

export function registerSaiRoutes(api: { get: Function; post: Function; patch: Function; delete: Function }) {
  api.get("/sai/directory", async (c: AppContext) => {
    try {
      const q = c.req.query();
      const result = await listDirectory(clientOf(c), {
        search: q.search ?? "",
        tag: q.tag,
        company: q.company,
        matchCompanyMembership: true,
        department: q.department,
        source: parseSourceParam(q.source) ?? undefined,
        sourceOrigin: parseSourceOriginParam(q.sourceOrigin),
        visibility: parseVisibilityParam(q.visibility) ?? undefined,
        hasEmail: parseOptionalFlagParam(q.hasEmail ?? null),
        hasPhone: parseOptionalFlagParam(q.hasPhone ?? null),
        isImportant: q.isImportant === "1" ? true : undefined,
        groupId: q.groupId,
        city: q.city,
        gender: q.gender,
        nationality: q.nationality,
        area: q.area,
        hasSocial: parseHasSocialParam(q.hasSocial),
        sector: q.sector,
        includeArchived: q.archived === "1" ? true : undefined,
        sortBy: parseSortByParam(q.sortBy),
        sortDir: parseSortDirParam(q.sortDir),
        updatedSince: parseIsoDateParam(q.updatedSince),
        birthdayScope: parseDateScopeParam(q.birthday),
        followUpScope: parseDateScopeParam(q.followUp),
        scopeDate: parseYmdParam(q.date),
        stale: q.stale === "1" ? true : undefined,
        countExact: q.count === "0" ? false : undefined,
        limit: Number(q.limit ?? 40),
        offset: Number(q.offset ?? 0),
      }, adminOf(c));
      return c.json(result);
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/sai/dashboard", async (c: AppContext) => {
    try {
      const client = clientOf(c);
      const [stats, stale, followUps, birthdays] = await Promise.all([
        getDashboardStats(client),
        getStaleContacts(client, 90),
        listFollowUps(client, { status: "pending" }),
        listBirthdaysThisMonth(client),
      ]);
      return c.json({ stats, stale, followUps, birthdays });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/sai/groups", async (c: AppContext) => {
    try {
      return c.json({ items: await listContactGroups(clientOf(c), c.get("userId")) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/sai/groups", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { name?: string; color?: string | null; kind?: "manual" | "smart"; rules?: unknown };
      const group = await createContactGroup(clientOf(c), c.get("userId"), {
        name: body.name ?? "",
        color: body.color,
        kind: body.kind,
        rules: Array.isArray(body.rules) ? body.rules : undefined,
      });
      return c.json({ group });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/follow-ups", async (c: AppContext) => {
    const statusRaw = c.req.query("status") ?? "";
    const status = (SCA_FOLLOW_UP_STATUSES as readonly string[]).includes(statusRaw) ? (statusRaw as ScaFollowUpStatus) : undefined;
    const source = parseSourceParam(c.req.query("source")) ?? undefined;
    const sourceRef = c.req.query("ref") ?? undefined;
    try {
      const items = await listFollowUps(clientOf(c), { status, source, sourceRef });
      return c.json({ items: await withContactNames(clientOf(c), items) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/sai/follow-ups", async (c: AppContext) => {
    let body: { source?: string; source_ref?: string; due_at?: string; note?: string };
    try {
      body = (await c.req.json()) as typeof body;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    const source = parseSourceParam(body.source);
    if (!source || !body.source_ref || !body.due_at) return c.json({ error: "Thiếu source/ref/due_at" }, 400);
    try {
      return c.json(await createFollowUp(clientOf(c), c.get("userId"), {
        source,
        sourceRef: body.source_ref,
        dueAt: body.due_at,
        note: body.note,
      }));
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.patch("/sai/follow-ups", async (c: AppContext) => {
    let body: { id?: string; status?: string; due_at?: string; note?: string | null };
    try {
      body = (await c.req.json()) as typeof body;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    if (!body.id) return c.json({ error: "Thiếu id" }, 400);
    try {
      await patchFollowUp(clientOf(c), c.get("userId"), body.id, { status: body.status, dueAt: body.due_at, note: body.note });
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/interactions", async (c: AppContext) => {
    const source = parseSourceParam(c.req.query("source"));
    const sourceRef = c.req.query("ref") ?? "";
    if (!source && !sourceRef) {
      const kind = c.req.query("kind") ?? "";
      try {
        const items = await listRecentInteractions(clientOf(c), { kind: isInteractionKind(kind) ? kind : undefined });
        return c.json({ items: await withContactNames(clientOf(c), items) });
      } catch (err) {
        return fail(c, err, 500);
      }
    }
    if (!source || !sourceRef) return c.json({ error: "Thiếu contact" }, 400);
    try {
      return c.json({ items: await listInteractions(clientOf(c), source, sourceRef) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/sai/interactions", async (c: AppContext) => {
    let body: { source?: string; source_ref?: string; kind?: string; content?: string };
    try {
      body = (await c.req.json()) as typeof body;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    const source = parseSourceParam(body.source);
    if (!source || !body.source_ref || !body.kind) return c.json({ error: "Thiếu source/ref/kind" }, 400);
    try {
      return c.json(await createInteraction(clientOf(c), c.get("userId"), {
        source,
        sourceRef: body.source_ref,
        kind: body.kind,
        content: body.content,
      }));
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/duplicates", async (c: AppContext) => {
    try {
      const client = clientOf(c);
      if (c.req.query("scan") === "1") await findDuplicates(client);
      return c.json({ rows: await listDuplicates(client) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/sai/smart-people", async (c: AppContext) => {
    try {
      const client = clientOf(c);
      const profiles = (await listSmartProfiles(client, c.get("userId"))).filter((profile) => profile.status === "smart_active");
      const named = await withContactNames(client, profiles.map(({ source, source_ref }) => ({ source, source_ref })));
      const items = named
        .filter((row) => row.full_name)
        .map((row) => ({ source: row.source, sourceRef: row.source_ref, full_name: row.full_name! }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
      return c.json({ items });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/sai/contacts", async (c: AppContext) => {
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    try {
      const id = await createExternalContact(clientOf(c), c.get("userId"), body);
      await createInteraction(clientOf(c), c.get("userId"), { source: "external", sourceRef: id, kind: "created", content: "Tạo thủ công" }).catch(() => undefined);
      return c.json({ id, source: "external", source_ref: id });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/contacts/:source/:ref", async (c: AppContext) => {
    const source = parseSourceParam(c.req.param("source"));
    if (!source) return c.json({ error: "Nguồn không hợp lệ" }, 400);
    const sourceRef = decodeRef(c.req.param("ref"));
    try {
      const row = await getDirectoryRow(clientOf(c), source, sourceRef);
      if (!row) return c.json({ error: "Không tìm thấy liên hệ" }, 404);
      const [files, relations] = await Promise.all([
        listContactFiles(clientOf(c), source, sourceRef),
        listRelations(clientOf(c), source, sourceRef),
      ]);
      return c.json({ row, files, relations });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.patch("/sai/contacts/:source/:ref", async (c: AppContext) => {
    const source = parseSourceParam(c.req.param("source"));
    if (!source) return c.json({ error: "Nguồn không hợp lệ" }, 400);
    try {
      assertExternalMutable(source);
      const body = (await c.req.json()) as Record<string, unknown>;
      await updateExternalContact(clientOf(c), c.get("userId"), decodeRef(c.req.param("ref")), body);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.delete("/sai/contacts/:source/:ref", async (c: AppContext) => {
    const source = parseSourceParam(c.req.param("source"));
    if (!source) return c.json({ error: "Nguồn không hợp lệ" }, 400);
    try {
      assertExternalMutable(source);
      await deleteExternalContact(clientOf(c), c.get("userId"), decodeRef(c.req.param("ref")));
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.post("/sai/duplicates/ignore", async (c: AppContext) => {
    let body: { id?: string };
    try {
      body = (await c.req.json()) as { id?: string };
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    if (!body.id) return c.json({ error: "Thiếu id" }, 400);
    try {
      await ignoreDuplicate(clientOf(c), body.id);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.patch("/sai/groups/:id", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { name?: string; color?: string | null };
      await updateContactGroup(clientOf(c), c.get("userId"), c.req.param("id"), body);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.delete("/sai/groups/:id", async (c: AppContext) => {
    try {
      await deleteContactGroup(clientOf(c), c.get("userId"), c.req.param("id"));
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.post("/sai/groups/:id/members", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { members?: Array<{ source?: "internal" | "pending" | "external"; sourceRef?: string }> };
      const members = (body.members ?? []).flatMap((member) => {
        const sourceRef = member.sourceRef?.trim();
        if (!member.source || !sourceRef) return [];
        return [{ source: member.source, sourceRef }];
      });
      const added = await addGroupMembers(clientOf(c), c.get("userId"), c.req.param("id"), members);
      return c.json({ ok: true, added });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.post("/sai/integrations/import", async (c: AppContext) => {
    let body: { fileName?: unknown; kind?: unknown; contacts?: unknown };
    try {
      body = (await c.req.json()) as typeof body;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    try {
      return c.json(await importContactsDirect(clientOf(c), c.get("userId"), body));
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/integrations/google/start", async (c: AppContext) => {
    try {
      const origin = c.req.query("origin")?.trim() || c.req.header("origin") || "";
      if (!origin) return c.json({ error: "Thiếu origin." }, 400);
      const state = c.req.query("state")?.trim();
      if (state && !isAllowedGoogleReturn(state)) return c.json({ error: "Địa chỉ quay lại không hợp lệ." }, 400);
      return c.json({ authUrl: buildGoogleAuthUrl(origin, state || undefined) });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.post("/sai/integrations/google/callback", async (c: AppContext) => {
    let body: { code?: string; origin?: string };
    try {
      body = (await c.req.json()) as typeof body;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    if (!body.code || !body.origin) return c.json({ error: "Thiếu mã Google." }, 400);
    try {
      return c.json(await connectGoogleCode(clientOf(c), c.get("userId"), body.code, body.origin));
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.post("/sai/integrations/google/sync", async (c: AppContext) => {
    let body: { id?: string } = {};
    try {
      body = (await c.req.json()) as { id?: string };
    } catch {
      body = {};
    }
    try {
      return c.json(await syncGoogleContacts(clientOf(c), c.get("userId"), body.id?.trim() || undefined));
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/integrations", async (c: AppContext) => {
    try {
      return c.json({ google: await listGoogleConnections(clientOf(c), c.get("userId")) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/sai/relations", async (c: AppContext) => {
    const source = parseSourceParam(c.req.query("source"));
    const sourceRef = c.req.query("ref") ?? undefined;
    try {
      return c.json({ relations: await listRelations(clientOf(c), source ?? undefined, sourceRef) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/sai/notes", async (c: AppContext) => {
    try {
      return c.json({ notes: await listNotes(clientOf(c), c.get("userId")) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.post("/sai/notes", async (c: AppContext) => {
    let body: { title?: unknown; content?: unknown };
    try {
      body = (await c.req.json()) as typeof body;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    try {
      return c.json({ note: await createNote(clientOf(c), c.get("userId"), body) });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.patch("/sai/notes/:id", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { title?: unknown; content?: unknown };
      await updateNote(clientOf(c), c.get("userId"), c.req.param("id"), body);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.delete("/sai/notes/:id", async (c: AppContext) => {
    try {
      await deleteNote(clientOf(c), c.get("userId"), c.req.param("id"));
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.get("/sai/settings", async (c: AppContext) => {
    try {
      const settings = await getScaSettings(clientOf(c), c.get("userId"));
      return c.json({ settings, account: { id: c.get("userId"), email: null } });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.patch("/sai/settings", async (c: AppContext) => {
    let patch: Partial<{ language: string; follow_up_reminders: boolean; birthday_reminders: boolean; default_view: "list" | "grid" }>;
    try {
      patch = (await c.req.json()) as typeof patch;
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    try {
      return c.json({ settings: await saveScaSettings(clientOf(c), c.get("userId"), patch) });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.delete("/sai/integrations/google", async (c: AppContext) => {
    try {
      await disconnectGoogle(clientOf(c), c.get("userId"), c.req.query("id") || undefined);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 400);
    }
  });
}
