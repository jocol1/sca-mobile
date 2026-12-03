import {
  Award,
  Bot,
  Brain,
  Briefcase,
  Building2,
  Cake,
  Crown,
  FileText,
  Flag,
  FolderOpen,
  Handshake,
  History,
  Lightbulb,
  MapPin,
  Network,
  Mail,
  Phone,
  ShieldCheck,
  Signature,
  Sparkles,
  Swords,
  Tag,
  Target,
  User,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import type { ScaTabId } from "./types";

export const TAB_ICONS: Record<ScaTabId, LucideIcon> = {
  profile: User,
  personality: Brain,
  motive: Target,
  relations: Network,
  history: History,
  strategy: ShieldCheck,
  counsel: Bot,
  library: FolderOpen,
};

export const FACT_ICONS: Record<string, LucideIcon> = {
  alias: Signature,
  full_name: User,
  phone: Phone,
  email: Mail,
  birth_date: Cake,
  company: Building2,
  title: Briefcase,
  introducer: UserPlus,
  sector: Tag,
  hometown: MapPin,
  position: Crown,
  experience: Award,
  capability: Lightbulb,
  achievement: Award,
};

export const ROLE_ICONS: Record<string, LucideIcon> = {
  approver: Crown,
  respected: Award,
  advisor: Sparkles,
  aligned: Handshake,
  introducer: Users,
  rival: Swords,
  trusted: ShieldCheck,
  mentioned: Users,
};

export const PSYCH_ICONS: Record<string, LucideIcon> = {
  communication: User,
  personality: User,
  decision_style: Target,
  on_opportunity: Lightbulb,
  on_pressure: ShieldCheck,
  on_conflict: Users,
  relationship_style: Handshake,
  psych_shift: History,
};

export const DOC_ICON = FileText;
export const EVENT_ICON = Flag;
