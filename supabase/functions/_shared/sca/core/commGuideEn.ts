import type { ScaTr } from "../i18n/core.ts";
import { DISC_GUIDE, VAKAD_GUIDE, type CommGuideEntry } from "./commGuide.ts";

/** English for the DISC / VAKAD guides. Vietnamese lives in `commGuide.ts`. */
const EN: Record<"disc" | "vakad", Record<string, CommGuideEntry>> = {
  disc: {
    D: {
      name: "Dominance",
      what: "Direct, fast, likes control and wants to see results.",
      approach: "Get straight to the point, focus on goals and results (ROI), keep it short. Let them make the final decision.",
      avoid: "Beating around the bush, rambling, repeating yourself or trying to control them.",
    },
    I: {
      name: "Influence",
      what: "Open, enthusiastic, likes attention, connections and new ideas.",
      approach: "Be open and friendly, ask about them personally, praise and listen to their ideas. Use lively body language.",
      avoid: "Being too dry, talking only numbers, or ignoring their presence.",
    },
    C: {
      name: "Compliance",
      what: "Detailed, precise, process-minded, needs evidence before trusting.",
      approach: "Prepare figures and real evidence, keep the logic tight. Respect their space and professionalism.",
      avoid: "Empty talk, missing evidence, unrealistic promises or being too casual.",
    },
    S: {
      name: "Steadiness",
      what: "Calm, a good listener, loyal, needs stability and safety.",
      approach: "Speak gently and patiently, give a clear roadmap so they feel at ease. Show genuine care for them.",
      avoid: "Pushing them to decide too fast, changing plans suddenly or arguing hard.",
    },
  },
  vakad: {
    V: {
      name: "Visual",
      what: "Gets it fast through images, diagrams and clear documents; often says \"look\", \"see\", \"picture\".",
      approach: "Show pictures, drawings, models, tidy slides; take them to see the place.",
      avoid: "Long talk with nothing to look at, cluttered documents.",
    },
    A: {
      name: "Auditory",
      what: "Likes listening and talking, remembers words and tone; often says \"hear\", \"tell\", \"sounds like\".",
      approach: "Call, meet and talk, tell stories; mind your voice and pace.",
      avoid: "Sending only long texts, talking in noisy places.",
    },
    K: {
      name: "Kinesthetic",
      what: "Needs to experience, feel and touch; decides by feel; often says \"feel\", \"comfortable\".",
      approach: "Invite them to see it in person, try it, meet warmly; give them time to feel it out.",
      avoid: "Rushing the decision, offering only dry figures.",
    },
    AD: {
      name: "Auditory digital",
      what: "Thinks in logic, process and data; asks \"does it make sense\"; often says \"logical\", \"think\", \"process\".",
      approach: "Send documents, figures and ordered arguments; give time to think before closing.",
      avoid: "Emotional talk, no grounds, pushing for an instant decision.",
    },
  },
};

const FIELDS = ["name", "what", "approach", "avoid"] as const;
const id = (model: string, code: string, field: string) => `data.comm.${model}.${code}.${field}`;
const SOURCE = { disc: DISC_GUIDE as Record<string, CommGuideEntry>, vakad: VAKAD_GUIDE as Record<string, CommGuideEntry> };

/** A DISC / VAKAD guide entry in the SCA language. */
export function commGuideText(model: "disc" | "vakad", code: string, entry: CommGuideEntry, tr: ScaTr): CommGuideEntry {
  const en = EN[model][code];
  if (!en) return entry;
  return Object.fromEntries(FIELDS.map((field) => [field, tr(id(model, code, field), entry[field], en[field])])) as CommGuideEntry;
}

/** vi/en sources for the translation store. */
export function commGuideCatalogEntries(): { id: string; vi: string; en: string }[] {
  return (["disc", "vakad"] as const).flatMap((model) =>
    Object.entries(SOURCE[model]).flatMap(([code, entry]) =>
      FIELDS.map((field) => ({ id: id(model, code, field), vi: entry[field], en: EN[model][code]?.[field] ?? entry[field] })),
    ),
  );
}

const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_VI = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** `weekdayOf` returns the Vietnamese name; this gives it in the SCA language. */
export function weekdayText(vi: string, tr: ScaTr): string {
  const index = WEEKDAYS_VI.indexOf(vi);
  return index < 0 ? vi : tr(`data.weekday.${index}`, vi, WEEKDAYS_EN[index]!);
}

export function weekdayCatalogEntries(): { id: string; vi: string; en: string }[] {
  return WEEKDAYS_VI.map((vi, index) => ({ id: `data.weekday.${index}`, vi, en: WEEKDAYS_EN[index]! }));
}
