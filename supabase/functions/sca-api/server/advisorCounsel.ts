import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import {
  advisorAfterUserMessage,
  advisorPlanUserMessage,
  advisorStepsUserMessage,
  advisorSuggestUserMessage,
  councilPlanUserMessage,
  parseAdvisorAfter,
  parseAdvisorPicks,
  parseAdvisorPlan,
  parseAdvisorSteps,
  SCA_ADVISOR_AFTER_PROMPT,
  SCA_ADVISOR_COUNCIL_PROMPT,
  SCA_ADVISOR_PLAN_PROMPT,
  SCA_ADVISOR_STEPS_PROMPT,
  SCA_ADVISOR_SUGGEST_PROMPT,
  type ScaAdvisorAfter,
  type ScaAdvisorPick,
  type ScaAdvisorPlanBody,
  type ScaAdvisorStep,
  type ScaCouncilAnalysis,
} from "../../_shared/sca/core/advisorCounsel.ts";
import type { ScaAdvisor } from "../../_shared/sca/core/advisors.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

/** One JSON chat call on the Smart Contact chat stage (same path as meetingBrief / analyzeDossier). */
async function askJson(
  admin: SupabaseClient,
  userId: string,
  system: string,
  input: string,
  maxTokens: number,
  hashKey: string,
): Promise<string> {
  const stage = await requireSmartContactChatStage(admin);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const messages = [
        { role: "system" as const, content: system },
        { role: "user" as const, content: input },
      ];
      const chat = await dispatchChat(model, messages, { json: true, maxTokens, signal });
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `${hashKey}:${input}`, userId },
  );
  return generated.value;
}

export async function analyzeWithAdvisor(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  advisor: ScaAdvisor,
  libraryText = "",
): Promise<ScaAdvisorStep[]> {
  const raw = await askJson(admin, userId, SCA_ADVISOR_STEPS_PROMPT, advisorStepsUserMessage(dossier, advisor, libraryText), 2000, `sca-advisor-steps:${advisor.id}`);
  const steps = parseAdvisorSteps(raw);
  if (!steps) throw new Error("AI chưa phân tích được theo quân sư này. Thử lại.");
  return steps;
}

export async function writeAdvisorPlan(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  advisor: ScaAdvisor,
  steps: ScaAdvisorStep[],
  notes: string[],
  libraryText = "",
): Promise<ScaAdvisorPlanBody> {
  const input = advisorPlanUserMessage(dossier, advisor, steps, notes, libraryText);
  const raw = await askJson(admin, userId, SCA_ADVISOR_PLAN_PROMPT, input, 1500, `sca-advisor-plan:${advisor.id}`);
  const plan = parseAdvisorPlan(raw);
  if (!plan) throw new Error("AI chưa soạn được bản tham mưu. Thử lại.");
  return plan;
}

export async function suggestAdvisors(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  goal: string,
  libraryText = "",
): Promise<ScaAdvisorPick[]> {
  const raw = await askJson(admin, userId, SCA_ADVISOR_SUGGEST_PROMPT, advisorSuggestUserMessage(dossier, goal, libraryText), 600, "sca-advisor-suggest");
  const picks = parseAdvisorPicks(raw);
  if (picks.length === 0) throw new Error("AI chưa đề xuất được quân sư. Thử lại hoặc tự chọn.");
  return picks;
}

/** shortcut: 2–3 analyses in parallel; if the host hits 60s, run them one by one. */
export async function analyzeCouncil(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  advisors: ScaAdvisor[],
  libraryText = "",
): Promise<ScaCouncilAnalysis[]> {
  return Promise.all(
    advisors.map(async (advisor) => ({
      advisorId: advisor.id,
      steps: await analyzeWithAdvisor(admin, userId, dossier, advisor, libraryText),
    })),
  );
}

export async function writeCouncilPlan(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  analyses: ScaCouncilAnalysis[],
  libraryText = "",
): Promise<ScaAdvisorPlanBody> {
  const ids = analyses.map((item) => item.advisorId).join(",");
  const raw = await askJson(admin, userId, SCA_ADVISOR_COUNCIL_PROMPT, councilPlanUserMessage(dossier, analyses, libraryText), 1800, `sca-advisor-council:${ids}`);
  const plan = parseAdvisorPlan(raw);
  if (!plan) throw new Error("AI chưa soạn được bản hội đồng. Thử lại.");
  return plan;
}

export async function writeAdvisorAfter(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  advisor: ScaAdvisor,
  happened: string,
  libraryText = "",
): Promise<ScaAdvisorAfter> {
  const raw = await askJson(
    admin,
    userId,
    SCA_ADVISOR_AFTER_PROMPT,
    advisorAfterUserMessage(dossier, advisor, happened, libraryText),
    1200,
    `sca-advisor-after:${advisor.id}`,
  );
  const after = parseAdvisorAfter(raw);
  if (!after) throw new Error("AI chưa đọc được buổi gặp. Thử lại.");
  return after;
}
