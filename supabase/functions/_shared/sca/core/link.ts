import type { ScaReviewField } from "../types.ts";

export const LINK_DEGREES = ["1", "2", "3"] as const;
export const LINK_STATUSES = ["verified", "pending"] as const;
export const LINK_KINDS = ["introducer", "mentioned", "trusted", "bridge"] as const;
export const LINK_WILLING = ["unknown", "yes", "no"] as const;

export type LinkDegree = (typeof LINK_DEGREES)[number];
export type LinkStatus = (typeof LINK_STATUSES)[number];
export type LinkKind = (typeof LINK_KINDS)[number];
export type LinkWilling = (typeof LINK_WILLING)[number];

export type RelationLink = {
  name: string;
  degree: "" | LinkDegree;
  path: string;
  organization: string;
  industry: string;
  locality: string;
  role: string;
  status: "" | LinkStatus;
  kind: "" | LinkKind;
  willing: LinkWilling;
};

export type LinkFilter = {
  degree: "" | LinkDegree;
  status: "" | LinkStatus;
  organization: string;
  industry: string;
  locality: string;
  role: string;
};

const STATUS_TEXT: Record<LinkStatus, string> = {
  verified: "Đã xác minh",
  pending: "Chờ xác minh",
};
const KIND_TEXT: Record<LinkKind, string> = {
  introducer: "Người giới thiệu",
  mentioned: "Người được nhắc",
  trusted: "Người tin cậy",
  bridge: "Người kết nối chung",
};
const WILLING_TEXT: Record<LinkWilling, string> = {
  unknown: "Chưa rõ",
  yes: "Sẵn lòng",
  no: "Không sẵn lòng",
};

export function emptyLink(): RelationLink {
  return {
    name: "",
    degree: "",
    path: "",
    organization: "",
    industry: "",
    locality: "",
    role: "",
    status: "",
    kind: "",
    willing: "unknown",
  };
}

function line(label: string, value: string): string | null {
  const text = value.trim();
  return text ? `${label}: ${text}` : null;
}

function lookup<T extends string>(table: Record<T, string>, value: string): T | "" {
  const found = (Object.entries(table) as [T, string][]).find(([, label]) => label === value.trim());
  return found?.[0] ?? "";
}

/** Empty cards stay blank so an untouched row is not saved. */
export function writeLink(link: RelationLink): string {
  const filled =
    link.name ||
    link.degree ||
    link.path ||
    link.organization ||
    link.industry ||
    link.locality ||
    link.role ||
    link.status ||
    link.kind ||
    link.willing !== "unknown";
  if (!filled) return "";
  const rows = [
    line("Tên", link.name),
    line("Cấp", link.degree),
    line("Đường", link.path),
    line("Tổ chức", link.organization),
    line("Ngành", link.industry),
    line("Địa phương", link.locality),
    line("Vai trò", link.role),
    link.status ? line("Trạng thái", STATUS_TEXT[link.status]) : null,
    link.kind ? line("Loại", KIND_TEXT[link.kind]) : null,
    line("Giới thiệu", WILLING_TEXT[link.willing]),
  ].filter((row): row is string => Boolean(row));
  return rows.join("\n").slice(0, 500);
}

export function readLink(value: string): RelationLink {
  const link = emptyLink();
  if (!value.trim()) return link;
  for (const row of value.split("\n")) {
    const split = row.indexOf(": ");
    if (split === -1) continue;
    const label = row.slice(0, split);
    const text = row.slice(split + 2).trim();
    if (label === "Tên") link.name = text;
    if (label === "Cấp" && (LINK_DEGREES as readonly string[]).includes(text)) link.degree = text as LinkDegree;
    if (label === "Đường") link.path = text;
    if (label === "Tổ chức") link.organization = text;
    if (label === "Ngành") link.industry = text;
    if (label === "Địa phương") link.locality = text;
    if (label === "Vai trò") link.role = text;
    if (label === "Trạng thái") link.status = lookup(STATUS_TEXT, text);
    if (label === "Loại") link.kind = lookup(KIND_TEXT, text);
    if (label === "Giới thiệu") link.willing = lookup(WILLING_TEXT, text) || "unknown";
  }
  return link;
}

export function blankLinkField(id: string): ScaReviewField {
  return { id, key: "link", value: "", kind: "fact", excerpt: "", kept: true };
}

export function linkMatches(link: RelationLink, filter: LinkFilter): boolean {
  if (!writeLink(link)) return true;
  if (filter.degree && link.degree !== filter.degree) return false;
  if (filter.status && link.status !== filter.status) return false;
  const has = (value: string, query: string) => !query.trim() || value.toLowerCase().includes(query.trim().toLowerCase());
  return (
    has(link.organization, filter.organization) &&
    has(link.industry, filter.industry) &&
    has(link.locality, filter.locality) &&
    has(link.role, filter.role)
  );
}
