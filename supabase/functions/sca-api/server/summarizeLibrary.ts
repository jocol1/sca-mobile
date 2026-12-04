import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { extractText, getDocumentProxy } from "https://esm.sh/unpdf@1.6.2";
import { dispatchChat, dispatchVisionExtract } from "../../_shared/ai.ts";
import { resolveBinding } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import {
  LIBRARY_SOURCE_MAX,
  SCA_LIBRARY_SUMMARY_PROMPT,
  htmlToPlain,
  isPublicHttpUrl,
  librarySourceMeta,
  parseBraveJson,
  parseDuckDuckGoHtml,
  parseLibrarySummary,
  parseSerperJson,
  type LibraryWebHit,
} from "../../_shared/sca/core/librarySummary.ts";
import { geminiGroundedSearch, isGeminiModel, resolveGroundingUri } from "./geminiSearch.ts";
import { currentReplyLanguage, replyInstruction } from "../../_shared/ai.ts";
import {
  groundedToPersonResult,
  mergePersonResults,
  personAiPrompt,
  personQueries,
  personSocialFillQueries,
  rankPersonHits,
  tagWebHits,
  type PersonWebPerson,
  type PersonWebResult,
} from "../../_shared/sca/core/personWeb.ts";
import type { ScaLibraryItem } from "../../_shared/sca/core/library.ts";
import { LIBRARY_BUCKET } from "../../_shared/sca/core/library.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";
import { getLibraryItem, updateLibraryItem } from "./libraryRepo.ts";

const OCR_PROMPT = "Extract all visible text from this image. Return plain text only. Keep Vietnamese if present.";

async function fetchPublicPageText(url: string): Promise<string> {
  if (!isPublicHttpUrl(url)) return "";
  // shortcut: no redirect follow, so a 30x to an internal host is not fetched
  const response = await fetch(url, {
    redirect: "error",
    headers: { Accept: "text/html,text/plain;q=0.9", "User-Agent": "SmartContactLibrary/1" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) return "";
  const mime = response.headers.get("content-type") ?? "";
  if (!mime.includes("text/") && !mime.includes("html") && !mime.includes("json")) return "";
  const raw = (await response.text()).slice(0, LIBRARY_SOURCE_MAX * 2);
  return mime.includes("html") ? htmlToPlain(raw) : raw.trim();
}

async function extractStoredFileText(client: SupabaseClient, item: ScaLibraryItem): Promise<string> {
  if (!item.storagePath) return "";
  const mime = item.mime.toLowerCase();
  const name = item.fileName.toLowerCase();
  const isPdf = mime.includes("pdf") || name.endsWith(".pdf");
  const isText = mime.startsWith("text/") || name.endsWith(".txt");
  // shortcut: scanned PDFs with no text layer skip OCR; rasterize pages if users need it
  if (!isPdf && !isText) return "";
  const { data, error } = await client.storage.from(LIBRARY_BUCKET).download(item.storagePath);
  if (error || !data) return "";
  const bytes = Buffer.from(await data.arrayBuffer());
  if (isText) return bytes.toString("utf8").replace(/^\uFEFF/, "").trim();
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: true });
    const joined = Array.isArray(text) ? text.join("\n") : text;
    return joined.replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

export async function summarizeLibraryItem(
  userClient: SupabaseClient,
  admin: SupabaseClient,
  userId: string,
  itemId: string,
): Promise<ScaLibraryItem> {
  const item = await getLibraryItem(userClient, userId, itemId);
  if (!item) throw new Error("Không tìm thấy tài liệu này.");
  const parts = [librarySourceMeta(item)];
  if ((item.kind === "link" || item.kind === "article") && item.url) {
    const page = await fetchPublicPageText(item.url);
    if (page) parts.push("[nội dung]", page);
  }
  if (item.storagePath) {
    const fileText = await extractStoredFileText(userClient, item);
    if (fileText) parts.push("[file]", fileText);
    else {
      const ocr = await ocrStoredImage(userClient, admin, userId, item);
      if (ocr) parts.push("[ocr]", ocr);
    }
  }
  const source = parts.join("\n").slice(0, LIBRARY_SOURCE_MAX).trim();
  if (source.length < 8) throw new Error("Chưa có nội dung để tóm tắt.");
  const stage = await requireSmartContactChatStage(admin);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const chat = await dispatchChat(
        model,
        [
          { role: "system", content: SCA_LIBRARY_SUMMARY_PROMPT },
          { role: "user", content: source },
        ],
        { json: true, maxTokens: 700, signal },
      );
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-library-summary:${item.id}:${source}`, userId },
  );
  return updateLibraryItem(userClient, userId, item.id, { aiSummary: parseLibrarySummary(generated.value) });
}

async function ocrStoredImage(
  client: SupabaseClient,
  admin: SupabaseClient,
  userId: string,
  item: ScaLibraryItem,
): Promise<string> {
  if (!item.storagePath) return "";
  const mime = item.mime.toLowerCase() || "image/jpeg";
  if (item.kind !== "image" && !mime.startsWith("image/")) return "";
  const binding = await resolveBinding(admin, "extract").catch(() => null);
  if (!binding?.primary) return "";
  const { data, error } = await client.storage.from(LIBRARY_BUCKET).download(item.storagePath);
  if (error || !data) return "";
  const bytes = Buffer.from(await data.arrayBuffer());
  if (bytes.length > 5 * 1024 * 1024) return "";
  const extracted = await runStage(
    admin,
    "extract",
    async (model, signal) => {
      const res = await dispatchVisionExtract(model, bytes.toString("base64"), { prompt: OCR_PROMPT, mimeType: mime, json: false, signal });
      return { value: res.text };
    },
    { promptForHash: `sca-library-ocr:${item.id}`, userId },
  ).catch(() => null);
  return extracted?.value.trim() ?? "";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const SEARCH_FAILED = "Không tìm được trên web. Thử lại hoặc dán link.";

/**
 * Search provider for "Tìm trên mạng". With a key in the server env it uses a real search API:
 *   SCA_WEB_SEARCH_PROVIDER=serper|brave   SCA_WEB_SEARCH_API_KEY=<key>
 * (provider defaults to serper when only the key is set). Without a key it falls back to DuckDuckGo's HTML page,
 * which throttles quickly and is meant for development only.
 */
type WebSearchProvider = "serper" | "brave" | "duckduckgo";

function webSearchConfig(): { provider: WebSearchProvider; key: string } {
  const key = process.env.SCA_WEB_SEARCH_API_KEY?.trim() ?? "";
  if (!key) return { provider: "duckduckgo", key: "" };
  return { provider: process.env.SCA_WEB_SEARCH_PROVIDER?.trim().toLowerCase() === "brave" ? "brave" : "serper", key };
}

async function fetchSerper(query: string, max: number, key: string): Promise<LibraryWebHit[]> {
  const response = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, gl: "vn", hl: "vi", num: max }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!response?.ok) throw new Error(SEARCH_FAILED);
  return parseSerperJson(await response.json().catch(() => null), max);
}

async function fetchBrave(query: string, max: number, key: string): Promise<LibraryWebHit[]> {
  const params = new URLSearchParams({ q: query, count: String(Math.min(max, 20)), country: "VN", search_lang: "vi" });
  const response = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
    headers: { "X-Subscription-Token": key, Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!response?.ok) throw new Error(SEARCH_FAILED);
  return parseBraveJson(await response.json().catch(() => null), max);
}

/** DuckDuckGo answers 202 (no results) when asked too fast; one paced retry, then give up on that query. */
async function fetchDuckDuckGo(query: string, max: number): Promise<LibraryWebHit[]> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      redirect: "error",
      headers: {
        Accept: "text/html",
        "User-Agent": "SmartContactLibrary/1",
      },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (response?.status === 200) return parseDuckDuckGoHtml(await response.text(), max);
    if (response?.status !== 202) break;
    await sleep(1500);
  }
  throw new Error(SEARCH_FAILED);
}

function webSearch(query: string, max: number): Promise<LibraryWebHit[]> {
  const { provider, key } = webSearchConfig();
  if (provider === "serper") return fetchSerper(query, max, key);
  if (provider === "brave") return fetchBrave(query, max, key);
  return fetchDuckDuckGo(query, max);
}

/** Free-text search, tagged by social network. */
export async function searchLibraryWeb(query: string): Promise<PersonWebResult> {
  const q = query.trim().slice(0, 200);
  if (!q) return { web: [], social: [] };
  return tagWebHits(await webSearch(q, 12));
}

async function searchHits(queries: string[]): Promise<{ hits: LibraryWebHit[]; failed: boolean }> {
  if (queries.length === 0) return { hits: [], failed: false };
  let runs: PromiseSettledResult<LibraryWebHit[]>[];
  if (webSearchConfig().provider === "duckduckgo") {
    // One query at a time: DuckDuckGo throttles parallel queries. Two in a row refused means it is blocking this
    // server: stop there instead of making every search wait for the rest.
    runs = [];
    let refused = 0;
    for (const query of queries) {
      const [run] = await Promise.allSettled([webSearch(query, 8)]);
      runs.push(run!);
      refused = run!.status === "rejected" ? refused + 1 : 0;
      if (refused >= 2) break;
      await sleep(400);
    }
  } else {
    runs = await Promise.allSettled(queries.map((query) => webSearch(query, 8)));
  }
  return {
    hits: runs.flatMap((run) => (run.status === "fulfilled" ? run.value : [])),
    failed: runs.every((run) => run.status === "rejected"),
  };
}

/** Public pages about this person and their social profiles; one failed query does not stop the others. */
export async function searchPersonWeb(person: PersonWebPerson): Promise<PersonWebResult> {
  const planned = personQueries(person);
  const { hits, failed } = await searchHits([...planned.web, ...planned.social.map((item) => item.query)]);
  if (hits.length === 0 && failed) throw new Error(SEARCH_FAILED);
  return rankPersonHits(hits, person);
}

/** Facebook / LinkedIn / YouTube / TikTok / Zalo / forums — Gemini's news pass usually skips these. */
async function searchPersonSocial(person: PersonWebPerson, extra = ""): Promise<PersonWebResult> {
  const { hits } = await searchHits(personSocialFillQueries(person, extra));
  return { web: [], social: rankPersonHits(hits, person).social };
}

export type PersonOnlineResult = PersonWebResult & { summary: string; via: "gemini" | "search" };

/** Same person, same extra words, same language → same answer for a while (each Gemini search is billed). */
const ONLINE_CACHE_MS = 6 * 60 * 60_000;
const onlineCache = new Map<string, { at: number; value: PersonOnlineResult }>();

class NotGeminiError extends Error {}

function rememberOnline(key: string, value: PersonOnlineResult): PersonOnlineResult {
  if (onlineCache.size > 200) onlineCache.delete(onlineCache.keys().next().value!);
  onlineCache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * Pages about the person from the search API (news, profiles, interviews): Gemini cites only a few, so these fill
 * the list up. Name-based queries only — the phone is already part of Gemini's search.
 */
async function searchPersonWebFill(person: PersonWebPerson, extra = ""): Promise<PersonWebResult> {
  const extraBit = extra.trim();
  const queries = personQueries({ ...person, phone: undefined }).web.map((query) => (extraBit ? `${query} ${extraBit}` : query));
  const { hits } = await searchHits(queries);
  return { web: rankPersonHits(hits, person).web, social: [] };
}

/** Gemini's answer plus the pages and social profiles the search API finds (run together; either may fail alone). */
async function withSocialFill(found: PersonOnlineResult, person: PersonWebPerson, extra: string): Promise<PersonOnlineResult> {
  const [social, web] = await Promise.allSettled([searchPersonSocial(person, extra), searchPersonWebFill(person, extra)]);
  let merged: PersonWebResult = found;
  if (web.status === "fulfilled") merged = mergePersonResults(merged, web.value);
  if (social.status === "fulfilled") merged = mergePersonResults(merged, social.value);
  return { ...merged, summary: found.summary, via: found.via };
}

export async function searchPersonOnline(
  admin: SupabaseClient | null,
  userId: string,
  person: PersonWebPerson,
  extra = "",
): Promise<PersonOnlineResult> {
  const cacheKey = JSON.stringify(["v6", person.name, person.company, person.title, person.known ?? [], person.phone ?? "", extra.trim()]);
  if (admin) {
    try {
      const lang = currentReplyLanguage();
      const key = `${cacheKey}|${lang}`;
      const cached = onlineCache.get(key);
      if (cached && Date.now() - cached.at < ONLINE_CACHE_MS) return cached.value;
      const stage = await requireSmartContactChatStage(admin);
      const run = await runStage(
        admin,
        stage,
        async (model, signal) => {
          if (!isGeminiModel(model)) throw new NotGeminiError("not gemini");
          const prompt = [personAiPrompt(person, extra), lang === "vi" ? "" : replyInstruction(lang)].filter(Boolean).join("\n\n");
          const answer = await geminiGroundedSearch(model, prompt, signal);
          const resolved = await Promise.all(answer.sources.map((source) => resolveGroundingUri(source.uri).catch(() => null)));
          const value: PersonOnlineResult = { ...groundedToPersonResult(answer, resolved), via: "gemini" };
          return { value, inputTokens: answer.inputTokens, outputTokens: answer.outputTokens };
        },
        { promptForHash: `sca-person-web:${cacheKey}`, userId, timeoutMs: 55_000 },
      );
      if (run.value.web.length + run.value.social.length > 0 || run.value.summary) {
        return rememberOnline(key, await withSocialFill(run.value, person, extra));
      }
    } catch {
      /* not Gemini, not configured or failed: plain search below */
    }
  }
  // Extra words still have to find this person: pages without their whole name are dropped, like the person search.
  const plain = extra.trim() ? rankPersonHits(await webSearch(`"${person.name}" ${extra.trim()}`, 12), person) : await searchPersonWeb(person);
  return { ...plain, summary: "", via: "search" };
}
