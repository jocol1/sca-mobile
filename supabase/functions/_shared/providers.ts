export type ProviderId = "openai" | "gemini" | "anthropic";

export type ChatResult = { text: string; tokensIn: number; tokensOut: number };

export type VisionImage = { mimeType: string; base64: string };

type ChatInput = {
  provider: ProviderId;
  model: string;
  apiKey: string;
  baseUrl?: string;
  system: string;
  user: string;
  image?: VisionImage;
};

export async function chatJson(input: ChatInput): Promise<ChatResult> {
  if (input.provider === "openai") return openaiChat(input);
  if (input.provider === "gemini") return geminiChat(input);
  return anthropicChat(input);
}

async function openaiChat(input: ChatInput): Promise<ChatResult> {
  const base = (input.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const userContent = input.image
    ? [
        { type: "text", text: input.user },
        {
          type: "image_url",
          image_url: { url: `data:${input.image.mimeType};base64,${input.image.base64}` },
        },
      ]
    : input.user;
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: input.model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: userContent },
      ],
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `OpenAI lỗi ${res.status}`);
  return {
    text: body.choices?.[0]?.message?.content ?? "",
    tokensIn: body.usage?.prompt_tokens ?? 0,
    tokensOut: body.usage?.completion_tokens ?? 0,
  };
}

async function geminiChat(input: ChatInput): Promise<ChatResult> {
  const model = input.model || "gemini-2.0-flash";
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(input.apiKey)}`;
  const parts: Array<Record<string, unknown>> = [{ text: input.user }];
  if (input.image) {
    parts.push({
      inline_data: {
        mime_type: input.image.mimeType,
        data: input.image.base64,
      },
    });
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: input.system }] },
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `Gemini lỗi ${res.status}`);
  const text = body.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  return {
    text,
    tokensIn: body.usageMetadata?.promptTokenCount ?? 0,
    tokensOut: body.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

async function anthropicChat(input: ChatInput): Promise<ChatResult> {
  const content = input.image
    ? [
        {
          type: "image",
          source: {
            type: "base64",
            media_type: input.image.mimeType,
            data: input.image.base64,
          },
        },
        { type: "text", text: input.user },
      ]
    : input.user;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": input.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: input.model,
      max_tokens: 4000,
      temperature: 0.2,
      system: input.system,
      messages: [{ role: "user", content }],
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `Claude lỗi ${res.status}`);
  const text = Array.isArray(body.content) ? body.content.map((p: { text?: string }) => p.text ?? "").join("") : "";
  return {
    text,
    tokensIn: body.usage?.input_tokens ?? 0,
    tokensOut: body.usage?.output_tokens ?? 0,
  };
}

export async function pingProvider(input: Omit<ChatInput, "system" | "user" | "image">): Promise<string> {
  const result = await chatJson({
    ...input,
    system: 'Reply with JSON {"ok":true} only.',
    user: "ping",
  });
  return result.text.slice(0, 200);
}
