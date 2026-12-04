/** Old screens only. The `leaf*` names now carry the web blue; new screens use `lib/sca/theme.ts`. */
export const color = {
  white: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  faint: "#94a3b8",
  line: "#f1f5f9",
  iosFill: "#e5e5ea",
  blue: "#2563eb",
  blue700: "#1d4ed8",
  blue50: "#eff6ff",
  violet: "#5b4dff",
  slate50: "#f8fafc",
  slate100: "#f1f5f9",
  slate200: "#e2e8f0",
  slate600: "#475569",
  slate700: "#334155",
  amber: "#d97706",
  danger: "#b91c1c",
  pane: "#f6f7fb",
  emerald: "#059669",
  emerald50: "#ecfdf5",
  rose: "#e11d48",
  rose50: "#fff1f2",
  parchment: "#F6EFE2",
  parchmentCard: "#FBF7EE",
  bronze: "#C8A96E",
  ink: "#231B12",
  inkMuted: "#6B5842",
  seal: "#9E2A2B",
  leaf: "#1d4ed8",
  leafHover: "#1e40af",
  leafSoft: "#eff6ff",
  leafSofter: "#f8fafc",
  leafBorder: "#bfdbfe",
  leafBorderStrong: "#93c5fd",
  leafText: "#1e40af",
};

export const discColor = { D: "#E15B4F", I: "#F2A33D", C: "#3A7BD5", S: "#2FA76F" } as const;
export const vakadColor = "#2E933C";

export const motiveBand = [
  { id: "transcend", label: "Siêu việt", color: "#7C6BF6", tags: ["Cống hiến", "Giúp đỡ", "Truyền cảm hứng"] },
  { id: "actualize", label: "Tự thể hiện", color: "#3B82F6", tags: ["Phát triển", "Sáng tạo", "Chinh phục"] },
  { id: "esteem", label: "Tôn trọng", color: "#14B8A6", tags: ["Công nhận", "Danh tiếng", "Địa vị", "Thành tựu"] },
  { id: "belong", label: "Xã hội", color: "#4ADE80", tags: ["Tình bạn", "Gia đình", "Đồng nghiệp"] },
  { id: "safety", label: "An toàn", color: "#F5C14D", tags: ["Tài chính", "Ổn định", "Bảo vệ"] },
  { id: "material", label: "Sinh lý", color: "#F07167", tags: ["Sức khỏe", "Nhà ở", "Nghỉ ngơi"] },
] as const;

export const avatarTones = [
  { bg: "#eff6ff", fg: "#1d4ed8" },
  { bg: "#f0fdfa", fg: "#0f766e" },
  { bg: "#fffbeb", fg: "#b45309" },
  { bg: "#f0f9ff", fg: "#0369a1" },
] as const;

export const desktopAvatarTones = [
  { bg: "#e0f2fe", fg: "#1e293b" },
  { bg: "#ffe4e6", fg: "#be123c" },
  { bg: "#d1fae5", fg: "#047857" },
  { bg: "#e0f2fe", fg: "#0369a1" },
] as const;

export const space = {
  listBottom: 108,
};
