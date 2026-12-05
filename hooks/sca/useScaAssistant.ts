import { SOURCES_KEY } from "@/lib/sca/sources";
import { scaRequest } from "@/lib/sca/http";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { claimChatbot, setChatbotTakeoverOpen, useChatbotTakeover } from "@/lib/sca/chatbotTakeover";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import type { ScaAgentProposal } from "@/lib/sca/vendor/agentTypes";
import { useScaAssistantRequest } from "@/lib/sca/assistantBridge";
import { detectIntent, type ScaIntent } from "@/lib/sca/core/intent";
import { dossierHeadline } from "@/lib/sca/core/person";
import { mergeSearches, searchDossiers, sourceHitKey, type ScaSourceHit } from "@/lib/sca/core/search";
import type { ScaDossier } from "@/lib/sca/types";
import { SCA_DOSSIERS_KEY } from "./useScaDossierList";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

const SCA_CHATBOT_OWNER = "sca";
/** Floating FAB mascot while SCA holds the global chatbot button. */
const SCA_FAB_IMAGE = "/images/sca/smart-ai-chatbot.jpg";

type PromoteCode = "need_identity" | "pending_dup" | "not_found" | "save_failed";

/** Same row messages as "Chuyển sang Smart" in Contact Sources. */
const PROMOTE_ERROR_KEY: Record<PromoteCode, "promoteNeedIdentity" | "promoteNeedDup" | "promoteNotFound" | "promoteSaveFailed"> = {
  need_identity: "promoteNeedIdentity",
  pending_dup: "promoteNeedDup",
  not_found: "promoteNotFound",
  save_failed: "promoteSaveFailed",
};

/** Where quick search looks first: SCA contacts ("smart") or Contact Sources ("source"). */
export type ScaSearchPlace = "smart" | "source";

export type ScaAssistantMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** What this turn was understood as; an assistant reply can be re-run as another intent. */
  intent?: ScaIntent;
  /** The user's words this reply answers, for "change to…" and "widen". */
  query?: string;
  people?: ScaDossier[];
  /** Contact Sources people. */
  sources?: ScaSourceHit[];
  /** Why each suggested person fits, by dossier id (opportunity). */
  reasons?: Record<string, string>;
  /** "Tìm bên …": the same words (and synonyms) can be searched in the other place. */
  expand?: ScaExpand;
  /** What an assistant turn did ("searched X in Sources: 9 people…"), sent back so follow-ups have context. */
  summary?: string;
  /** Cards moved from the chat: a Source contact added to Smart (with its dossier), or a dossier sent back. */
  moved?: Record<string, ScaCardMove>;
  /** Write proposal from Chat AI — user must confirm before it runs. */
  proposal?: ScaAgentProposal;
  /** Changes the agent prepared this turn, one confirm card each. */
  proposals?: ScaAgentProposal[];
  error?: boolean;
};

export type ScaExpand = { query: string; to: ScaSearchPlace; keywords?: string[] };
export type ScaCardMove = { to: "smart"; dossierId: string } | { to: "source" } | { busy: true } | { error: string };

/** Server agent reply (app/api/sca/assistant): text, people it looked up, and changes waiting for confirmation. */
type AgentReply = {
  reply: string;
  summary: string;
  proposals?: ScaAgentProposal[];
  people?: ScaDossier[];
  sources?: ScaSourceHit[];
  reasons?: Record<string, string>;
};

class AgentUnavailable extends Error {}

async function askAgent(body: unknown): Promise<AgentReply> {
  const response = await scaRequest("/api/sca/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as (AgentReply & { error?: string }) | null;
  if (response.status === 503) throw new AgentUnavailable(data?.error ?? "");
  if (!response.ok || !data) throw new Error(scaErrorText(data?.error, "errorGeneric"));
  return data;
}

type Reply = Omit<ScaAssistantMessage, "id" | "role" | "intent" | "query">;

/** A past turn as the model should see it: the reply plus who was suggested and why. */
function opportunityTurnText(message: ScaAssistantMessage): string {
  const people = (message.people ?? []).map((dossier) => {
    const reason = message.reasons?.[dossier.id];
    return `- ${dossierHeadline(dossier)} (id ${dossier.id})${reason ? `: ${reason}` : ""}`;
  });
  return people.length > 0 ? `${message.text}\nĐã gợi ý:\n${people.join("\n")}` : message.text;
}

type UseScaAssistantInput = {
  /** People already loaded for the list; quick search runs over these, no AI. */
  dossiers: ScaDossier[];
  /** The page the user is on decides where search looks first. */
  searchPlace: ScaSearchPlace;
  /** Split the note with AI and put it in the form; resolves to the reply shown in chat. */
  onAddNote: (note: string) => Promise<string>;
  /** The Smart profile on screen, so write requests ("thêm thông tin cho thầy này") target it. */
  openProfile?: { id: string; name: string } | null;
};

async function postJson<T>(url: string, body: unknown, fallback: string): Promise<T> {
  const response = await scaRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error || fallback);
  return data;
}

/**
 * One conversation for the whole SCA section. Each message is routed by its wording
 * (search / add contact / opportunity); state lives above the screens, so closing never loses it.
 */
export function useScaAssistant({ dossiers, searchPlace, onAddNote, openProfile = null }: UseScaAssistantInput) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // The global chatbot button opens this assistant while SCA is on screen.
  const takeover = useChatbotTakeover();
  const open = takeover.owner === SCA_CHATBOT_OWNER && takeover.open;
  useEffect(() => claimChatbot(SCA_CHATBOT_OWNER, { fabImageUrl: SCA_FAB_IMAGE }), []);
  const [messages, setMessages] = useState<ScaAssistantMessage[]>([]);
  const [busy, setBusy] = useState(false);
  /** Set by "Hỏi cơ hội" / "AI" buttons: the next message goes to that intent instead of being guessed. */
  const [pinned, setPinned] = useState<ScaIntent | null>(null);
  const request = useScaAssistantRequest();
  useEffect(() => {
    if (request.seq > 0) setPinned(request.mode);
  }, [request]);
  const seq = useRef(0);

  const push = useCallback((message: Omit<ScaAssistantMessage, "id">) => {
    seq.current += 1;
    const next = { ...message, id: `m${seq.current}` };
    setMessages((current) => [...current, next]);
  }, []);

  /** One place, the words plus any synonyms; always offers the other place as a next step. */
  const searchIn = useCallback(
    async (place: ScaSearchPlace, query: string, keywords: string[] = [], offerOther = true): Promise<Reply> => {
      const other: ScaSearchPlace = place === "smart" ? "source" : "smart";
      let found = 0;
      let exact = false;
      let reply: Reply;
      if (place === "smart") {
        const result = mergeSearches(
          [query, ...keywords].map((words) => {
            const hit = searchDossiers(dossiers, words);
            return { items: hit.dossiers, exact: hit.exact };
          }),
          (dossier) => dossier.id,
        );
        found = result.items.length;
        exact = result.exact;
        reply = { text: "", people: result.items };
      } else {
        const result = await postJson<{ hits: ScaSourceHit[]; exact: boolean }>(
          "/api/sca/search",
          { query, keywords },
          t("sca", "searchSourcesFailed"),
        );
        found = result.hits.length;
        exact = result.exact;
        reply = { text: "", sources: result.hits };
      }
      const text =
        found === 0
          ? t("sca", `searchNoneIn_${place}`)
          : t("sca", exact ? `searchFoundIn_${place}` : "searchPartial").replace("{n}", String(found));
      const expand = offerOther ? { query, to: other, ...(keywords.length ? { keywords } : {}) } : undefined;
      return { ...reply, text, expand };
    },
    [dossiers, t],
  );

  const answer = useCallback(
    async (intent: ScaIntent, query: string, history: ScaAssistantMessage[]): Promise<Reply> => {
      if (intent === "search") return searchIn(searchPlace, query);
      if (intent === "add") return { text: await onAddNote(query) };
      // Follow-ups ("why him?") need what was said and who was suggested before.
      const turns = history
        .filter((item) => item.intent === "opportunity" && !item.error)
        .map((item) => ({ role: item.role, content: item.role === "assistant" ? opportunityTurnText(item) : item.text }));
      const data = await postJson<{ reply?: string; people?: { dossier: ScaDossier; reason: string }[] }>(
        "/api/sca/opportunity",
        { query, history: turns },
        t("sca", "assistantFailed"),
      );
      const picked = data.people ?? [];
      return {
        text: data.reply || t("sca", "opportunityEmpty"),
        people: picked.map((item) => item.dossier),
        reasons: Object.fromEntries(picked.map((item) => [item.dossier.id, item.reason])),
      };
    },
    [searchIn, searchPlace, onAddNote, t],
  );

  const run = useCallback(
    async (intent: ScaIntent, query: string, history: ScaAssistantMessage[]) => {
      setBusy(true);
      try {
        push({ role: "assistant", intent, query, ...(await answer(intent, query, history)) });
      } catch (err) {
        push({ role: "assistant", intent, query, text: err instanceof Error ? err.message : t("sca", "assistantFailed"), error: true });
      } finally {
        setBusy(false);
      }
    },
    [answer, push, t],
  );

  /** Rule-based routing: used when a button pinned the intent, or when AI is not configured. */
  const sendByRules = useCallback(
    async (text: string, intent: ScaIntent | null) => {
      const previous = [...messages].reverse().find((item) => item.role === "assistant")?.intent ?? null;
      const chosen = intent ?? detectIntent(text, previous);
      push({ role: "user", text, intent: chosen });
      await run(chosen, text, messages);
    },
    [messages, push, run],
  );

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      const forced = pinned;
      setPinned(null);
      // "Bổ sung" on an open profile goes to the agent, which proposes the change instead of saving it.
      if (forced && !(forced === "add" && openProfile)) {
        await sendByRules(text, forced);
        return;
      }
      // AI reads the conversation, including what earlier turns searched and found, and picks what to do.
      const history = messages
        .filter((item) => !item.error)
        .map((item) => ({ role: item.role, text: item.text, summary: item.summary }));
      push({ role: "user", text });
      setBusy(true);
      try {
        // One agent: it looks people up with tools and turns every change into a card to confirm.
        const reply = await askAgent({ message: text, place: searchPlace, history, openProfile });
        const proposals = reply.proposals ?? [];
        push({
          role: "assistant",
          text: reply.reply,
          summary: reply.summary,
          ...(proposals.length > 0 ? { proposals } : {}),
          ...(reply.people?.length ? { people: reply.people } : {}),
          ...(reply.sources?.length ? { sources: reply.sources } : {}),
          ...(reply.reasons ? { reasons: reply.reasons } : {}),
        });
      } catch (err) {
        if (err instanceof AgentUnavailable) {
          // No AI configured: drop the plain user bubble and answer by rules instead.
          setMessages((current) => current.slice(0, -1));
          setBusy(false);
          await sendByRules(text, null);
          return;
        }
        push({ role: "assistant", text: err instanceof Error ? err.message : t("sca", "assistantFailed"), error: true });
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, pinned, push, searchPlace, sendByRules, openProfile, t],
  );

  /** "Đổi sang…": answer the same words as another intent. */
  const rerun = useCallback(
    async (messageId: string, intent: ScaIntent) => {
      const source = messages.find((item) => item.id === messageId);
      if (!source?.query || busy) return;
      await run(intent, source.query, messages);
    },
    [busy, messages, run],
  );

  const expandSearch = useCallback(
    async (messageId: string) => {
      const source = messages.find((item) => item.id === messageId)?.expand;
      if (!source || busy) return;
      // The button is used once; the widened answer follows as its own message.
      setMessages((current) => current.map((item) => (item.id === messageId ? { ...item, expand: undefined } : item)));
      setBusy(true);
      try {
        const reply = await searchIn(source.to, source.query, source.keywords ?? [], false);
        push({
          role: "assistant",
          intent: "search",
          query: source.query,
          ...reply,
          summary: `Tìm "${source.query}" trong ${source.to === "smart" ? "Liên hệ SCA" : "Nguồn liên hệ"}: ${
            (reply.people?.length ?? 0) + (reply.sources?.length ?? 0)
          } người.`,
        });
      } catch (err) {
        push({ role: "assistant", intent: "search", text: err instanceof Error ? err.message : t("sca", "assistantFailed"), error: true });
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, searchIn, push, t],
  );

  /** A confirmed (or failed) card is noted on its turn, so the next turn knows what really happened. */
  const noteProposalResult = useCallback((messageId: string, outcome: string) => {
    setMessages((current) =>
      current.map((item) =>
        item.id === messageId ? { ...item, summary: [item.summary, `Kết quả: ${outcome}`].filter(Boolean).join(" ") } : item,
      ),
    );
  }, []);

  const setMove = useCallback((messageId: string, key: string, move: ScaCardMove) => {
    setMessages((current) =>
      current.map((item) => (item.id === messageId ? { ...item, moved: { ...item.moved, [key]: move } } : item)),
    );
  }, []);

  const refreshLists = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY }),
      // Contact Sources lists (and which of them are already Smart).
      queryClient.invalidateQueries({ queryKey: SOURCES_KEY }),
    ]);
  }, [queryClient]);

  /** "Thêm vào Smart" on a Contact Sources card: promote it, the card then links to the new dossier. */
  const addToSmart = useCallback(
    async (messageId: string, hit: ScaSourceHit) => {
      const key = sourceHitKey(hit);
      setMove(messageId, key, { busy: true });
      try {
        const result = await postJson<{ results?: { ok: boolean; code?: PromoteCode; dossierId?: string }[] }>(
          "/api/sca/dossiers/promote",
          { contacts: [{ source: hit.source, source_ref: hit.source_ref }] },
          t("sca", "chatToSmartFailed"),
        );
        const row = result.results?.[0];
        if (!row?.ok || !row.dossierId) throw new Error(t("smartContact", PROMOTE_ERROR_KEY[row?.code ?? "save_failed"]));
        setMove(messageId, key, { to: "smart", dossierId: row.dossierId });
        await refreshLists();
      } catch (err) {
        setMove(messageId, key, { error: err instanceof Error ? err.message : t("sca", "chatToSmartFailed") });
      }
    },
    [refreshLists, setMove, t],
  );

  return useMemo(
    () => ({
      open,
      messages,
      busy,
      pinned,
      unpin: () => setPinned(null),
      send,
      rerun,
      expandSearch,
      addToSmart,
      noteProposalResult,
      hide: () => setChatbotTakeoverOpen(false),
    }),
    [open, messages, busy, pinned, send, rerun, expandSearch, addToSmart, noteProposalResult],
  );
}
