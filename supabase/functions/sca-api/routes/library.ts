import { z } from "npm:zod@4.4.3";
import { readLibraryDraft, readLibraryPatch } from "../../_shared/sca/core/library.ts";
import { dossierMeta } from "../../_shared/sca/core/person.ts";
import { personKnownFacts } from "../../_shared/sca/core/personWeb.ts";
import { advisorAiStatus } from "../server/advisorRoute.ts";
import { getScaDossier, parseDossierId } from "../server/dossierRepo.ts";
import {
  copyLibraryItem,
  deleteLibraryItem,
  insertLibraryItem,
  listLibraryItems,
  signLibraryFile,
  signLibraryUpload,
  updateLibraryItem,
} from "../server/libraryRepo.ts";
import { fetchPageDate, fetchPageInfo } from "../server/pageDate.ts";
import { parseAvatarInput, setDossierAvatar } from "../server/setAvatar.ts";
import { searchLibraryWeb, searchPersonOnline, summarizeLibraryItem } from "../server/summarizeLibrary.ts";
import { adminOf, clientOf, fail, type AppContext } from "./http.ts";

const uuid = z.string().uuid();

export function registerLibraryRoutes(api: { get: Function; post: Function; patch: Function; delete: Function }) {
  api.get("/library", async (c: AppContext) => {
    try {
      const id = parseDossierId(c.req.query("id"));
      const itemId = c.req.query("item");
      if (itemId) {
        if (!uuid.safeParse(itemId).success) return c.json({ error: "Tài liệu không hợp lệ." }, 400);
        const url = await signLibraryFile(clientOf(c), c.get("userId"), itemId, c.req.query("download") === "1");
        return c.json({ url });
      }
      return c.json(await listLibraryItems(clientOf(c), c.get("userId"), id));
    } catch (err) {
      return fail(c, err, err instanceof Error && err.message.includes("hợp lệ") ? 400 : 500);
    }
  });

  api.post("/library", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as Record<string, unknown>;
      const client = clientOf(c);
      const userId = c.get("userId");
      const admin = adminOf(c);
      if (body.action === "summarize") {
        const itemId = uuid.parse(body.itemId);
        if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
        try {
          return c.json({ item: await summarizeLibraryItem(client, admin, userId, itemId) });
        } catch (err) {
          return fail(c, err, advisorAiStatus(err));
        }
      }
      if (body.action === "search" && !body.dossierId) {
        const query = typeof body.query === "string" ? body.query.trim().slice(0, 200) : "";
        if (!query) return c.json({ error: "Cần từ khóa tìm." }, 400);
        return c.json(await searchLibraryWeb(query));
      }
      if (body.action === "person" || body.action === "search") {
        const dossier = await getScaDossier(client, userId, uuid.parse(body.dossierId));
        if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ." }, 404);
        const meta = dossierMeta(dossier);
        const name = (dossier.fields?.find((field) => field.key === "full_name")?.value as string | undefined)?.trim() || dossier.displayName.trim();
        if (!name) return c.json({ error: "Hồ sơ chưa có tên để tìm." }, 400);
        const person = {
          name: name.slice(0, 80),
          company: meta.company.slice(0, 80),
          title: meta.title.slice(0, 80),
          known: personKnownFacts(dossier.fields),
          phone: body.withPhone === true ? meta.phone.slice(0, 30) : undefined,
        };
        const extra = body.action === "search" && typeof body.query === "string" ? body.query.trim().slice(0, 200) : "";
        return c.json({ person, ...(await searchPersonOnline(admin, userId, person, extra)) });
      }
      if (body.action === "avatar") {
        return c.json(await setDossierAvatar(client, userId, parseAvatarInput({ ...body, id: body.id ?? body.dossierId })));
      }
      if (body.action === "pageDate") {
        const url = typeof body.url === "string" ? body.url.trim() : "";
        return c.json(/^https?:\/\//i.test(url) ? await fetchPageInfo(url) : { date: null, title: null });
      }
      if (body.action === "link") {
        const itemId = uuid.parse(body.itemId);
        const targetId = parseDossierId(body.targetId);
        return c.json({ item: await copyLibraryItem(client, userId, itemId, targetId) });
      }
      const id = parseDossierId(body.id);
      const dossier = await getScaDossier(client, userId, id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ." }, 404);
      if (body.action === "init") {
        const kind = typeof body.kind === "string" ? body.kind : "";
        if (kind !== "file" && kind !== "image") return c.json({ error: "Loại tài liệu không hợp lệ." }, 400);
        const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
        if (!fileName) return c.json({ error: "Thiếu tên file." }, 400);
        return c.json(await signLibraryUpload(client, userId, id, fileName));
      }
      const draft = readLibraryDraft(body);
      if ((draft.kind === "article" || draft.kind === "link") && draft.url && !draft.capturedAt) {
        const published = await fetchPageDate(draft.url);
        if (published) draft.capturedAt = published;
      }
      const item = await insertLibraryItem(client, userId, id, draft);
      return c.json({ item });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.patch("/library", async (c: AppContext) => {
    try {
      const body = (await c.req.json()) as { itemId?: unknown };
      const itemId = uuid.parse(body.itemId);
      const item = await updateLibraryItem(clientOf(c), c.get("userId"), itemId, readLibraryPatch(body));
      return c.json({ item });
    } catch (err) {
      return fail(c, err, 400);
    }
  });

  api.delete("/library", async (c: AppContext) => {
    try {
      const itemId = c.req.query("item");
      if (!itemId || !uuid.safeParse(itemId).success) return c.json({ error: "Tài liệu không hợp lệ." }, 400);
      await deleteLibraryItem(clientOf(c), c.get("userId"), itemId);
      return c.json({ ok: true });
    } catch (err) {
      return fail(c, err, 500);
    }
  });
}
