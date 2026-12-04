export const MODULE_ROUTE_KEYS = [
  "dashboard",
  "smart",
  "meetings",
  "settings",
] as const;

export type ModuleRoute = (typeof MODULE_ROUTE_KEYS)[number];
