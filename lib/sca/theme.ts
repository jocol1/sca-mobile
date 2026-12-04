/** Tailwind values the web SCA uses (`features/sca/components`). */
export const tw = {
  white: "#ffffff",
  page: "#e9edf3",
  pane: "#f6f7fb",
  searchFill: "#e5e5ea",
  slate50: "#f8fafc",
  slate100: "#f1f5f9",
  slate200: "#e2e8f0",
  slate300: "#cbd5e1",
  slate400: "#94a3b8",
  slate500: "#64748b",
  slate600: "#475569",
  slate700: "#334155",
  slate800: "#1e293b",
  slate900: "#0f172a",
  blue50: "#eff6ff",
  blue100: "#dbeafe",
  blue200: "#bfdbfe",
  blue600: "#2563eb",
  blue700: "#1d4ed8",
  blue800: "#1e40af",
  violet50: "#f5f3ff",
  violet600: "#7c3aed",
  emerald50: "#ecfdf5",
  emerald600: "#059669",
  emerald700: "#047857",
  amber50: "#fffbeb",
  amber500: "#f59e0b",
  amber600: "#d97706",
  amber700: "#b45309",
  teal50: "#f0fdfa",
  teal700: "#0f766e",
  sky50: "#f0f9ff",
  sky700: "#0369a1",
  red50: "#fef2f2",
  red600: "#dc2626",
  red700: "#b91c1c",
  rose50: "#fff1f2",
  rose200: "#fecdd3",
  rose600: "#e11d48",
  rose700: "#be123c",
} as const;

/** Quân sư tab (`components/advisor/advisorTheme.tsx`). */
export const parchment = {
  bg: "#F6EFE2",
  card: "#FBF7EE",
  panel: "#F3E7D1",
  line: "#D8C39A",
  gold: "#C8A96E",
  seal: "#9E2A2B",
  sealDark: "#6B1516",
  ink: "#231B12",
  muted: "#6B5842",
  bronze: "#8A6A32",
  bronzeInk: "#5C3D1A",
} as const;

export const radius = { sm: 6, lg: 8, xl: 12, x2: 16, x3: 24, full: 999 } as const;

/** Inter for UI, Be Vietnam Pro for reading text. Loaded once in `app/_layout.tsx`. */
export const font = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  body: "BeVietnamPro_400Regular",
  bodyMedium: "BeVietnamPro_500Medium",
  bodySemibold: "BeVietnamPro_600SemiBold",
  bodyBold: "BeVietnamPro_700Bold",
} as const;

export const TOUCH = 44;
export const ROW = 48;
