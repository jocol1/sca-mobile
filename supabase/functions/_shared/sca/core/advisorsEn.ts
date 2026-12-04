import { SCA_ADVISORS, type ScaAdvisor, type ScaAdvisorId } from "./advisors.ts";
import type { ScaTr } from "../i18n/core.ts";

type AdvisorText = Pick<ScaAdvisor, "lens" | "headline" | "flow" | "questions">;

/** English for the 12 advisors (names stay as they are). Vietnamese lives in `advisors.ts`. */
const ADVISOR_EN: Record<ScaAdvisorId, AdvisorText> = {
  gia_hu: {
    lens: "Fear & Safeguards",
    headline: "Seeing through fear",
    flow: "Fears → Guards → Avoids → Trusts → Acts",
    questions: [
      "What is this person most afraid of losing?",
      "What are they protecting at all costs?",
      "What makes them hesitate or hold back from deciding?",
      "What conditions would truly put them at ease?",
      "What should we offer so they feel safe working with us?",
    ],
  },
  quach_gia: {
    lens: "Timing & Breakthrough",
    headline: "Seizing the moment",
    flow: "Wants → Lacks → Changes → Openings → Act now",
    questions: [
      "What does this person want most right now?",
      "What is standing between them and that goal?",
      "What has just changed that lets them act?",
      "Which opening is there that they have not used yet?",
      "Which step should we propose now to seize the moment together?",
    ],
  },
  truong_luong: {
    lens: "Hearts & Trust",
    headline: "Winning people over",
    flow: "Aspiration → Heart → Trust → Common ground → Partnership",
    questions: [
      "Who does this person truly want to become?",
      "What makes them feel understood and valued?",
      "Whom do they trust, and what built that trust?",
      "What aspirations and interests do both sides share?",
      "How can they come to walk with us willingly for the long run?",
    ],
  },
  gia_cat_luong: {
    lens: "Big Picture & Strategy",
    headline: "Seeing the whole board",
    flow: "Position → Goal → People → Resources → Plan",
    questions: [
      "Where does this person stand in the bigger picture?",
      "What long-term destination are they pursuing?",
      "Who supports, influences or blocks that goal?",
      "What do they have, what do they lack, and whom do they need to ally with?",
      "How should we build a path of cooperation where both sides win?",
    ],
  },
  tuan_uc: {
    lens: "Organisation & Talent",
    headline: "Knowing the organisation, using the right people",
    flow: "Role → Real power → Key people → Gaps → Coordination",
    questions: [
      "What can this person really decide?",
      "Who actually has the final say?",
      "Which partner or adviser do they trust most?",
      "What talent or resources is their organisation missing?",
      "Whom should we connect and coordinate with to make this work?",
    ],
  },
  tu_ma_y: {
    lens: "Power & Timing",
    headline: "Holding position, waiting for the moment",
    flow: "Strengths → Weaknesses → Constraints → Signals → Timing",
    questions: [
      "Where is this person strong, and where are they weak?",
      "What keeps them from acting as they would like?",
      "Whom or what do they have to be careful of?",
      "Which signs show the situation is about to change?",
      "Should we move forward, probe, or wait patiently?",
    ],
  },
  tao_thao: {
    lens: "Talent & Real Value",
    headline: "Seeing real talent and value",
    flow: "Talent → Assets → Wants → Where to use → Results",
    questions: [
      "What outstanding talent does this person really have?",
      "What resources or advantages do they hold?",
      "What would make them give their all?",
      "Which role or opportunity should we give them to shine?",
      "How big a result could both sides create together?",
    ],
  },
  luu_bi: {
    lens: "Loyalty & Bonds",
    headline: "Building ties on loyalty",
    flow: "Values → Cares for → Trusts → Shared ideals → Keeps faith",
    questions: [
      "What does this person value above short-term gain?",
      "Whom or what are they devoted to?",
      "What makes them trust and respect someone?",
      "Which ideals or values do both sides share?",
      "How do we keep the bond even when interests change?",
    ],
  },
  ton_quyen: {
    lens: "Balance & Alliances",
    headline: "Balance and alliances",
    flow: "Forces → Dependence → Autonomy → Shared interest → Alliance",
    questions: [
      "Which forces is this person having to balance?",
      "Whom do they depend on, and for what?",
      "Which autonomy are they determined to keep?",
      "Which shared interest is big enough to form an alliance?",
      "How do we cooperate so both grow stronger without losing ground?",
    ],
  },
  ly_the_dan: {
    lens: "Great Work & Using People",
    headline: "Using people to build something great",
    flow: "Ambition → Talent → Candour → Complement → Achievement",
    questions: [
      "What great undertaking does this person want to achieve?",
      "What are they capable of, and where do they lack good people?",
      "Are they willing to hear people who disagree with them?",
      "Which big problem could both sides solve by complementing each other?",
      "How do we gather the right people to turn the goal into results?",
    ],
  },
  chu_nguyen_chuong: {
    lens: "Roots & Control",
    headline: "Understanding roots and control",
    flow: "Background → Worries → Control → Trust → Discipline",
    questions: [
      "Which experience shaped this person most deeply?",
      "What do they fear could bring down what they have built?",
      "Which control are they unwilling to hand over?",
      "What makes them believe someone is truly reliable?",
      "Which rules and commitments do we need for lasting cooperation?",
    ],
  },
  han_tin: {
    lens: "Talent & Recognition",
    headline: "Seeing talent before its time",
    flow: "Hidden talent → Frustration → Ambition → Opportunity → Recognition",
    questions: [
      "Which of this person's talents is going to waste?",
      "What makes them feel undervalued?",
      "What are they eager to prove?",
      "Which opportunity could let them show what they can do?",
      "How do we work together so they are valued as they deserve and we achieve together?",
    ],
  },
};

/** The advisor's lens, headline, flow and questions in the SCA language; the name never changes. */
const id = (advisor: ScaAdvisorId, field: string) => `data.advisor.${advisor}.${field}`;

/** Lens, headline, flow and questions of an advisor in the SCA language. */
export function advisorText(advisor: ScaAdvisor, tr: ScaTr): AdvisorText {
  const en = ADVISOR_EN[advisor.id];
  return {
    lens: tr(id(advisor.id, "lens"), advisor.lens, en.lens),
    headline: tr(id(advisor.id, "headline"), advisor.headline, en.headline),
    flow: tr(id(advisor.id, "flow"), advisor.flow, en.flow),
    questions: advisor.questions.map((question, index) => tr(id(advisor.id, `q${index}`), question, en.questions[index] ?? question)) as unknown as AdvisorText["questions"],
  };
}

/** vi/en sources for the translation store. */
export function advisorCatalogEntries(): { id: string; vi: string; en: string }[] {
  return SCA_ADVISORS.flatMap((advisor) => {
    const en = ADVISOR_EN[advisor.id];
    return [
      { id: id(advisor.id, "lens"), vi: advisor.lens, en: en.lens },
      { id: id(advisor.id, "headline"), vi: advisor.headline, en: en.headline },
      { id: id(advisor.id, "flow"), vi: advisor.flow, en: en.flow },
      ...advisor.questions.map((question, index) => ({ id: id(advisor.id, `q${index}`), vi: question, en: en.questions[index] ?? question })),
    ];
  });
}
