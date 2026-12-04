import type { Context } from "https://esm.sh/hono@4.6.15";
import type { ContentfulStatusCode } from "https://esm.sh/hono@4.6.15/utils/http-status";
import { chatPhoneOf } from "../../_shared/sca/core/person.ts";
import { readNetworkNoteInput } from "../../_shared/sca/core/networkNotes.ts";
import { getScaDossier, parseDossierId } from "../server/dossierRepo.ts";
import { listNetworkNotes, saveNetworkNote } from "../server/networkNotesRepo.ts";
import { listSmartMessagePeers } from "../server/smartMessagePeers.ts";
import { listSmartProfiles } from "../server/smartProfileRepo.ts";
import { findUserIdByPhone } from "../server/userByPhone.ts";
import { scaErrorMessage } from "../app.ts";

type AppContext = Context<{ Variables: { userId: string; supabase: unknown; admin: unknown } }>;

function clientOf(c: AppContext) {
  return c.get("supabase") as Parameters<typeof listSmartProfiles>[0];
}

function fail(c: AppContext, err: unknown, status: ContentfulStatusCode) {
  return c.json({ error: scaErrorMessage(err) }, status);
}

export function registerLookupRoutes(api: { get: Function; put: Function }) {
  api.get("/user-by-phone", async (c: AppContext) => {
    const phone = chatPhoneOf(c.req.query("phone") ?? "");
    if (!phone) return c.json({ userId: null });
    try {
      const userId = await findUserIdByPhone(clientOf(c), phone, c.get("userId"));
      return c.json({ userId });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/smart-profiles", async (c: AppContext) => {
    try {
      return c.json({ items: await listSmartProfiles(clientOf(c), c.get("userId")) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/smart-message-peers", async (c: AppContext) => {
    try {
      return c.json({ peers: await listSmartMessagePeers(clientOf(c), c.get("userId")) });
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.get("/network-notes", async (c: AppContext) => {
    let id: string;
    try {
      id = parseDossierId(c.req.query("id"));
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      return c.json(await listNetworkNotes(clientOf(c), c.get("userId"), id));
    } catch (err) {
      return fail(c, err, 500);
    }
  });

  api.put("/network-notes", async (c: AppContext) => {
    let id: string;
    let input: ReturnType<typeof readNetworkNoteInput>;
    try {
      const body = (await c.req.json()) as { id?: unknown };
      id = parseDossierId(body.id);
      input = readNetworkNoteInput(body);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const client = clientOf(c);
      const dossier = await getScaDossier(client, c.get("userId"), id);
      if (!dossier) return c.json({ error: "Không tìm thấy hồ sơ này." }, 404);
      const note = await saveNetworkNote(client, c.get("userId"), id, input);
      return c.json({ note });
    } catch (err) {
      return fail(c, err, 500);
    }
  });
}
