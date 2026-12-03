export const MODULE_ROUTE_KEYS = [
  "dashboard",
  "sources",
  "smart",
  "meetings",
  "messages",
  "settings",
] as const;

export type ModuleRoute = (typeof MODULE_ROUTE_KEYS)[number];
