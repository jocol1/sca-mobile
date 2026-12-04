/** Grounded-answer parser only. Copied from smart-contact-ai/core/ai/adapters/geminiSearch.ts. The live Google Search call stays on the server (T1.1). */

export type GroundedSource = { uri: string; title: string };
export type GroundedSupport = { text: string; sources: number[] };
export type GroundedAnswer = { text: string; sources: GroundedSource[]; supports: GroundedSupport[]; inputTokens?: number; outputTokens?: number };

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
