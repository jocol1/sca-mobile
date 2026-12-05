import type { LucideIcon } from "lucide-react-native";
import {
  Handshake,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Users,
} from "lucide-react-native";
import { MODULE_ROUTE_KEYS, type ModuleRoute } from "./navRoutes";
import { t } from "./strings";

export type { ModuleRoute };

const LABELS: Record<ModuleRoute, string> = {
  dashboard: t.navDashboard,
  sources: t.navSources,
  smart: t.navSmart,
  meetings: t.navMeetings,
  messages: t.navMessages,
  settings: t.navSettings,
};

const ICONS: Record<ModuleRoute, LucideIcon> = {
  dashboard: LayoutDashboard,
  sources: Inbox,
  smart: Users,
  meetings: Handshake,
  messages: MessageSquare,
  settings: Settings,
};

export const MODULE_NAV: {
  key: ModuleRoute;
  href: `/(app)/${ModuleRoute}`;
  label: string;
  Icon: LucideIcon;
}[] = MODULE_ROUTE_KEYS.map((key) => ({
  key,
  href: `/(app)/${key}`,
  label: LABELS[key],
  Icon: ICONS[key],
}));
