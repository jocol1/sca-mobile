import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchToolChat } from "../../../_shared/ai.ts";
import { runStage } from "../../../_shared/ai.ts";
import type { AgentMessage, ToolCall } from "../../../_shared/ai.ts";
import { SCA_TOOL_SCHEMAS } from "../../../_shared/sca/vendor/toolCatalog.ts";
import { trimChatHistory, type ChatTurn } from "../chatHistory.ts";
import { stripIds } from "../stripIds.ts";
import { attachProposalResolutions } from "../resolveContactRef.ts";
import { getDirectoryRow } from "../directoryRepo.ts";
import type { ScaAgentProposal } from "../../../_shared/sca/vendor/agentTypes.ts";
import { runAgentLoop } from "../../../_shared/sca/core/agent/agentLoop.ts";
import { scaAgentSystemPrompt, type ScaOpenProfile } from "../../../_shared/sca/core/agent/agentPrompt.ts";
import { proposalPreview } from "../../../_shared/sca/core/agent/proposalPreview.ts";
import { isScaAgentWriteTool, isScaReadTool, scaAgentTools } from "../../../_shared/sca/core/agent/toolDefs.ts";
import type { ScaAgentPlace, ScaAgentTurn } from "../../../_shared/sca/core/assistantAgent.ts";
import { sourceHitKey, type ScaSourceHit } from "../../../_shared/sca/core/search.ts";
import type { ScaDossier } from "../../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../../_shared/ai.ts";
import { createAgentContext, runReadTool, type AgentContext } from "./readTools.ts";

const CARDS_MAX = 20;
const AGENT_TIMEOUT_MS = 80_000;

export type ScaAgentTurnResult = {
  reply: string;
  /** What this turn did, kept in history so later turns know (ids included; never shown). */
  summary: string;
  proposals: ScaAgentProposal[];
  people: ScaDossier[];
  sources: ScaSourceHit[];
  reasons: Record<string, string>;
};

/** Earlier turns for the model: the reply plus what that turn did. */
function historyTurns(history: ScaAgentTurn[]): ChatTurn[] {
  return trimChatHistory(
    history.map((turn) => ({
      role: turn.role,
      content: turn.summary ? `${turn.text}\n[Đã làm: ${turn.summary}]` : turn.text,
    })),
  );
}

const DOSSIER_ARGS = ["dossier_id", "keep_id", "drop_id"] as const;

/** A write call becomes a pending card; the model is told so, or told what to fix. */
async function proposeWrite(ctx: AgentContext, call: ToolCall, proposals: ScaAgentProposal[]): Promise<string> {
  if (!isScaAgentWriteTool(call.name)) return JSON.stringify({ error: `Không có công cụ ${call.name}.` });
  const parsed = SCA_TOOL_SCHEMAS[call.name].safeParse(call.arguments);
  if (!parsed.success) {
    return JSON.stringify({ error: "Tham số chưa đúng.", details: parsed.error.issues.slice(0, 4).map((issue) => `${issue.path.join(".")}: ${issue.message}`) });
  }
  const args = parsed.data as Record<string, unknown>;
  const ids = new Set((await ctx.dossiers()).map((dossier) => dossier.id));
  for (const key of DOSSIER_ARGS) {
    if (typeof args[key] === "string" && !ids.has(args[key] as string)) {
      return JSON.stringify({ error: `${key} không phải hồ sơ Smart của người dùng. Hãy search_people để lấy đúng id.` });
    }
  }
  const signature = `${call.name}:${JSON.stringify(args)}`;
  if (proposals.some((item) => `${item.tool}:${JSON.stringify(item.args)}` === signature)) {
    return JSON.stringify({ ok: true, note: "Thẻ này đã có, không cần tạo lại." });
  }
  proposals.push({ tool: call.name, args, preview: "" });
  return JSON.stringify({ ok: true, card: proposals.length, note: "Đã tạo thẻ đề xuất, chờ người dùng bấm Xác nhận. Chưa lưu gì." });
}

/** Names on the cards: what the turn saw, else one directory read; never a bare source_ref. */
async function finishProposal(ctx: AgentContext, proposal: ScaAgentProposal, dossierById: (id: string) => ScaDossier | undefined) {
  const resolved = await attachProposalResolutions(ctx.client, proposal);
  for (const resolution of Object.values(resolved.resolved ?? {})) {
    if (resolution.status !== "resolved" || resolution.full_name !== resolution.source_ref) continue;
    const seen = ctx.seenSources.get(sourceHitKey(resolution));
    const name = seen?.full_name ?? (await getDirectoryRow(ctx.client, resolution.source, resolution.source_ref))?.full_name;
    if (name) resolution.full_name = name;
  }
  return { ...resolved, preview: proposalPreview(resolved, dossierById) };
}

export async function runScaAgent(
  admin: SupabaseClient,
  client: SupabaseClient,
  userId: string,
  input: { message: string; place: ScaAgentPlace; history: ScaAgentTurn[]; openProfile: ScaOpenProfile | null },
): Promise<ScaAgentTurnResult> {
  const ctx = createAgentContext(admin, client, userId);
  const proposals: ScaAgentProposal[] = [];
  const today = new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const start: AgentMessage[] = [
    { role: "system", content: scaAgentSystemPrompt({ place: input.place, openProfile: input.openProfile, today }) },
    ...historyTurns(input.history),
    { role: "user", content: input.message },
  ];
  const tools = scaAgentTools();
  const stage = await requireSmartContactChatStage(admin);

  const loop = await runStage(
    admin,
    stage,
    async (model, signal) => {
      proposals.length = 0;
      const out = await runAgentLoop(start, tools, {
        callModel: (messages, offered) => dispatchToolChat(model, messages, offered, { signal }),
        runTool: (call) => (isScaReadTool(call.name) ? runReadTool(ctx, call.name, call.arguments) : proposeWrite(ctx, call, proposals)),
      });
      return { value: out, inputTokens: out.inputTokens, outputTokens: out.outputTokens };
    },
    { timeoutMs: AGENT_TIMEOUT_MS, promptForHash: `sca-agent:${input.message}`, userId },
  );

  const dossiers = await ctx.dossiers();
  const dossierById = (id: string) => dossiers.find((dossier) => dossier.id === id);
  const finished = await Promise.all(proposals.map((proposal) => finishProposal(ctx, proposal, dossierById)));

  const fallback = finished.length > 0 ? "Em đã chuẩn bị các thay đổi dưới đây, anh/chị xem và bấm Xác nhận nhé." : "Em chưa làm được việc này, anh/chị nói rõ hơn giúp em nhé.";
  const reply = stripIds(loop.value.text).trim() || fallback;
  // Cards only when the user asked to see people (show_people); answers name people in words otherwise.
  const people = [...ctx.shownSmart.values()].slice(0, CARDS_MAX);
  const sources = [...ctx.shownSources.values()].slice(0, CARDS_MAX);
  const seen = [...ctx.seenSmart.values()].slice(0, CARDS_MAX).map((dossier) => `${dossier.displayName} (dossier_id ${dossier.id})`);
  const summary = [
    loop.value.calls.length ? `Đã tra: ${[...new Set(loop.value.calls)].join(", ")}.` : "",
    seen.length ? `Người đã thấy: ${seen.join("; ")}.` : "",
    finished.length ? `Đề xuất chờ xác nhận: ${finished.map((item) => item.preview).join(" | ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { reply, summary, proposals: finished, people, sources, reasons: ctx.reasons };
}
