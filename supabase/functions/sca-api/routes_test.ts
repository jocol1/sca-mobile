import { assertEquals } from "jsr:@std/assert@1";
import { SCA_UNAUTH_JSON, createScaApp } from "./app.ts";
import { registerDossierRoutes } from "./routes/dossiers.ts";
import { registerExtractRoutes } from "./routes/extract.ts";
import { registerI18nRoutes } from "./routes/i18n.ts";
import { registerLookupRoutes } from "./routes/lookup.ts";
import { registerMeetingHistoryRoutes } from "./routes/meeting-history.ts";
import { registerSaiRoutes } from "./routes/sai.ts";
import { registerSearchRoutes } from "./routes/search.ts";

function fakeDb() {
  const builder: Record<string, unknown> = {};
  const self = new Proxy(builder, {
    get(_target, prop) {
      if (prop === "then") {
        return (resolve: (value: unknown) => void) => resolve({ data: [], error: null, count: 0 });
      }
      if (prop === "maybeSingle" || prop === "single") {
        return () => Promise.resolve({ data: prop === "single" ? { id: "b0000000-0000-4000-8000-000000000099" } : null, error: null });
      }
      return () => self;
    },
  });
  return {
    from() {
      return self;
    },
    rpc() {
      return Promise.resolve({ data: { total: 0, new_7d: 0, follow_ups_due: 0, duplicates_pending: 0, birthdays_today: 0, by_source: [], by_source_kind: [] }, error: null });
    },
  };
}

function app() {
  const db = fakeDb();
  return createScaApp(async () => ({ user: { id: "user-1" }, supabase: db, admin: db }), (api) => {
    registerDossierRoutes(api);
    registerLookupRoutes(api);
    registerExtractRoutes(api);
    registerSearchRoutes(api);
    registerMeetingHistoryRoutes(api);
    registerI18nRoutes(api);
    registerSaiRoutes(api);
  });
}

const auth = { Authorization: "Bearer session", "content-type": "application/json" };

Deno.test("every open sca route rejects a missing session", async () => {
  const closed = createScaApp(async () => null, (api) => {
    registerDossierRoutes(api);
    registerSaiRoutes(api);
    registerExtractRoutes(api);
  });
  for (const path of [
    "/sca-api/dossiers",
    "/sca-api/extract",
    "/sca-api/search",
    "/sca-api/i18n",
    "/sca-api/sai/directory",
    "/sca-api/sai/dashboard",
    "/sca-api/sai/groups",
    "/sca-api/sai/contacts",
    "/sca-api/sai/notes",
    "/sca-api/sai/follow-ups",
    "/sca-api/sai/interactions",
    "/sca-api/sai/duplicates",
    "/sca-api/sai/settings",
    "/sca-api/sai/integrations",
  ]) {
    const res = await closed.request(path, { method: path.endsWith("extract") || path.endsWith("contacts") || path.endsWith("notes") ? "POST" : "GET" });
    assertEquals(res.status, 401);
    assertEquals(await res.json(), SCA_UNAUTH_JSON);
  }
});

Deno.test("validation errors keep the web sentences", async () => {
  const api = app();
  const post = (path: string, body: unknown) =>
    api.request(path, { method: "POST", headers: auth, body: JSON.stringify(body) });

  assertEquals((await post("/sca-api/extract", {})).status, 400);
  assertEquals((await post("/sca-api/search", { query: "" })).status, 400);
  assertEquals((await post("/sca-api/sai/contacts", {})).status, 400);
  assertEquals((await post("/sca-api/sai/notes", {})).status, 400);
  assertEquals((await post("/sca-api/sai/follow-ups", {})).status, 400);
  assertEquals((await post("/sca-api/sai/integrations/import", { contacts: [] })).status, 400);
  const lang = await api.request("/sca-api/i18n", { headers: { Authorization: "Bearer session" } });
  assertEquals(lang.status, 400);
});

Deno.test("directory, notes and a new contact return the web shape", async () => {
  const api = app();
  const directory = await api.request("/sca-api/sai/directory", { headers: auth });
  assertEquals(directory.status, 200);
  const listed = await directory.json();
  assertEquals(typeof listed.total, "number");
  assertEquals(Array.isArray(listed.rows), true);

  const notes = await api.request("/sca-api/sai/notes", { headers: auth });
  assertEquals(notes.status, 200);
  assertEquals(await notes.json(), { notes: [] });

  for (const path of ["/sca-api/sai/dashboard", "/sca-api/sai/groups", "/sca-api/sai/follow-ups", "/sca-api/sai/settings", "/sca-api/sai/integrations"]) {
    const res = await api.request(path, { headers: auth });
    assertEquals(res.status, 200, path);
    await res.json();
  }

  const created = await api.request("/sca-api/sai/contacts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ full_name: "An Nguyễn" }),
  });
  assertEquals(created.status, 200);
  const body = await created.json();
  assertEquals(body.source, "external");
  assertEquals(body.source_ref, body.id);
});
