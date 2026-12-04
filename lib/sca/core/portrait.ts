export const PORTRAIT_ROLE_IDS = [
  "minh_chu",
  "ba_chu",
  "thu_linh",
  "quan_su",
  "muu_si",
  "an_si",
  "dai_tuong",
  "tuong_quan",
  "tien_phong",
  "su_gia",
  "thuyet_khach",
  "lien_minh",
  "te_tuong",
  "trong_than",
  "giam_quan",
  "hien_si",
  "hoc_gia",
  "danh_si",
] as const;

export type PortraitRoleId = (typeof PORTRAIT_ROLE_IDS)[number];

export const PORTRAIT_GROUP_IDS = ["lead", "strategy", "command", "diplomacy", "org", "mind"] as const;
export type PortraitGroupId = (typeof PORTRAIT_GROUP_IDS)[number];

export const PORTRAIT_LABEL_SETS = ["history", "business"] as const;
export type PortraitLabelSet = (typeof PORTRAIT_LABEL_SETS)[number];

export type PortraitRoleDef = { id: PortraitRoleId; label: string; business: string; hint: string };

export const PORTRAIT_GROUPS: readonly { id: PortraitGroupId; n: 1 | 2 | 3 | 4 | 5 | 6; roles: readonly PortraitRoleDef[] }[] = [
  {
    id: "lead",
    n: 1,
    roles: [
      { id: "minh_chu", label: "Minh chủ", business: "Chủ doanh nghiệp", hint: "Quy tụ, dẫn dắt" },
      { id: "ba_chu", label: "Bá chủ", business: "Nhà sáng lập / Người mở rộng thế lực", hint: "Tham vọng, chi phối" },
      { id: "thu_linh", label: "Thủ lĩnh", business: "Lãnh đạo đội nhóm", hint: "Lãnh đạo thực tiễn" },
    ],
  },
  {
    id: "strategy",
    n: 2,
    roles: [
      { id: "quan_su", label: "Quân sư", business: "Giám đốc chiến lược", hint: "Nhìn xa, hoạch định" },
      { id: "muu_si", label: "Mưu sĩ", business: "Cố vấn chiến lược", hint: "Phân tích, hiến kế" },
      { id: "an_si", label: "Ẩn sĩ", business: "Cố vấn độc lập", hint: "Sâu sắc, độc lập" },
    ],
  },
  {
    id: "command",
    n: 3,
    roles: [
      { id: "dai_tuong", label: "Đại tướng quân", business: "Giám đốc điều hành", hint: "Điều phối tổng thể" },
      { id: "tuong_quan", label: "Tướng quân", business: "Trưởng bộ phận", hint: "Quyết đoán, thực chiến" },
      { id: "tien_phong", label: "Tiên phong", business: "Người tiên phong", hint: "Khai phá, đi đầu" },
    ],
  },
  {
    id: "diplomacy",
    n: 4,
    roles: [
      { id: "su_gia", label: "Sứ giả", business: "Đại diện đối ngoại", hint: "Ngoại giao, đại diện" },
      { id: "thuyet_khach", label: "Thuyết khách", business: "Người đàm phán", hint: "Thuyết phục, đàm phán" },
      { id: "lien_minh", label: "Liên minh gia", business: "Người phát triển đối tác", hint: "Kết nối, hợp tác" },
    ],
  },
  {
    id: "org",
    n: 5,
    roles: [
      { id: "te_tuong", label: "Tể tướng", business: "Người tổ chức hệ thống", hint: "Quản trị, điều hành" },
      { id: "trong_than", label: "Trọng thần", business: "Người quản trị vận hành", hint: "Trung thành, ổn định" },
      { id: "giam_quan", label: "Giám quân", business: "Người kiểm soát hệ thống", hint: "Giám sát, kỷ luật" },
    ],
  },
  {
    id: "mind",
    n: 6,
    roles: [
      { id: "hien_si", label: "Hiền sĩ", business: "Cố vấn uy tín", hint: "Đức độ, uy tín" },
      { id: "hoc_gia", label: "Học giả", business: "Chuyên gia", hint: "Tri thức, nghiên cứu" },
      { id: "danh_si", label: "Danh sĩ", business: "Người có ảnh hưởng", hint: "Danh tiếng, ảnh hưởng" },
    ],
  },
];

export const PORTRAIT_ROLES: Record<PortraitRoleId, PortraitRoleDef> = Object.fromEntries(
  PORTRAIT_GROUPS.flatMap((group) => group.roles.map((role) => [role.id, role])),
) as Record<PortraitRoleId, PortraitRoleDef>;

export type PortraitFigureDef = { id: string; name: string; roles: readonly PortraitRoleId[] };

export const PORTRAIT_FIGURES: readonly PortraitFigureDef[] = [
  { id: "luu_bi", name: "Lưu Bị", roles: ["minh_chu", "lien_minh"] },
  { id: "cao_cao", name: "Tào Tháo", roles: ["ba_chu", "minh_chu"] },
  { id: "ton_quyen", name: "Tôn Quyền", roles: ["thu_linh", "lien_minh"] },
  { id: "le_loi", name: "Lê Lợi", roles: ["thu_linh", "minh_chu"] },
  { id: "gia_cat_luong", name: "Gia Cát Lượng", roles: ["quan_su", "trong_than"] },
  { id: "tu_ma_y", name: "Tư Mã Ý", roles: ["quan_su", "muu_si"] },
  { id: "bang_thong", name: "Bàng Thống", roles: ["muu_si"] },
  { id: "truong_luong", name: "Trương Lương", roles: ["an_si", "quan_su"] },
  { id: "han_tin", name: "Hàn Tín", roles: ["dai_tuong"] },
  { id: "chu_du", name: "Chu Du", roles: ["dai_tuong", "tuong_quan"] },
  { id: "quan_vu", name: "Quan Vũ", roles: ["tuong_quan"] },
  { id: "trieu_van", name: "Triệu Vân", roles: ["tuong_quan", "tien_phong"] },
  { id: "trang_phi", name: "Trương Phi", roles: ["tien_phong"] },
  { id: "quang_trung", name: "Quang Trung", roles: ["tien_phong", "thu_linh"] },
  { id: "to_tan", name: "Tô Tần", roles: ["su_gia", "thuyet_khach"] },
  { id: "truong_nghi", name: "Trương Nghi", roles: ["su_gia"] },
  { id: "lan_tuong_nhu", name: "Lạn Tương Như", roles: ["thuyet_khach"] },
  { id: "tieu_ha", name: "Tiêu Hà", roles: ["te_tuong"] },
  { id: "nguyen_trai", name: "Nguyễn Trãi", roles: ["hien_si", "quan_su"] },
  { id: "khong_tu", name: "Khổng Tử", roles: ["hien_si", "hoc_gia"] },
  { id: "le_quy_don", name: "Lê Quý Đôn", roles: ["hoc_gia"] },
  { id: "nguyen_du", name: "Nguyễn Du", roles: ["danh_si"] },
];

export const PORTRAIT_SOURCES = ["self", "ai", "confirmed"] as const;
export type PortraitSource = (typeof PORTRAIT_SOURCES)[number];

export type ScaPortrait = {
  v: 1;
  role: PortraitRoleId | "";
  /** History = Minh chủ / Quân sư; business = Chủ doanh nghiệp / Giám đốc chiến lược. */
  labelSet: PortraitLabelSet;
  customRole: string;
  figure: string;
  customFigure: string;
  trait: string;
  source: PortraitSource;
  pinned: boolean;
  /** Library image item id used as the person's avatar; empty when they only have initials. */
  photo: string;
};

export const EMPTY_PORTRAIT: ScaPortrait = {
  v: 1,
  role: "",
  labelSet: "history",
  customRole: "",
  figure: "",
  customFigure: "",
  trait: "",
  source: "self",
  pinned: false,
  photo: "",
};

const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isPortraitPhotoId(value: string): boolean {
  return PHOTO_ID.test(value);
}

function isRole(raw: string): raw is PortraitRoleId {
  return (PORTRAIT_ROLE_IDS as readonly string[]).includes(raw);
}

function isSource(raw: string): raw is PortraitSource {
  return (PORTRAIT_SOURCES as readonly string[]).includes(raw);
}

function isLabelSet(raw: string): raw is PortraitLabelSet {
  return (PORTRAIT_LABEL_SETS as readonly string[]).includes(raw);
}

export function readPortrait(value: string): ScaPortrait {
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return { ...EMPTY_PORTRAIT };
  try {
    const raw = JSON.parse(trimmed) as Record<string, unknown>;
    if (!raw || raw.v !== 1) return { ...EMPTY_PORTRAIT };
    const role = typeof raw.role === "string" && isRole(raw.role) ? raw.role : "";
    return {
      v: 1,
      role,
      labelSet: typeof raw.labelSet === "string" && isLabelSet(raw.labelSet) ? raw.labelSet : "history",
      customRole: typeof raw.customRole === "string" ? raw.customRole.trim().slice(0, 40) : "",
      figure: typeof raw.figure === "string" ? raw.figure.trim().slice(0, 40) : "",
      customFigure: typeof raw.customFigure === "string" ? raw.customFigure.trim().slice(0, 40) : "",
      trait: typeof raw.trait === "string" ? raw.trait.trim().slice(0, 40) : "",
      source: typeof raw.source === "string" && isSource(raw.source) ? raw.source : "self",
      pinned: raw.pinned === true,
      photo: typeof raw.photo === "string" && isPortraitPhotoId(raw.photo) ? raw.photo : "",
    };
  } catch {
    return { ...EMPTY_PORTRAIT };
  }
}

export function writePortrait(portrait: ScaPortrait): string {
  return JSON.stringify({
    v: 1,
    role: portrait.role,
    labelSet: portrait.labelSet === "business" ? "business" : "history",
    customRole: portrait.customRole.trim().slice(0, 40),
    figure: portrait.figure.trim().slice(0, 40),
    customFigure: portrait.customFigure.trim().slice(0, 40),
    trait: portrait.trait.trim().slice(0, 40),
    source: portrait.source,
    pinned: portrait.pinned,
    photo: isPortraitPhotoId(portrait.photo) ? portrait.photo : "",
  });
}

export function roleLabel(portrait: ScaPortrait): string {
  if (portrait.customRole.trim()) return portrait.customRole.trim();
  if (!portrait.role) return "";
  const def = PORTRAIT_ROLES[portrait.role];
  return portrait.labelSet === "business" ? def.business : def.label;
}

export function figureLabel(portrait: ScaPortrait): string {
  if (portrait.customFigure.trim()) return portrait.customFigure.trim();
  return PORTRAIT_FIGURES.find((item) => item.id === portrait.figure)?.name ?? "";
}

export function traitLabel(portrait: ScaPortrait): string {
  if (portrait.trait.trim()) return portrait.trait.trim();
  return portrait.role ? PORTRAIT_ROLES[portrait.role].hint : "";
}

export function portraitLine(portrait: ScaPortrait): string {
  return [roleLabel(portrait), figureLabel(portrait)].filter(Boolean).join(" · ");
}

export function portraitPinned(portrait: ScaPortrait): boolean {
  return portrait.pinned && Boolean(roleLabel(portrait));
}

/** Display names: Tự nhận diện / AI gợi ý / AI gợi ý · Đã xác nhận */
export function portraitSourceKey(portrait: ScaPortrait) {
  if (portrait.source === "confirmed" || (portrait.source === "ai" && portrait.pinned)) return "portraitSrcConfirmed" as const;
  if (portrait.source === "ai") return "portraitSrcAi" as const;
  return "portraitSrcSelf" as const;
}

export function figuresForRole(role: PortraitRoleId | ""): PortraitFigureDef[] {
  if (!role) return [...PORTRAIT_FIGURES];
  const matched = PORTRAIT_FIGURES.filter((item) => item.roles.includes(role));
  return matched.length ? matched : [...PORTRAIT_FIGURES];
}

const ROLE_HINTS: { test: RegExp; role: PortraitRoleId; figure: string }[] = [
  { test: /(giáo viên|giảng viên|cô giáo|thầy giáo|hiệu trưởng|giáo sư|tiến sĩ|nghiên cứu)/, role: "hoc_gia", figure: "le_quy_don" },
  { test: /(luật|tham mưu|chiến lược|cố vấn|tư vấn|m&a|đầu tư)/, role: "quan_su", figure: "gia_cat_luong" },
  { test: /(chủ tịch|minh chủ|founder)/, role: "minh_chu", figure: "luu_bi" },
  { test: /(giám đốc|ceo|\bchủ\b)/, role: "thu_linh", figure: "ton_quyen" },
  { test: /(đàm phán|kinh doanh|bán hàng|\bsale\b|marketing)/, role: "thuyet_khach", figure: "lan_tuong_nhu" },
  { test: /(kế toán|tài chính|cfo|quản trị)/, role: "te_tuong", figure: "tieu_ha" },
  { test: /(kỹ sư|kỹ thuật|sản xuất|thi công)/, role: "tien_phong", figure: "trieu_van" },
  { test: /(kết nối|đối tác|liên minh)/, role: "lien_minh", figure: "ton_quyen" },
];

/** Used when the note has no keyword — still fill the picker instead of doing nothing. */
export const DEFAULT_PORTRAIT_GUESS: Pick<ScaPortrait, "role" | "figure"> = { role: "quan_su", figure: "gia_cat_luong" };

/** Cheap local guess so "AI gợi ý" works before a dedicated extract field exists. */
export function guessPortrait(text: string): Pick<ScaPortrait, "role" | "figure"> | null {
  const hay = text.toLowerCase();
  const hit = ROLE_HINTS.find((item) => item.test.test(hay));
  return hit ? { role: hit.role, figure: hit.figure } : null;
}

/** AI đề xuất — luôn `ai` và không ghim. */
export function applyPortraitGuess(base: ScaPortrait, hintText: string): { portrait: ScaPortrait; matched: boolean } {
  const hit = guessPortrait(hintText);
  const guess = hit ?? DEFAULT_PORTRAIT_GUESS;
  return {
    matched: Boolean(hit),
    portrait: {
      ...base,
      role: guess.role,
      figure: guess.figure,
      customRole: "",
      customFigure: "",
      trait: base.trait.trim() || PORTRAIT_ROLES[guess.role as PortraitRoleId].hint,
      source: "ai",
      pinned: false,
    },
  };
}

export function splitNoteLines(value: string): string[] {
  return value
    .split(/[\n•]+/)
    .map((line) => line.replace(/^\d+[.)]\s*/, "").trim())
    .filter(Boolean);
}
