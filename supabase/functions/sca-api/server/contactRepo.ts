import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import type { ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";
import { fromSca } from "./untyped.ts";

const TEXT_KEYS = [
  "nickname",
  "job_title",
  "company",
  "industry",
  "phone",
  "email",
  "address",
  "notes",
  "website",
  "nationality",
  "phone_landline",
  "zalo",
  "whatsapp",
  "linkedin",
  "facebook",
  "telegram",
  "city",
  "region",
  "country",
  "expertise",
  "department",
  "avatar_url",
] as const;

function blankToNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function assertExternalMutable(source: ScaContactSource): void {
  if (source !== "external") throw new Error("Không sửa được danh bạ nội bộ");
}

export async function createExternalContact(
  client: SupabaseClient,
  ownerId: string,
  input: Record<string, unknown>,
): Promise<string> {
  const fullName = typeof input.full_name === "string" ? input.full_name.trim() : "";
  if (!fullName) throw new Error("Thiếu họ tên");
  const row: Record<string, unknown> = {
    owner_id: ownerId,
    created_by: ownerId,
    full_name: fullName,
    source_kind: typeof input.source_kind === "string" ? input.source_kind : "manual",
    source_account: blankToNull(input.source_account),
    visibility: input.visibility === "company" ? "company" : "private",
    is_important: input.is_important === true,
  };
  for (const key of TEXT_KEYS) {
    if (input[key] !== undefined) row[key] = blankToNull(input[key]);
  }
  if (typeof input.birthday === "string" && input.birthday.trim()) row.birthday = input.birthday.trim().slice(0, 10);
  if (Array.isArray(input.sectors)) row.sectors = input.sectors.map((item) => String(item).trim()).filter(Boolean);
  const { data, error } = await fromSca(client, "sca_contacts").insert(row as never).select("id").single();
  if (error) throw new Error(error.message);
  return String((data as { id: string }).id);
}

export async function updateExternalContact(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.full_name !== undefined) {
    const name = typeof patch.full_name === "string" ? patch.full_name.trim() : "";
    if (!name) throw new Error("Thiếu họ tên");
    payload.full_name = name;
  }
  for (const key of TEXT_KEYS) {
    if (patch[key] !== undefined) payload[key] = blankToNull(patch[key]);
  }
  if (patch.birthday !== undefined) payload.birthday = blankToNull(patch.birthday);
  if (patch.visibility === "private" || patch.visibility === "company") payload.visibility = patch.visibility;
  if (typeof patch.is_important === "boolean") payload.is_important = patch.is_important;
  if (Array.isArray(patch.sectors)) payload.sectors = patch.sectors.map((item) => String(item).trim()).filter(Boolean);
  const { error } = await fromSca(client, "sca_contacts").update(payload as never).eq("id", id).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}

export async function deleteExternalContact(client: SupabaseClient, ownerId: string, id: string): Promise<void> {
  const { error } = await fromSca(client, "sca_contacts").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}

export async function listContactFiles(client: SupabaseClient, source: string, sourceRef: string) {
  const { data, error } = await fromSca(client, "sca_contact_files")
    .select("id, source, source_ref, kind, bucket, path, mime_type, size_bytes, created_at")
    .eq("source", source)
    .eq("source_ref", sourceRef)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data : [];
}
