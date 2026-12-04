import type { LucideIcon } from "lucide-react-native";
import {
  Handshake,
  LayoutDashboard,
  Settings,
  Users,
} from "lucide-react-native";
import { MODULE_ROUTE_KEYS, type ModuleRoute } from "./navRoutes";
import { t } from "./strings";

export type { ModuleRoute };

const LABELS: Record<ModuleRoute, string> = {
  dashboard: t.navDashboard,
  smart: t.navSmart,
  meetings: t.navMeetings,
  settings: t.navSettings,
};

const ICONS: Record<ModuleRoute, LucideIcon> = {
  dashboard: LayoutDashboard,
  smart: Users,
  meetings: Handshake,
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
