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

Deno.test("redact strips bearer tokens and provider keys", () => {
  const text = redactSecrets("Bearer sk-realsecretvalue and AIzaRealKeyValue and ?key=querysecret");
  assert(!text.includes("sk-realsecretvalue"));
  assert(!text.includes("AIzaRealKeyValue"));
  assert(!text.includes("querysecret"));
});
