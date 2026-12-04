import type { ScaResolvedModel } from "../../_shared/ai.ts";
const RETIRED_MODEL_ALIASES: Record<string, string> = {
  "gemini-pro": "gemini-2.5-pro",
  "gemini-1.0-pro": "gemini-2.5-pro",
  "gemini-1.5-pro": "gemini-2.5-pro",
  "gemini-1.5-pro-latest": "gemini-2.5-pro",
  "gemini-1.5-flash": "gemini-2.5-flash",
  "gemini-1.5-flash-latest": "gemini-2.5-flash",
  "gemini-1.5-flash-8b": "gemini-2.5-flash-lite",
  "gemini-2.0-flash": "gemini-3.6-flash",
  "gemini-2.0-flash-001": "gemini-3.6-flash",
  "gemini-2.0-flash-exp": "gemini-3.6-flash",
  "gemini-2.0-flash-lite": "gemini-2.5-flash-lite",
  "gemini-2.0-flash-lite-preview": "gemini-2.5-flash-lite",
  "google/gemini-2.0-flash-001": "google/gemini-2.5-flash",
  "grok-2": "grok-4.3",
  "grok-2-1212": "grok-4.3",
  "grok-2-latest": "grok-4.3",
  "grok-2-vision-1212": "grok-4.3",
};

export function resolveLiveModelKey(modelKey: string): string {
  const trimmed = modelKey.trim();
  const withoutPrefix = trimmed.replace(/^models\//, "");
  return RETIRED_MODEL_ALIASES[withoutPrefix] ?? RETIRED_MODEL_ALIASES[trimmed] ?? withoutPrefix;
}


/**
 * Gemini with "Grounding with Google Search": the model searches Google itself and the answer carries the pages it
 * used (groundingChunks) and which sentence came from which page (groundingSupports). Only those pages are real
 * sources — links written in the text are never trusted.
 */
export type GroundedSource = { uri: string; title: string };
export type GroundedSupport = { text: string; sources: number[] };
export type GroundedAnswer = { text: string; sources: GroundedSource[]; supports: GroundedSupport[]; inputTokens?: number; outputTokens?: number };

export function isGeminiModel(model: Pick<ScaResolvedModel, "providerSlug" | "baseUrl">): boolean {
  return model.providerSlug === "gemini" || /generativelanguage\.googleapis\.com/i.test(model.baseUrl);
}

export function geminiGenerateUrl(baseUrl: string, modelKey: string): string {
  const nativeBase = baseUrl.replace(/\/openai\/?$/i, "").replace(/\/+$/, "") || "https://generativelanguage.googleapis.com/v1beta";
  return `${nativeBase}/models/${encodeURIComponent(modelKey.replace(/^models\//, ""))}:generateContent`;
}

type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[];
      groundingSupports?: { segment?: { text?: string }; groundingChunkIndices?: number[] }[];
    };
  }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
};

export function parseGroundedResponse(body: unknown): GroundedAnswer {
  const data = (body ?? {}) as GeminiResponse;
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
  const meta = candidate?.groundingMetadata;
  const sources = (meta?.groundingChunks ?? []).map((chunk) => ({ uri: chunk.web?.uri ?? "", title: chunk.web?.title ?? "" }));
  const supports = (meta?.groundingSupports ?? [])
    .map((support) => ({
      text: (support.segment?.text ?? "").trim(),
      sources: (support.groundingChunkIndices ?? []).filter((index) => Number.isInteger(index) && index >= 0 && index < sources.length),
    }))
    .filter((support) => support.text && support.sources.length > 0);
  return {
    text,
    sources,
    supports,
    inputTokens: data.usageMetadata?.promptTokenCount,
    outputTokens: data.usageMetadata?.candidatesTokenCount,
  };
}

/** Searching takes longer than one chat answer, so it has its own limit instead of the shared provider timeout. */
export const GEMINI_SEARCH_TIMEOUT_MS = 45_000;

/**
 * Thinking off: measured 5.6 s instead of 21 s for the same person, with nearly the same sources. A model that
 * refuses a zero thinking budget is asked again with its default.
 */
export async function geminiGroundedSearch(model: ScaResolvedModel, prompt: string, signal?: AbortSignal): Promise<GroundedAnswer> {
  const timeout = AbortSignal.timeout(GEMINI_SEARCH_TIMEOUT_MS);
  const limit = signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeout]) : timeout;
  const call = (thinkingOff: boolean) =>
    fetch(geminiGenerateUrl(model.baseUrl, resolveLiveModelKey(model.modelKey)), {
      method: "POST",
      signal: limit,
      headers: { "Content-Type": "application/json", "x-goog-api-key": model.apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.2, ...(thinkingOff ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
      }),
    });
  let response = await call(true);
  let body = (await response.json().catch(() => null)) as GeminiResponse | null;
  if (response.status === 400 && /thinking/i.test(body?.error?.message ?? "")) {
    response = await call(false);
    body = (await response.json().catch(() => null)) as GeminiResponse | null;
  }
  if (!response.ok) throw Object.assign(new Error(body?.error?.message || `HTTP ${response.status}`), { status: response.status });
  return parseGroundedResponse(body);
}

/**
 * Grounding links point at a Google redirect (vertexaisearch…/grounding-api-redirect/…); the page's own address is
 * in its Location header. Links that cannot be resolved are dropped.
 */
export async function resolveGroundingUri(uri: string): Promise<string | null> {
  if (!/grounding-api-redirect/.test(uri)) return uri || null;
  for (const method of ["HEAD", "GET"] as const) {
    const response = await fetch(uri, { method, redirect: "manual", signal: AbortSignal.timeout(5000) }).catch(() => null);
    const location = response?.headers.get("location");
    if (location) return location;
  }
  return null;
}
