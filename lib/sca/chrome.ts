/** From web `components/chrome.ts` and `components/powerSlotStyle.ts`: same icon names, same slot colours. */
import {
  Award,
  Bot,
  Brain,
  Briefcase,
  Building2,
  Cake,
  CalendarClock,
  Flag,
  Crown,
  FolderOpen,
  Handshake,
  History,
  Lightbulb,
  Megaphone,
  Network,
  Phone,
  ShieldCheck,
  Swords,
  Sparkles,
  StickyNote,
  Tag,
  Target,
  Signature,
  User,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import type { PowerSlotKey } from "./core/powerMap";
import type { ScaFieldKey, ScaTabId } from "./types";

/** These sections use the whole content pane instead of a centered card. */
export function scaTabFillsPane(tab: ScaTabId): boolean {
  return tab === "relations" || tab === "personality" || tab === "history" || tab === "strategy" || tab === "counsel" || tab === "library";
}

/** History, strategy, counsel, library and relations own their padding and fill the pane edge to edge. */
export function scaTabEdgeToEdge(tab: ScaTabId): boolean {
  return tab === "history" || tab === "strategy" || tab === "counsel" || tab === "relations" || tab === "library";
}

export const SCA_TAB_ICONS: Record<ScaTabId, LucideIcon> = {
  profile: User,
  history: History,
  personality: Brain,
  motive: Target,
  relations: Network,
  strategy: ShieldCheck,
  counsel: Bot,
  library: FolderOpen,
};

export const SCA_FIELD_ICONS: Partial<Record<ScaFieldKey, LucideIcon>> = {
  alias: Signature,
  full_name: User,
  phone: Phone,
  birth_date: Cake,
  company: Building2,
  title: Briefcase,
  sector: Tag,
  experience: Award,
  personal_note: StickyNote,
  approver: Crown,
  respected: Award,
  advisor: Sparkles,
  aligned: Handshake,
  rival: Swords,
  trusted: ShieldCheck,
  influences: Megaphone,
  introducer: Users,
  mentioned: Users,
  partner: Handshake,
  position: Crown,
  capability: Lightbulb,
  achievement: Award,
  opportunity: Lightbulb,
  counsel: CalendarClock,
  life_event: Flag,
};

/** Navy + soft pastels, same family as the history / strategy chips. */
export const SLOT_FILL: Record<PowerSlotKey, { fill: string; ring: string; text: string }> = {
  approver: { fill: "#e8eefc", ring: "#1e3a8a", text: "#312e81" },
  respected: { fill: "#eef2f6", ring: "#64748b", text: "#1e293b" },
  advisor: { fill: "#f3e8ff", ring: "#7c3aed", text: "#5b21b6" },
  aligned: { fill: "#e7f8ef", ring: "#059669", text: "#065f46" },
  introducer: { fill: "#e6f3ff", ring: "#2563eb", text: "#1e40af" },
  rival: { fill: "#fde8ee", ring: "#e11d48", text: "#9f1239" },
  trusted: { fill: "#e6f6fb", ring: "#0284c7", text: "#075985" },
  influences: { fill: "#fff6e5", ring: "#d97706", text: "#92400e" },
};
