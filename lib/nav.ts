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

const LABEL_KEYS = {
  dashboard: "navDashboard",
  sources: "navSources",
  smart: "navSmart",
  meetings: "navMeetings",
  messages: "navMessages",
  settings: "navSettings",
} as const satisfies Record<ModuleRoute, keyof typeof t>;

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
  // Read on each render, so the tab names follow the app language.
  get label() {
    return t[LABEL_KEYS[key]];
  },
  Icon: ICONS[key],
}));
