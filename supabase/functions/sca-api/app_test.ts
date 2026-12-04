import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  ScaNotConfiguredError,
  dispatchChat,
  dispatchToolChat,
  dispatchVisionExtract,
  redactSecrets,
  requireSmartContactChatStage,
  runStage,
  statusForAiError,
  type ScaResolvedModel,
} from "../_shared/ai.ts";
import { SCA_UNAUTH_JSON, ScaBlockedError, createScaApp, rewriteScaRequest } from "./app.ts";
import { registerAdvisorRoutes } from "./routes/advisor.ts";
import { registerAssistantRoutes } from "./routes/assistant.ts";
import { registerDossierRoutes } from "./routes/dossiers.ts";
import { registerExtractRoutes } from "./routes/extract.ts";
import { registerI18nRoutes } from "./routes/i18n.ts";
import { registerLibraryRoutes } from "./routes/library.ts";
import { registerLookupRoutes } from "./routes/lookup.ts";
import { registerMeetingBriefRoutes } from "./routes/meeting-brief.ts";
import { registerMeetingHistoryRoutes } from "./routes/meeting-history.ts";
import { registerMentionSplitRoutes } from "./routes/mention-split.ts";
import { registerNetworkCleanupRoutes } from "./routes/network-cleanup.ts";
import { registerOpportunityRoutes } from "./routes/opportunity.ts";
import { registerPhotoRoutes } from "./routes/photo.ts";
import { registerRelationTrendRoutes } from "./routes/relation-trend.ts";
import { registerSaiRoutes } from "./routes/sai.ts";
import { registerSearchRoutes } from "./routes/search.ts";

const model: ScaResolvedModel = {
  modelId: "openai",
  modelKey: "gpt-test",
  modelLabel: "gpt-test",
  providerId: "openai",
  providerSlug: "openai",
  providerLabel: "OpenAI",
  kind: "openai",
  baseUrl: "https://api.openai.com/v1",
  authStyle: "bearer",
  apiKey: "sk-testsecretvalue",
  capabilities: ["chat", "vision"],
  embeddingDims: null,
  isFallback: false,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.test("sca-api rejects a missing session with the web 401 body", async () => {
  const app = createScaApp(async () => null);
  const res = await app.request("/sca-api/dossiers");
  assertEquals(res.status, 401);
  assertEquals(await res.json(), SCA_UNAUTH_JSON);
});

Deno.test("sca-api lets a signed-in user through and blocks a disabled account", async () => {
  const open = createScaApp(async () => ({ user: { id: "user-1" }, supabase: {}, admin: {} }));
  const missing = await open.request("/sca-api/dossiers", { headers: { Authorization: "Bearer session" } });
  assertEquals(missing.status, 404);
  assertEquals(await missing.json(), { error: "Không tìm thấy." });

  const blocked = createScaApp(async () => {
    throw new ScaBlockedError();
  });
  const res = await blocked.request("/sca-api/dossiers", { headers: { Authorization: "Bearer session" } });
  assertEquals(res.status, 403);
  assertEquals(await res.json(), { error: "profile_blocked" });
});

Deno.test("rewrite keeps the /sca-api base path after the functions prefix", () => {
  const req = rewriteScaRequest(new Request("http://127.0.0.1:54321/functions/v1/sca-api/dossiers"));
  assertEquals(new URL(req.url).pathname, "/sca-api/dossiers");
});

Deno.test("chat uses the stub fetch and does not keep the API key in an error", async () => {
  const original = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = async (_input, init) => {
    const headers = new Headers(init?.headers);
    seen.push(headers.get("Authorization") ?? "");
    return jsonResponse({ error: { message: "invalid api key sk-testsecretvalue" } }, 401);
  };
  try {
    await dispatchChat(model, [{ role: "user", content: "ping" }]);
    throw new Error("dispatch should have failed");
  } catch (err) {
    assertEquals(statusForAiError(err), 502);
    const message = err instanceof Error ? err.message : "";
    assert(!message.includes("sk-testsecretvalue"));
    assert(!message.includes("Bearer"));
  } finally {
    globalThis.fetch = original;
  }
  assertEquals(seen, ["Bearer sk-testsecretvalue"]);
});

Deno.test("tool chat reads a stubbed tool call", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => jsonResponse({
    choices: [{
      message: {
        content: "",
        tool_calls: [{
          id: "call_1",
          type: "function",
          function: { name: "search_people", arguments: "{\"query\":\"An\"}" },
        }],
      },
    }],
    usage: { prompt_tokens: 4, completion_tokens: 2 },
  });
  try {
    const result = await dispatchToolChat(
      model,
      [{ role: "user", content: "tìm An" }],
      [{ name: "search_people", description: "Tìm người", parameters: { type: "object" } }],
    );
    assertEquals(result.toolCalls[0]?.name, "search_people");
    assertEquals(result.toolCalls[0]?.arguments, { query: "An" });
    assertEquals(result.inputTokens, 4);
  } finally {
    globalThis.fetch = original;
  }
});

Deno.test("vision extract sends the image to the stub and returns its text", async () => {
  const original = globalThis.fetch;
  let sawImage = false;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { messages?: Array<{ content?: unknown }> };
    const user = body.messages?.[1]?.content;
    sawImage = JSON.stringify(user).includes("data:image/jpeg;base64,aW1hZ2U");
    return jsonResponse({
      choices: [{ message: { content: "{\"full_name\":\"An\"}" } }],
      usage: { prompt_tokens: 8, completion_tokens: 3 },
    });
  };
  try {
    const result = await dispatchVisionExtract(model, "aW1hZ2U", { prompt: "Đọc danh thiếp", mimeType: "image/jpeg" });
    assertEquals(result.text, "{\"full_name\":\"An\"}");
    assert(sawImage);
  } finally {
    globalThis.fetch = original;
  }
});

Deno.test("runStage records usage and an unconfigured stage is 503", async () => {
  const original = globalThis.fetch;
  const logs: Array<{ ok: boolean; tokens_in: number; feature: string }> = [];
  globalThis.fetch = async () => jsonResponse({
    choices: [{ message: { content: "xin chào" } }],
    usage: { prompt_tokens: 5, completion_tokens: 2 },
  });
  try {
    const result = await runStage(
      {} as never,
      "generate",
      async (picked, signal) => {
        const chat = await dispatchChat(picked, [{ role: "user", content: "ping" }], { signal });
        return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
      },
      {
        userId: "user-1",
        deps: {
          resolve: async () => ({ primary: model, fallback: null }),
          log: async (_admin, row) => {
            logs.push({ ok: row.ok, tokens_in: row.tokens_in, feature: row.feature });
          },
          language: async () => "vi",
        },
      },
    );
    assertEquals(result.value, "xin chào");
    assertEquals(logs, [{ ok: true, tokens_in: 5, feature: "generate" }]);
  } finally {
    globalThis.fetch = original;
  }

  const admin = {
    from(table: string) {
      let id = "";
      const builder = {
        select() {
          return builder;
        },
        eq(column: string, value: unknown) {
          if (column === "id") id = String(value);
          return builder;
        },
        maybeSingle() {
          if (table === "app_settings") return Promise.resolve({ data: { extract_provider: "openai" }, error: null });
          return Promise.resolve({
            data: { id, enabled: false, model: "", base_url: "", api_key_ciphertext: null },
            error: null,
          });
        },
      };
      return builder;
    },
  };
  try {
    await requireSmartContactChatStage(admin as never);
    throw new Error("expected missing AI config");
  } catch (err) {
    assert(err instanceof ScaNotConfiguredError);
    assertEquals(statusForAiError(err), 503);
  }
});

Deno.test("dossier routes keep the web validation errors", async () => {
  const app = createScaApp(async () => ({ user: { id: "user-1" }, supabase: {}, admin: {} }), registerDossierRoutes);
  const saved = await app.request("/sca-api/dossiers", {
    method: "POST",
    headers: { Authorization: "Bearer session", "content-type": "application/json" },
    body: "{}",
  });
  assertEquals(saved.status, 400);
  assertEquals(await saved.json(), { error: "Hồ sơ chưa hợp lệ. Duyệt lại các trường rồi lưu." });

  const favorite = await app.request("/sca-api/dossiers/favorite", {
    method: "POST",
    headers: { Authorization: "Bearer session", "content-type": "application/json" },
    body: JSON.stringify({ id: "b0000000-0000-4000-8000-000000000001" }),
  });
  assertEquals(favorite.status, 400);
  assertEquals(await favorite.json(), { error: "Thiếu trạng thái yêu thích." });

  const removed = await app.request("/sca-api/dossiers/delete", {
    method: "POST",
    headers: { Authorization: "Bearer session", "content-type": "application/json" },
    body: JSON.stringify({ ids: [] }),
  });
  assertEquals(removed.status, 400);
  assertEquals(await removed.json(), { error: "Chưa chọn hồ sơ." });
});

Deno.test("lookup routes keep the web empty and invalid cases", async () => {
  const app = createScaApp(async () => ({ user: { id: "user-1" }, supabase: {}, admin: {} }), (api) => {
    registerDossierRoutes(api);
    registerLookupRoutes(api);
  });
  const phone = await app.request("/sca-api/user-by-phone", { headers: { Authorization: "Bearer session" } });
  assertEquals(phone.status, 200);
  assertEquals(await phone.json(), { userId: null });

  const notes = await app.request("/sca-api/network-notes", { headers: { Authorization: "Bearer session" } });
  assertEquals(notes.status, 400);
  assertEquals(await notes.json(), { error: "Hồ sơ chưa hợp lệ. Duyệt lại các trường rồi lưu." });
});

Deno.test("remaining sca routes keep the web validation errors", async () => {
  const app = createScaApp(async () => ({ user: { id: "user-1" }, supabase: {}, admin: {} }), (api) => {
    registerDossierRoutes(api);
    registerExtractRoutes(api);
    registerAssistantRoutes(api);
    registerSearchRoutes(api);
    registerOpportunityRoutes(api);
    registerLibraryRoutes(api);
    registerNetworkCleanupRoutes(api);
    registerMentionSplitRoutes(api);
    registerRelationTrendRoutes(api);
    registerMeetingBriefRoutes(api);
    registerMeetingHistoryRoutes(api);
    registerAdvisorRoutes(api);
    registerI18nRoutes(api);
    registerPhotoRoutes(api);
  });
  const headers = { Authorization: "Bearer session", "content-type": "application/json" };
  const post = (path: string, body: unknown) =>
    app.request(`/sca-api${path}`, { method: "POST", headers, body: JSON.stringify(body) });

  const extracted = await post("/extract", {});
  assertEquals(extracted.status, 400);
  assertEquals(await extracted.json(), { error: "Dán một đoạn chat trước." });

  const searched = await post("/search", { query: "" });
  assertEquals(searched.status, 400);
  assertEquals(await searched.json(), { error: "Nhập từ cần tìm (dưới 200 ký tự)." });

  const promoted = await post("/dossiers/promote", {});
  assertEquals(promoted.status, 400);
  assertEquals(await promoted.json(), { error: "Chọn liên hệ từ danh bạ rác trước." });

  const history = await post("/meeting-history", {});
  assertEquals(history.status, 400);

  const lang = await app.request("/sca-api/i18n?lang=xx", { headers: { Authorization: "Bearer session" } });
  assertEquals(lang.status, 400);
  assertEquals(await lang.json(), { error: "Ngôn ngữ không hợp lệ." });

  const anonymous = createScaApp(async () => null, registerExtractRoutes);
  const denied = await anonymous.request("/sca-api/extract", { method: "POST", headers, body: "{}" });
  assertEquals(denied.status, 401);
  assertEquals(await denied.json(), SCA_UNAUTH_JSON);
});

Deno.test("sai import and google start keep the limits", async () => {
  const app = createScaApp(async () => ({ user: { id: "user-1" }, supabase: {}, admin: {} }), (api) => {
    registerSaiRoutes(api);
  });
  const headers = { Authorization: "Bearer session", "content-type": "application/json" };
  const tooMany = await app.request("/sca-api/sai/integrations/import", {
    method: "POST",
    headers,
    body: JSON.stringify({ contacts: Array.from({ length: 1001 }, () => ({ full_name: "An" })) }),
  });
  assertEquals(tooMany.status, 400);
  assertEquals(await tooMany.json(), { error: "Mỗi lần nhập tối đa 1000 dòng." });

  const empty = await app.request("/sca-api/sai/integrations/import", {
    method: "POST",
    headers,
    body: JSON.stringify({ contacts: [] }),
  });
  assertEquals(empty.status, 400);
  assertEquals(await empty.json(), { error: "Không có dòng nào để nhập." });

  const savedClient = Deno.env.get("GOOGLE_CLIENT_ID");
  const savedPublic = Deno.env.get("EXPO_PUBLIC_GOOGLE_CLIENT_ID");
  Deno.env.delete("GOOGLE_CLIENT_ID");
  Deno.env.delete("EXPO_PUBLIC_GOOGLE_CLIENT_ID");
  try {
    const google = await app.request("/sca-api/sai/integrations/google/start?origin=http://127.0.0.1", {
      headers: { Authorization: "Bearer session" },
    });
    assertEquals(google.status, 400);
    assertEquals(await google.json(), { error: "GOOGLE_CLIENT_ID is not configured" });
  } finally {
    if (savedClient) Deno.env.set("GOOGLE_CLIENT_ID", savedClient);
    if (savedPublic) Deno.env.set("EXPO_PUBLIC_GOOGLE_CLIENT_ID", savedPublic);
  }

  const anon = createScaApp(async () => null);
  const denied = await anon.request("/sca-api/sai/directory");
  assertEquals(denied.status, 401);
});

Deno.test("redact strips bearer tokens and provider keys", () => {
  const text = redactSecrets("Bearer sk-realsecretvalue and AIzaRealKeyValue and ?key=querysecret");
  assert(!text.includes("sk-realsecretvalue"));
  assert(!text.includes("AIzaRealKeyValue"));
  assert(!text.includes("querysecret"));
});
