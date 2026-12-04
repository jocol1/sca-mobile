import type { LibraryWebHit } from "./librarySummary.ts";
import { phoneSpellings } from "./person.ts";

/**
 * "Tìm trên mạng" for one person: public pages about them and their social profiles. The name alone matches many
 * namesakes, so queries add the company / title, and a hit is kept only when it carries the whole name.
 */
export const SOCIAL_NETWORKS = [
  { id: "facebook", label: "Facebook", hosts: ["facebook.com", "fb.com"] },
  { id: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
  { id: "instagram", label: "Instagram", hosts: ["instagram.com"] },
  { id: "tiktok", label: "TikTok", hosts: ["tiktok.com"] },
  { id: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { id: "x", label: "X (Twitter)", hosts: ["x.com", "twitter.com"] },
  { id: "zalo", label: "Zalo", hosts: ["zalo.me", "zalo.vn"] },
  { id: "threads", label: "Threads", hosts: ["threads.net", "threads.com"] },
] as const;

/** Well-known boards — any other public forum is still a forum if the URL looks like a thread. */
const FORUM_HOSTS = [
  "tinhte.vn",
  "webtretho.com",
  "reddit.com",
  "otofun.net",
  "otosaigon.com",
  "voz.vn",
  "vozforums.com",
  "vn-zoom.com",
  "diendanduan.com",
  "lamchame.com",
  "webtretho.vn",
];

export type SocialNetworkId = (typeof SOCIAL_NETWORKS)[number]["id"] | "forum";
/** `known`: other facts from the dossier (hometown, experience…) that tell this person apart from namesakes. */
export type PersonWebPerson = {
  name: string;
  company: string;
  title: string;
  known?: { label: string; value: string }[];
  /** Only when the user asks to search by phone too. */
  phone?: string;
};
/** `strong` = the page also names their company or title, so it is more likely the same person. */
export type PersonWebHit = LibraryWebHit & { network: SocialNetworkId | null; match: "strong" | "name" | null };
export type PersonWebResult = { web: PersonWebHit[]; social: PersonWebHit[] };

export const PERSON_WEB_MAX = 10;
export const PERSON_SOCIAL_PER_NETWORK = 3;
export const PERSON_FORUM_MAX = 10;

export function foldText(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\s+/g, " ").trim();
}

function hostIs(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function isForumUrl(url: string, host: string): boolean {
  if (FORUM_HOSTS.some((domain) => hostIs(host, domain))) return true;
  if (/(^|\.)(forums?|diendan|dien-dan|discourse)[^.]*\./i.test(host) || host.includes("forum") || host.includes("diendan")) return true;
  let path = "";
  try {
    path = new URL(url).pathname.toLowerCase();
  } catch {
    return false;
  }
  return /(^|\/)(showthread|viewtopic|viewforum|forumdisplay)(\.php)?(\/|$)/.test(path) || /(^|\/)(threads?|forums?)(\/|$)/.test(path);
}

export function networkOf(url: string): SocialNetworkId | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const network = SOCIAL_NETWORKS.find((item) => item.hosts.some((h) => hostIs(host, h)));
  if (network) return network.id;
  return isForumUrl(url, host) ? "forum" : null;
}

export function networkLabel(id: SocialNetworkId): string {
  if (id === "forum") return "Diễn đàn";
  return SOCIAL_NETWORKS.find((item) => item.id === id)?.label ?? id;
}

/** Web queries narrow the name by company (or title); social queries look on each network by name. */
export function personQueries(person: PersonWebPerson): { web: string[]; social: { network: SocialNetworkId; query: string }[] } {
  const name = person.name.trim();
  if (!name) return { web: [], social: [] };
  const quoted = `"${name}"`;
  // Short, plain queries find the most: a long position ("Giám đốc khối pháp chế; Trưởng ban…") matches nothing, and a
  // company name alone pulls in namesakes. So: company, the first words of the position, the field, and the bare name.
  const shortTitle = person.title.split(/[;,/]/)[0]!.trim().split(/s+/).slice(0, 6).join(" ");
  const sector = person.known?.find((fact) => fact.label === "Ngành")?.value.split(/[;,]/)[0]?.trim().slice(0, 30) ?? "";
  const web = [
    person.company.trim() ? `${quoted} "${person.company.trim()}"` : "",
    shortTitle ? `${quoted} ${shortTitle}` : "",
    sector ? `${quoted} ${sector}` : "",
    quoted,
  ].filter((query, index, all) => query && all.indexOf(query) === index);
  const social: { network: SocialNetworkId; query: string }[] = SOCIAL_NETWORKS.map((network) => ({
    network: network.id,
    query: `${quoted} site:${network.hosts[0]}`,
  }));
  social.push(
    { network: "forum", query: `${quoted} diễn đàn` },
    { network: "forum", query: `${quoted} (forum OR thảo luận OR inurl:showthread OR inurl:viewtopic OR inurl:thread)` },
  );
  // The number itself, as pages write it, and on Facebook.
  const spellings = person.phone ? phoneSpellings(person.phone).slice(0, 2) : [];
  if (spellings.length) {
    const phoneQuery = spellings.map((spelling) => `"${spelling}"`).join(" OR ");
    web.push(phoneQuery);
    social.push({ network: "facebook", query: `${phoneQuery} site:facebook.com` });
  }
  return { web, social };
}

const SOCIAL_FILL_NETWORKS = new Set<SocialNetworkId>(["facebook", "linkedin", "youtube", "tiktok", "zalo", "forum"]);

/** Extra site: queries after Gemini — Gemini usually returns news and skips social. One forum query covers all boards. */
export function personSocialFillQueries(person: PersonWebPerson, extra = ""): string[] {
  const extraBit = extra.trim();
  const seen = new Set<SocialNetworkId>();
  const queries: string[] = [];
  for (const item of personQueries(person).social) {
    if (!SOCIAL_FILL_NETWORKS.has(item.network) || seen.has(item.network)) continue;
    seen.add(item.network);
    queries.push(extraBit ? `${item.query} ${extraBit}` : item.query);
  }
  return queries;
}

function hitKey(url: string): string {
  return url.replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
}

/** Gemini news + dedicated social/forum hits, without duplicating a URL. */
export function mergePersonResults(base: PersonWebResult, extra: PersonWebResult): PersonWebResult {
  const seen = new Set([...base.web, ...base.social].map((hit) => hitKey(hit.url)));
  const take = (hits: PersonWebHit[]) =>
    hits.filter((hit) => {
      const key = hitKey(hit.url);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return {
    web: [...base.web, ...take(extra.web)].slice(0, PERSON_WEB_MAX),
    social: [...base.social, ...take(extra.social)],
  };
}

const VIETNAMESE_MARKS = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
const FILLER = new Set(["cong", "ty", "tnhh", "jsc", "group", "tap", "doan", "co", "ltd", "cổ", "phần", "công"]);

function words(text: string, fold: boolean): string[] {
  const lower = text.normalize("NFC").toLowerCase();
  return (fold ? foldText(lower) : lower).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * Does the page name the person, and does it also name their company / title? A page written with Vietnamese marks
 * is compared with marks (Hùng ≠ Hưng); one without (URLs, English pages) is compared without.
 */
/** `phrase` appears in `list` as consecutive words, in that order ("lê viễn đông" — not "pha lê" … "viễn" … "đông"). */
function hasPhrase(list: readonly string[], phrase: readonly string[]): boolean {
  if (phrase.length === 0) return false;
  for (let start = 0; start + phrase.length <= list.length; start += 1) {
    if (phrase.every((word, offset) => list[start + offset] === word)) return true;
  }
  return false;
}

/**
 * Does the page name the person (their whole name, written together), and does it also name their company / title?
 * A page that only shows their number is a weaker lead; one that also names them is a strong one.
 */
export function personMatch(hit: LibraryWebHit, person: PersonWebPerson): PersonWebHit["match"] {
  let url = hit.url;
  try {
    url = decodeURIComponent(hit.url);
  } catch {
    /* keep the raw URL */
  }
  const page = `${hit.title} ${hit.snippet}`;
  let numberOnPage = false;
  if (person.phone) {
    // Digits only, so "0901 234 567" and "+84 901234567" both count.
    const digits = `${page} ${url}`.replace(/\D/g, "");
    const local = phoneSpellings(person.phone)[0] ?? "";
    numberOnPage = local.length >= 9 && (digits.includes(local) || digits.includes(`84${local.slice(1)}`));
  }
  const fold = !VIETNAMESE_MARKS.test(page);
  const pageWords = words(page, fold);
  const urlWords = words(url, true);
  const named = hasPhrase(pageWords, words(person.name, fold)) || hasPhrase(urlWords, words(person.name, true));
  if (!named) return numberOnPage ? "name" : null;
  if (numberOnPage) return "strong";
  const text = new Set([...pageWords, ...urlWords]);
  const nameSet = new Set(words(person.name, fold));
  // A title like "Chủ tịch" is shared by many namesakes, so it only counts when the company is unknown.
  const context = words(person.company.trim() ? person.company : person.title, fold).filter(
    (word) => word.length >= 3 && !FILLER.has(word) && !FILLER.has(foldText(word)) && !nameSet.has(word),
  );
  return context.some((word) => text.has(word)) ? "strong" : "name";
}

/** Keeps hits that name the person, splits them into pages and social profiles, strong matches first. */
export function rankPersonHits(hits: readonly LibraryWebHit[], person: PersonWebPerson): PersonWebResult {
  const seen = new Set<string>();
  const kept: PersonWebHit[] = [];
  for (const hit of hits) {
    const key = hit.url.replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) continue;
    const match = personMatch(hit, person);
    if (!match) continue;
    seen.add(key);
    kept.push({ ...hit, network: networkOf(hit.url), match });
  }
  const order = (hit: PersonWebHit) => (hit.match === "strong" ? 0 : 1);
  const web = kept.filter((hit) => !hit.network).sort((a, b) => order(a) - order(b)).slice(0, PERSON_WEB_MAX);
  const perNetwork = new Map<string, number>();
  const social = kept
    .filter((hit) => hit.network)
    .sort((a, b) => order(a) - order(b))
    .filter((hit) => {
      const cap = hit.network === "forum" ? PERSON_FORUM_MAX : PERSON_SOCIAL_PER_NETWORK;
      const count = perNetwork.get(hit.network!) ?? 0;
      perNetwork.set(hit.network!, count + 1);
      return count < cap;
    });
  return { web, social };
}

/** A free-text search: nothing is filtered, only tagged by network. */
export function tagWebHits(hits: readonly LibraryWebHit[]): PersonWebResult {
  const tagged = hits.map((hit) => ({ ...hit, network: networkOf(hit.url), match: null }));
  return { web: tagged.filter((hit) => !hit.network), social: tagged.filter((hit) => hit.network) };
}

// ── Gemini + Google Search ────────────────────────────────────────────────────────────

/** Gemini searches Google itself; the answer is one tagged line per source so each grounded page gets a verdict. */
export function personAiPrompt(person: PersonWebPerson, extra = ""): string {
  const facts = [
    `- Tên: ${person.name}`,
    person.company ? `- Đơn vị làm việc: ${person.company}` : "",
    person.title ? `- Chức vụ: ${person.title}` : "",
    ...(person.known ?? []).map((fact) => `- ${fact.label}: ${fact.value}`),
    person.phone ? `- Số điện thoại: ${phoneSpellings(person.phone).join(" / ")}` : "",
  ].filter(Boolean);
  return [
    "Dùng Google Search để tìm thông tin CÔNG KHAI về đúng một người:",
    ...facts,
    extra.trim() ? `Người dùng muốn tìm thêm: ${extra.trim()}` : "",
    "Phải tìm cả BA nhóm, không chỉ báo chí:",
    "1) Báo / web tin tức, hồ sơ doanh nghiệp, phỏng vấn.",
    "2) Mạng xã hội của chính người này: Facebook, LinkedIn, Instagram, TikTok, YouTube, X, Threads, Zalo OA, website cá nhân. Tìm site:facebook.com, site:linkedin.com, site:tiktok.com, …",
    "3) Mọi diễn đàn công khai, không giới hạn site: diễn đàn Việt, diễn đàn ngành, địa phương, Reddit, Discourse, phpBB, XenForo, vBulletin, thread trên trang trường / hiệp hội. Tìm: \"tên\" diễn đàn, \"tên\" forum, \"tên\" thảo luận, inurl:showthread, inurl:viewtopic, inurl:thread, inurl:topic. Ghi mọi bài thread tìm được, kể cả diễn đàn nhỏ — không chỉ Tinh tế hay Reddit.",
    "Tìm nhiều lần: tên + đơn vị, tên + chức vụ, tên + quê quán / nơi ở, tên + nghề, tên + từng mạng xã hội, tên + diễn đàn. Nếu không thấy hồ sơ MXH hoặc bài diễn đàn thì nói rõ trong SUMMARY — đừng chỉ trả về tin tức.",
    person.phone
      ? "Tìm cả theo số điện thoại (mọi cách viết ở trên): trang Facebook, fanpage, trang doanh nghiệp, tin rao, danh bạ công khai có đăng số này. Trang có đúng số này là [SURE]."
      : "",
    "Dùng mọi thông tin đã biết ở trên (đơn vị làm việc, quê quán, nghề, kinh nghiệm) để nhận ra đúng người. Chỉ ghi nguồn bạn thật sự tìm thấy. Người trùng tên mà khác đơn vị / nghề / quê quán / năm sinh là người khác. Không bịa, không đoán link.",
    "Chỉ liệt kê trang CÓ NHẮC TỚI người này. Trang chung về đơn vị, địa phương, ngành mà không nhắc tên họ thì không ghi. Không tìm thấy gì thì chỉ viết SUMMARY nói rõ là không tìm thấy.",
    "Trả lời đúng định dạng này, không markdown:",
    "SUMMARY: 2–3 câu người này là ai theo các nguồn (để trống nếu không có gì chắc chắn).",
    "Mỗi nguồn một dòng:",
    "[SURE] <tiêu đề ngắn> — <điều nguồn nói về người này>   ← khớp đơn vị / chức vụ / quê quán / nghề",
    "[MAYBE] <tiêu đề ngắn> — <điều nguồn nói>   ← chỉ trùng tên, chưa chắc",
    "[OTHER] <tiêu đề ngắn> — <vì sao là người khác>   ← rõ là người khác (khác năm sinh, công ty, địa phương)",
    "Giữ nguyên SUMMARY:, [SURE], [MAYBE], [OTHER].",
  ]
    .filter(Boolean)
    .join("\n");
}

type GroundedLike = { text: string; sources: { uri: string; title: string }[]; supports: { text: string; sources: number[] }[] };

function lineOf(text: string, segment: string): string {
  const at = text.indexOf(segment);
  if (at < 0) return segment;
  const start = text.lastIndexOf("\n", at) + 1;
  const end = text.indexOf("\n", at + segment.length);
  return text.slice(start, end < 0 ? undefined : end).trim();
}

/**
 * Grounded pages → hits. `resolved[i]` is the real address of source i (null = unresolved, dropped). A page cited by a
 * [SURE] line is a strong match, an [OTHER] one (a namesake) is dropped, and a page no line cites is only background
 * Gemini read — dropped too, so "nothing found" stays empty.
 */
export function groundedToPersonResult(answer: GroundedLike, resolved: readonly (string | null)[]): PersonWebResult & { summary: string } {
  const summary = (answer.text.match(/SUMMARY:\s*([\s\S]*?)(?=\n\s*\[(?:SURE|MAYBE|OTHER)\]|$)/i)?.[1] ?? "").trim().slice(0, 600);
  const verdict = new Map<number, { sure: boolean; line: string }>();
  const other = new Set<number>();
  for (const support of answer.supports) {
    const line = lineOf(answer.text, support.text);
    const tag = line.match(/^\[(SURE|MAYBE|OTHER)\]/i)?.[1]?.toUpperCase();
    if (!tag) continue;
    if (tag === "OTHER") {
      support.sources.forEach((index) => other.add(index));
      continue;
    }
    for (const index of support.sources) {
      const prev = verdict.get(index);
      if (!prev || (!prev.sure && tag === "SURE")) verdict.set(index, { sure: tag === "SURE", line: line.replace(/^\[(SURE|MAYBE)\]\s*/i, "") });
    }
  }
  const seen = new Set<string>();
  const hits: PersonWebHit[] = [];
  answer.sources.forEach((source, index) => {
    const url = resolved[index];
    const found = verdict.get(index);
    // A namesake the AI ruled out is dropped, unless another line is sure the page is this person.
    if (!url || !found || (other.has(index) && !found.sure)) return;
    const key = url.replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const line = found?.line ?? "";
    const cut = line.indexOf(" — ");
    hits.push({
      title: (cut > 0 ? line.slice(0, cut) : "").trim().slice(0, 160) || source.title || url,
      url,
      snippet: (cut > 0 ? line.slice(cut + 3) : line).trim().slice(0, 300),
      network: networkOf(url),
      match: found?.sure ? "strong" : "name",
    });
  });
  const order = (hit: PersonWebHit) => (hit.match === "strong" ? 0 : 1);
  hits.sort((a, b) => order(a) - order(b));
  return { summary, web: hits.filter((hit) => !hit.network), social: hits.filter((hit) => hit.network) };
}

/** Dossier fields that help tell this person apart; the hometown lives in the personal note. */
const KNOWN_FIELDS = [
  ["birth_date", "Ngày sinh"],
  ["hometown", "Quê quán"],
  ["personal_note", "Ghi chú cá nhân (có thể có quê quán, nơi ở)"],
  ["sector", "Ngành"],
  ["experience", "Kinh nghiệm / nghề"],
  ["position", "Vị thế"],
  ["achievement", "Thành tựu"],
  ["capability", "Năng lực"],
] as const;

export function personKnownFacts(fields: readonly { key: string; value: unknown }[] | null | undefined): { label: string; value: string }[] {
  return KNOWN_FIELDS.flatMap(([key, label]) => {
    const values = (fields ?? []).filter((field) => field.key === key && typeof field.value === "string" && field.value.trim()).map((field) => (field.value as string).trim());
    const value = [...new Set(values)].join("; ").replace(/\s+/g, " ").slice(0, 240);
    return value ? [{ label, value }] : [];
  });
}
