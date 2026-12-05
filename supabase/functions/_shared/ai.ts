/**
 * Smart Contact AI calls for sca-api.
 * Providers and keys come from ai_providers (AES-GCM ciphertext). Usage goes to ai_usage.
 * Never log an API key.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { decryptSecret } from "./crypto.ts";

export type ProviderId = "openai" | "gemini" | "anthropic";
export type ScaStage = "extract" | "embed" | "route" | "generate";
export type ScaChatStage = "generate" | "route";
export type ScaCapability = "chat" | "vision" | "embedding";
export type ScaReplyLanguage = "vi" | "en" | "zh" | "ja" | "ko" | "th" | "fr";

export class ScaNotConfiguredError extends Error {
  constructor(stage: string) {
    super(`Giai đoạn "${stage}" chưa cấu hình model.`);
    this.name = "ScaNotConfiguredError";
  }
}

export class ScaRetryableError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ScaRetryableError";
    this.status = status;
  }
}

export type ScaResolvedModel = {
  modelId: string;
  modelKey: string;
  modelLabel: string;
  providerId: ProviderId;
  providerSlug: ProviderId;
  providerLabel: string;
  kind: ProviderId;
  baseUrl: string;
  authStyle: "bearer" | "query";
  apiKey: string;
  capabilities: ScaCapability[];
  embeddingDims: number | null;
  isFallback: boolean;
};

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatTool = { name: string; description: string; parameters: Record<string, unknown> };

export type ToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  raw?: unknown;
  /** Gemini 3 `thoughtSignature` on a functionCall part; must be sent back with the call or Gemini refuses the next turn. */
  thoughtSignature?: string;
};

export type AgentMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string };

export type ChatResult = { text: string; inputTokens?: number; outputTokens?: number };

export type ToolChatResult = {
  text: string;
  toolCalls: ToolCall[];
  inputTokens?: number;
  outputTokens?: number;
};

export type VisionExtractResult = { text: string; json?: unknown };

export type StageResult<TOut> = {
  value: TOut;
  model: ScaResolvedModel;
  usedFallback: boolean;
  latencyMs: number;
};

export type RunStageExecute<TOut> = (
  model: ScaResolvedModel,
  signal: AbortSignal,
) => Promise<{ value: TOut; inputTokens?: number; outputTokens?: number }>;

type UsageRow = {
  user_id: string | null;
  provider: ProviderId;
  feature: string;
  tokens_in: number;
  tokens_out: number;
  ok: boolean;
  error: string | null;
};

export type RunStageDeps = {
  resolve: (admin: SupabaseClient, stage: ScaStage) => Promise<{ primary: ScaResolvedModel | null; fallback: ScaResolvedModel | null }>;
  log: (admin: SupabaseClient, row: UsageRow) => Promise<void>;
  now: () => number;
  language: (admin: SupabaseClient, userId: string | undefined) => Promise<ScaReplyLanguage>;
};

const STAGE_CAPABILITY: Record<ScaStage, ScaCapability> = {
  extract: "vision",
  embed: "embedding",
  route: "chat",
  generate: "chat",
};

const CHAT_STAGE_ORDER = ["generate", "route"] as const;
const PROVIDER_ORDER: ProviderId[] = ["openai", "gemini", "anthropic"];
const DEFAULT_TIMEOUT_MS = 45_000;

const LANGUAGE_NAMES: Record<ScaReplyLanguage, string> = {
  vi: "Vietnamese",
  en: "English",
  zh: "Simplified Chinese",
  ja: "Japanese",
  ko: "Korean",
  th: "Thai",
  fr: "French",
};

const replyLanguage = new AsyncLocalStorage<ScaReplyLanguage>();

const LABELS: Record<ProviderId, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  anthropic: "Claude",
};

export function redactSecrets(text: string): string {
  return text
    .replace(/([?&]key=)[^&\s]+/gi, "$1***")
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer ***")
    .replace(/\bsk-[A-Za-z0-9_\-]{6,}/g, "sk-***")
    .replace(/\bAIza[0-9A-Za-z\-_]{6,}/g, "AIza***");
}

function isReplyLanguage(value: unknown): value is ScaReplyLanguage {
  return typeof value === "string" && value in LANGUAGE_NAMES;
}

export function currentReplyLanguage(): ScaReplyLanguage {
  return replyLanguage.getStore() ?? "vi";
}

export function replyInstruction(lang: ScaReplyLanguage): string {
  const name = LANGUAGE_NAMES[lang];
  return `Output language: the user reads Smart Contact AI in ${name}. Write every human-readable text value in ${name}, even where earlier instructions say to write in Vietnamese or to call yourself "em" (use plain, polite ${name} instead). Keep JSON keys, ids, enum and field-key values, placeholders, proper names and quoted excerpts of the source exactly as they are.`;
}

export function applyReplyLanguage<M extends { role: string; content: string }>(
  messages: M[],
  lang: ScaReplyLanguage = currentReplyLanguage(),
): M[] {
  if (lang === "vi") return messages;
  const rule = replyInstruction(lang);
  const index = messages.findIndex((message) => message.role === "system");
  if (index < 0) return [{ role: "system", content: rule } as M, ...messages];
  return messages.map((message, at) => (at === index ? { ...message, content: `${message.content}\n\n${rule}` } : message));
}

export function httpStatusFromError(err: unknown): number | undefined {
  if (err instanceof ScaRetryableError && typeof err.status === "number") return err.status;
  if (err && typeof err === "object" && "status" in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number" && Number.isFinite(status)) return status;
  }
  return undefined;
}

function isTimeoutLike(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "AbortError" || err.name === "TimeoutError") return true;
  const msg = err.message.toLowerCase();
  return msg.includes("timeout") || msg.includes("timed out");
}

export function isRetryableAiError(err: unknown): boolean {
  if (err instanceof ScaNotConfiguredError) return false;
  if (err instanceof ScaRetryableError) return true;
  const status = httpStatusFromError(err);
  if (status === 401 || status === 403 || status === 404 || status === 429) return true;
  if (status != null && status >= 500) return true;
  if (isTimeoutLike(err)) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes("rate limit")) return true;
    if (msg.includes("econnreset") || msg.includes("fetch failed") || msg.includes("network")) return true;
    if (msg.includes("unauthorized") || msg.includes("invalid api key") || msg.includes("incorrect api key")) return true;
  }
  return false;
}

export function formatAiProviderError(err: unknown, model?: Pick<ScaResolvedModel, "providerLabel" | "modelKey">): string {
  const status = httpStatusFromError(err);
  const raw = redactSecrets(err instanceof Error ? err.message : String(err));
  if (/từ chối API key|trang Admin → AI|đang quá tải hoặc hết quota|hết thời gian chờ/.test(raw)) return raw;
  const label = model ? `${model.providerLabel} (${model.modelKey})` : "Nhà cung cấp AI";
  if (status === 401 || status === 403 || /unauthorized|invalid api key|incorrect api key|permission_denied/i.test(raw)) {
    return `${label} từ chối API key (HTTP ${status ?? 401}). Vào trang Admin → AI, kiểm tra API key của nhà cung cấp đó rồi lưu lại.`;
  }
  if (status === 404 || /model[_\s-]?not[_\s-]?found|404 status code/i.test(raw)) {
    return `${label} không tồn tại trên nhà cung cấp (HTTP 404). Model này có thể đã bị gỡ. Vào trang Admin → AI, sửa ô Model thành tên model đang có trong trang của nhà cung cấp (ví dụ Google AI Studio) rồi lưu.`;
  }
  if (status === 429 || /rate limit/i.test(raw)) {
    return `${label} đang quá tải hoặc hết quota (HTTP ${status ?? 429}). Thử lại sau hoặc chọn model dự phòng.`;
  }
  if (status != null && status >= 500) return `${label} tạm thời lỗi máy chủ (HTTP ${status}).`;
  if (isTimeoutLike(err) || /timeout|timed out/i.test(raw)) return `${label} hết thời gian chờ. Thử lại hoặc dùng model dự phòng.`;
  return `${label}: ${raw.slice(0, 280)}`;
}

/** No AI config → 503. A provider/model failure → 502 (429 stays 429). */
export function statusForAiError(err: unknown): number {
  if (err instanceof ScaNotConfiguredError) return 503;
  if (err instanceof Error && /AI_KEY_SECRET|không giải mã được API key/.test(err.message)) return 503;
  const status = httpStatusFromError(err);
  if (err instanceof ScaRetryableError || status != null) {
    if (status === 429) return 429;
    return 502;
  }
  return 500;
}

function capabilitiesOf(id: ProviderId, model: string): ScaCapability[] {
  const name = model.toLowerCase();
  if (name.includes("embed")) return ["embedding"];
  if (id === "anthropic" || id === "gemini" || id === "openai") return ["chat", "vision"];
  return ["chat"];
}

function providerLabel(id: ProviderId): string {
  return LABELS[id];
}

type ProviderRow = {
  id: ProviderId;
  enabled: boolean;
  model: string;
  base_url: string;
  api_key_ciphertext: string | null;
};

function asProviderId(value: unknown): ProviderId | null {
  if (value === "openai" || value === "gemini" || value === "anthropic") return value;
  return null;
}

async function readProvider(admin: SupabaseClient, id: ProviderId): Promise<ProviderRow | null> {
  const { data, error } = await admin
    .from("ai_providers")
    .select("id, enabled, model, base_url, api_key_ciphertext")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as ProviderRow;
  if (!asProviderId(row.id)) return null;
  return row;
}

async function modelFromRow(row: ProviderRow, isFallback: boolean): Promise<ScaResolvedModel | null> {
  if (!row.enabled) return null;
  const modelKey = row.model?.trim() ?? "";
  const cipher = row.api_key_ciphertext?.trim() ?? "";
  if (!modelKey || !cipher) return null;
  let apiKey = "";
  try {
    apiKey = (await decryptSecret(cipher)).trim();
  } catch (err) {
    if (err instanceof Error && err.message.includes("AI_KEY_SECRET")) {
      throw new Error(
        "Đã chọn model nhưng server không giải mã được API key. Đặt AI_KEY_SECRET đúng khóa đã dùng lúc lưu key trong Admin.",
      );
    }
    return null;
  }
  if (!apiKey) return null;
  const kind = row.id;
  return {
    modelId: row.id,
    modelKey,
    modelLabel: modelKey,
    providerId: row.id,
    providerSlug: row.id,
    providerLabel: providerLabel(row.id),
    kind,
    baseUrl: row.base_url?.trim() || (kind === "openai" ? "https://api.openai.com/v1" : ""),
    authStyle: kind === "gemini" ? "query" : "bearer",
    apiKey,
    capabilities: capabilitiesOf(row.id, modelKey),
    embeddingDims: null,
    isFallback,
  };
}

/** Same job as the web `resolveBinding`: primary model for a stage, then one fallback. */
export async function resolveBinding(
  admin: SupabaseClient,
  stage: ScaStage,
): Promise<{ primary: ScaResolvedModel | null; fallback: ScaResolvedModel | null }> {
  return resolveStageModels(admin, stage);
}

export async function resolveStageModels(
  admin: SupabaseClient,
  stage: ScaStage,
): Promise<{ primary: ScaResolvedModel | null; fallback: ScaResolvedModel | null }> {
  const needed = STAGE_CAPABILITY[stage];
  const { data: settings } = await admin.from("app_settings").select("extract_provider").eq("id", 1).maybeSingle();
  const preferred = asProviderId((settings as { extract_provider?: string } | null)?.extract_provider) ?? "openai";
  const order = [preferred, ...PROVIDER_ORDER.filter((id) => id !== preferred)];
  const ready: ScaResolvedModel[] = [];
  for (const id of order) {
    const row = await readProvider(admin, id);
    if (!row) continue;
    const model = await modelFromRow(row, ready.length > 0);
    if (!model || !model.capabilities.includes(needed)) continue;
    ready.push({ ...model, isFallback: ready.length > 0 });
    if (ready.length === 2) break;
  }
  return { primary: ready[0] ?? null, fallback: ready[1] ?? null };
}

export async function readReplyLanguage(admin: SupabaseClient, userId: string | undefined): Promise<ScaReplyLanguage> {
  if (!userId) return "vi";
  try {
    const { data } = await admin.from("sca_user_settings").select("language").eq("user_id", userId).maybeSingle();
    const lang = (data as { language?: string } | null)?.language;
    return isReplyLanguage(lang) ? lang : "vi";
  } catch {
    return "vi";
  }
}

async function logUsage(admin: SupabaseClient, row: UsageRow): Promise<void> {
  const { error } = await admin.from("ai_usage").insert({
    user_id: row.user_id,
    provider: row.provider,
    feature: row.feature,
    tokens_in: row.tokens_in,
    tokens_out: row.tokens_out,
    ok: row.ok,
    error: row.error ? redactSecrets(row.error).slice(0, 500) : null,
  });
  if (error) return;
}

const defaultDeps: RunStageDeps = {
  resolve: resolveStageModels,
  log: logUsage,
  now: () => Date.now(),
  language: readReplyLanguage,
};

async function withTimeout<T>(timeoutMs: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fn(controller.signal);
  } catch (err) {
    if (controller.signal.aborted) throw new Error(`timeout ${timeoutMs}ms`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function runStage<TOut>(
  admin: SupabaseClient,
  stage: ScaStage,
  execute: RunStageExecute<TOut>,
  opts?: { timeoutMs?: number; promptForHash?: string; userId?: string; deps?: Partial<RunStageDeps> },
): Promise<StageResult<TOut>> {
  const language = opts?.deps?.language ?? defaultDeps.language;
  const lang = await language(admin, opts?.userId);
  return replyLanguage.run(lang, () => runStageInner(admin, stage, execute, opts));
}

async function runStageInner<TOut>(
  admin: SupabaseClient,
  stage: ScaStage,
  execute: RunStageExecute<TOut>,
  opts?: { timeoutMs?: number; promptForHash?: string; userId?: string; deps?: Partial<RunStageDeps> },
): Promise<StageResult<TOut>> {
  const deps: RunStageDeps = { ...defaultDeps, ...opts?.deps };
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const binding = await deps.resolve(admin, stage);
  if (!binding.primary) throw new ScaNotConfiguredError(stage);
  const attempts = [binding.primary, ...(binding.fallback ? [binding.fallback] : [])];
  let lastError: unknown = null;
  for (let i = 0; i < attempts.length; i++) {
    const model = attempts[i]!;
    const started = deps.now();
    try {
      const out = await withTimeout(timeoutMs, (signal) => execute(model, signal));
      const latencyMs = deps.now() - started;
      void deps.log(admin, {
        user_id: opts?.userId ?? null,
        provider: model.providerId,
        feature: stage,
        tokens_in: out.inputTokens ?? 0,
        tokens_out: out.outputTokens ?? 0,
        ok: true,
        error: null,
      }).catch(() => undefined);
      return { value: out.value, model, usedFallback: model.isFallback, latencyMs };
    } catch (err) {
      lastError = err;
      const retryable = isRetryableAiError(err);
      const hasNext = i < attempts.length - 1 && retryable;
      void deps.log(admin, {
        user_id: opts?.userId ?? null,
        provider: model.providerId,
        feature: stage,
        tokens_in: 0,
        tokens_out: 0,
        ok: false,
        error: redactSecrets(err instanceof Error ? err.message : "unknown").slice(0, 180),
      }).catch(() => undefined);
      if (!hasNext) {
        const message = formatAiProviderError(err, model);
        const status = httpStatusFromError(err);
        if (retryable) throw new ScaRetryableError(message, status);
        throw new Error(message);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AI stage failed");
}

export function pickConfiguredChatStage(ready: Partial<Record<ScaChatStage, boolean>>): ScaChatStage | null {
  for (const stage of CHAT_STAGE_ORDER) {
    if (ready[stage]) return stage;
  }
  return null;
}

export async function requireSmartContactChatStage(admin: SupabaseClient): Promise<ScaChatStage> {
  const ready: Partial<Record<ScaChatStage, boolean>> = {};
  for (const stage of CHAT_STAGE_ORDER) {
    const binding = await resolveStageModels(admin, stage);
    ready[stage] = Boolean(binding.primary?.capabilities.includes("chat"));
  }
  const stage = pickConfiguredChatStage(ready);
  if (!stage) throw new ScaNotConfiguredError("generate");
  return stage;
}

type JsonRecord = Record<string, unknown>;

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal?: AbortSignal,
): Promise<JsonRecord> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    const message = redactSecrets(err instanceof Error ? err.message : "fetch failed");
    throw new ScaRetryableError(message);
  }
  const text = await res.text();
  let parsed: JsonRecord = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as JsonRecord;
    } catch {
      parsed = { error: { message: redactSecrets(text).slice(0, 280) } };
    }
  }
  if (!res.ok) {
    const errBody = parsed.error;
    const raw = typeof errBody === "string"
      ? errBody
      : errBody && typeof errBody === "object" && "message" in errBody
        ? String((errBody as { message?: unknown }).message ?? "")
        : "";
    throw new ScaRetryableError(redactSecrets(raw || `HTTP ${res.status}`).slice(0, 280), res.status);
  }
  return parsed;
}

function openaiBase(model: ScaResolvedModel): string {
  return (model.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
}

function asObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

function parseArguments(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    return asObject(JSON.parse(raw));
  } catch {
    return {};
  }
}

function toOpenAiMessages(messages: AgentMessage[]): JsonRecord[] {
  const out: JsonRecord[] = [];
  for (const message of messages) {
    if (message.role === "tool") {
      out.push({ role: "tool", tool_call_id: message.toolCallId, content: message.content });
      continue;
    }
    if (message.role === "assistant" && message.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: { name: call.name, arguments: JSON.stringify(call.arguments ?? {}) },
        })),
      });
      continue;
    }
    out.push({ role: message.role, content: message.content });
  }
  return out;
}

function tokensOf(body: JsonRecord, inputKey: string, outputKey: string): { inputTokens?: number; outputTokens?: number } {
  const usage = asObject(body.usage ?? body.usageMetadata);
  const input = usage[inputKey];
  const output = usage[outputKey];
  return {
    inputTokens: typeof input === "number" ? input : undefined,
    outputTokens: typeof output === "number" ? output : undefined,
  };
}

async function openaiChat(
  model: ScaResolvedModel,
  messages: AgentMessage[],
  opts?: { json?: boolean; maxTokens?: number; tools?: ChatTool[]; signal?: AbortSignal },
): Promise<ToolChatResult> {
  const body: JsonRecord = {
    model: model.modelKey,
    temperature: opts?.tools ? 0.2 : 0.2,
    max_tokens: opts?.maxTokens ?? 1200,
    messages: toOpenAiMessages(messages),
  };
  if (opts?.json) body.response_format = { type: "json_object" };
  if (opts?.tools?.length) {
    body.tools = opts.tools.map((tool) => ({
      type: "function",
      function: { name: tool.name, description: tool.description, parameters: tool.parameters },
    }));
  }
  const json = await postJson(
    `${openaiBase(model)}/chat/completions`,
    { Authorization: `Bearer ${model.apiKey}`, "Content-Type": "application/json" },
    body,
    opts?.signal,
  );
  const choice = asObject((json.choices as unknown[] | undefined)?.[0]);
  const message = asObject(choice.message);
  const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  return {
    text: typeof message.content === "string" ? message.content : "",
    toolCalls: calls.map((item) => {
      const call = asObject(item);
      const fn = asObject(call.function);
      return {
        id: String(call.id ?? ""),
        name: String(fn.name ?? ""),
        arguments: parseArguments(fn.arguments),
        raw: item,
      };
    }),
    ...tokensOf(json, "prompt_tokens", "completion_tokens"),
  };
}

function toGemini(messages: AgentMessage[]): { system: string; contents: JsonRecord[] } {
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const contents: JsonRecord[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.role === "tool") {
      contents.push({
        role: "user",
        parts: [{ functionResponse: { name: message.name, response: { result: message.content } } }],
      });
      continue;
    }
    if (message.role === "assistant") {
      const parts: JsonRecord[] = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.toolCalls ?? []) {
        parts.push({
          functionCall: { name: call.name, args: call.arguments },
          ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}),
        });
      }
      if (parts.length) contents.push({ role: "model", parts });
      continue;
    }
    contents.push({ role: "user", parts: [{ text: message.content }] });
  }
  return { system, contents };
}

async function geminiChat(
  model: ScaResolvedModel,
  messages: AgentMessage[],
  opts?: { json?: boolean; maxTokens?: number; tools?: ChatTool[]; signal?: AbortSignal },
): Promise<ToolChatResult> {
  const mapped = toGemini(messages);
  const body: JsonRecord = {
    contents: mapped.contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: opts?.maxTokens ?? 1200,
      ...(opts?.json ? { responseMimeType: "application/json" } : {}),
    },
  };
  if (mapped.system) body.systemInstruction = { parts: [{ text: mapped.system }] };
  if (opts?.tools?.length) {
    body.tools = [{
      functionDeclarations: opts.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      })),
    }];
  }
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.modelKey)}:generateContent?key=${encodeURIComponent(model.apiKey)}`;
  const json = await postJson(url, { "Content-Type": "application/json" }, body, opts?.signal);
  const candidate = asObject((json.candidates as unknown[] | undefined)?.[0]);
  const content = asObject(candidate.content);
  const parts = Array.isArray(content.parts) ? content.parts : [];
  const text = parts.map((part) => String(asObject(part).text ?? "")).join("");
  const toolCalls = parts.flatMap((part, index) => {
    const call = asObject(asObject(part).functionCall);
    if (!call.name) return [];
    return [{
      id: `call_${index}`,
      name: String(call.name),
      arguments: asObject(call.args),
      raw: asObject(part).functionCall,
      ...(typeof asObject(part).thoughtSignature === "string" ? { thoughtSignature: String(asObject(part).thoughtSignature) } : {}),
    }];
  });
  return { text, toolCalls, ...tokensOf(json, "promptTokenCount", "candidatesTokenCount") };
}

function toAnthropic(messages: AgentMessage[]): { system: string; messages: JsonRecord[] } {
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const out: JsonRecord[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.role === "tool") {
      out.push({
        role: "user",
        content: [{ type: "tool_result", tool_use_id: message.toolCallId, content: message.content }],
      });
      continue;
    }
    if (message.role === "assistant") {
      const content: JsonRecord[] = [];
      if (message.content) content.push({ type: "text", text: message.content });
      for (const call of message.toolCalls ?? []) {
        content.push({ type: "tool_use", id: call.id, name: call.name, input: call.arguments });
      }
      out.push({ role: "assistant", content: content.length ? content : message.content });
      continue;
    }
    out.push({ role: "user", content: message.content });
  }
  return { system, messages: out };
}

async function anthropicChat(
  model: ScaResolvedModel,
  messages: AgentMessage[],
  opts?: { maxTokens?: number; tools?: ChatTool[]; signal?: AbortSignal },
): Promise<ToolChatResult> {
  const mapped = toAnthropic(messages);
  const body: JsonRecord = {
    model: model.modelKey,
    max_tokens: opts?.maxTokens ?? 1200,
    temperature: 0.2,
    messages: mapped.messages,
  };
  if (mapped.system) body.system = mapped.system;
  if (opts?.tools?.length) {
    body.tools = opts.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.parameters,
    }));
  }
  const json = await postJson(
    "https://api.anthropic.com/v1/messages",
    {
      "x-api-key": model.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body,
    opts?.signal,
  );
  const blocks = Array.isArray(json.content) ? json.content : [];
  const text = blocks.map((block) => String(asObject(block).text ?? "")).join("");
  const toolCalls = blocks.flatMap((block) => {
    const item = asObject(block);
    if (item.type !== "tool_use") return [];
    return [{
      id: String(item.id ?? ""),
      name: String(item.name ?? ""),
      arguments: asObject(item.input),
      raw: block,
    }];
  });
  const usage = asObject(json.usage);
  return {
    text,
    toolCalls,
    inputTokens: typeof usage.input_tokens === "number" ? usage.input_tokens : undefined,
    outputTokens: typeof usage.output_tokens === "number" ? usage.output_tokens : undefined,
  };
}

async function chatWith(
  model: ScaResolvedModel,
  messages: AgentMessage[],
  opts?: { json?: boolean; maxTokens?: number; tools?: ChatTool[]; signal?: AbortSignal },
): Promise<ToolChatResult> {
  if (model.kind === "gemini") return geminiChat(model, messages, opts);
  if (model.kind === "anthropic") return anthropicChat(model, messages, opts);
  return openaiChat(model, messages, opts);
}

export async function dispatchChat(
  model: ScaResolvedModel,
  messages: ChatMessage[],
  opts?: { json?: boolean; maxTokens?: number; signal?: AbortSignal },
): Promise<ChatResult> {
  const chat = await chatWith(model, applyReplyLanguage(messages), opts);
  return { text: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
}

export async function dispatchToolChat(
  model: ScaResolvedModel,
  messages: AgentMessage[],
  tools: ChatTool[],
  opts?: { maxTokens?: number; signal?: AbortSignal },
): Promise<ToolChatResult> {
  return chatWith(model, applyReplyLanguage(messages), { ...opts, tools });
}

export async function dispatchVisionExtract(
  model: ScaResolvedModel,
  imageBase64: string,
  opts: { prompt: string; mimeType?: string; json?: boolean; signal?: AbortSignal },
): Promise<VisionExtractResult> {
  const mime = opts.mimeType?.startsWith("image/") ? opts.mimeType : "image/jpeg";
  const prompt = applyReplyLanguage([{ role: "system", content: opts.prompt }])[0]?.content ?? opts.prompt;
  if (model.kind === "gemini") {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.modelKey)}:generateContent?key=${encodeURIComponent(model.apiKey)}`;
    const json = await postJson(url, { "Content-Type": "application/json" }, {
      systemInstruction: { parts: [{ text: prompt }] },
      contents: [{
        role: "user",
        parts: [
          { text: "Extract the business card." },
          { inline_data: { mime_type: mime, data: imageBase64 } },
        ],
      }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 800,
        ...(opts.json === false ? {} : { responseMimeType: "application/json" }),
      },
    }, opts.signal);
    const candidate = asObject((json.candidates as unknown[] | undefined)?.[0]);
    const content = asObject(candidate.content);
    const parts = Array.isArray(content.parts) ? content.parts : [];
    return { text: parts.map((part) => String(asObject(part).text ?? "")).join("") };
  }
  if (model.kind === "anthropic") {
    const json = await postJson("https://api.anthropic.com/v1/messages", {
      "x-api-key": model.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    }, {
      model: model.modelKey,
      max_tokens: 800,
      system: prompt,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mime, data: imageBase64 } },
          { type: "text", text: "Extract the business card." },
        ],
      }],
    }, opts.signal);
    const blocks = Array.isArray(json.content) ? json.content : [];
    return { text: blocks.map((block) => String(asObject(block).text ?? "")).join("") };
  }
  const json = await postJson(`${openaiBase(model)}/chat/completions`, {
    Authorization: `Bearer ${model.apiKey}`,
    "Content-Type": "application/json",
  }, {
    model: model.modelKey,
    temperature: 0,
    max_tokens: 800,
    ...(opts.json === false ? {} : { response_format: { type: "json_object" } }),
    messages: [
      { role: "system", content: prompt },
      {
        role: "user",
        content: [
          { type: "text", text: "Extract the business card." },
          { type: "image_url", image_url: { url: `data:${mime};base64,${imageBase64}` } },
        ],
      },
    ],
  }, opts.signal);
  const choice = asObject((json.choices as unknown[] | undefined)?.[0]);
  const message = asObject(choice.message);
  return { text: typeof message.content === "string" ? message.content : "" };
}
