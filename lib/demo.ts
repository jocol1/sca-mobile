import { seedAn, seedBinh } from "./demoSeed";
import type { ScaDossier, ScaDraftField, ScaSavedField } from "./types";

export const DEMO_USER = "admin";
export const DEMO_PASS = "123";

let demo = true;
let dossiers: ScaDossier[] = seed();

export function isDemoLogin(user: string, password: string): boolean {
  return user.trim().toLowerCase() === DEMO_USER && password === DEMO_PASS;
}

export function setDemoMode(on: boolean): void {
  demo = on;
  if (!on) dossiers = seed();
}

export function isDemoMode(): boolean {
  return demo;
}

function seed(): ScaDossier[] {
  return [
    {
      id: "demo-1",
      displayName: "Nguyễn Văn An",
      sourceText: "Nguyễn Văn An — CEO Công ty ABC",
      createdAt: "2026-11-20T00:00:00.000Z",
      isFavorite: true,
      fields: seedAn(),
    },
    {
      id: "demo-2",
      displayName: "Trần Thị Bình",
      sourceText: "Trần Thị Bình — Trưởng phòng kinh doanh XYZ",
      createdAt: "2026-11-22T00:00:00.000Z",
      fields: seedBinh(),
    },
  ];
}

function clone(row: ScaDossier): ScaDossier {
  return { ...row, fields: row.fields.map((item) => ({ ...item })) };
}

export function demoListDossiers(): ScaDossier[] {
  return dossiers.map(clone);
}

export function demoSaveDossier(input: { id?: string; sourceText: string; fields: ScaSavedField[] }): ScaDossier {
  const displayName = input.fields.find((item) => item.key === "full_name" || item.key === "alias")?.value?.trim() || "Hồ sơ";
  if (input.id) {
    const index = dossiers.findIndex((row) => row.id === input.id);
    if (index < 0) throw new Error("Không tìm thấy hồ sơ.");
    const next = { ...dossiers[index], displayName, sourceText: input.sourceText, fields: input.fields.map((item) => ({ ...item })) };
    dossiers[index] = next;
    return clone(next);
  }
  const created: ScaDossier = {
    id: `demo-${Date.now()}`,
    displayName,
    sourceText: input.sourceText,
    fields: input.fields.map((item) => ({ ...item })),
    createdAt: new Date().toISOString(),
  };
  dossiers = [created, ...dossiers];
  return clone(created);
}

export function demoSetFavorite(id: string, favorite: boolean): void {
  dossiers = dossiers.map((row) => (row.id === id ? { ...row, isFavorite: favorite } : row));
}

export function demoSetPinned(id: string, pinned: boolean): void {
  dossiers = dossiers.map((row) => (row.id === id ? { ...row, pinnedAt: pinned ? new Date().toISOString() : null } : row));
}

export function demoExtractFields(text: string): ScaDraftField[] {
  const line = text.trim().split(/\n/)[0]?.trim() ?? "";
  const phone = text.match(/0\d{9,10}/)?.[0];
  const fields: ScaDraftField[] = [];
  if (line) fields.push({ id: "demo-name", key: "full_name", value: line.slice(0, 80), kind: "fact", excerpt: line });
  if (phone) fields.push({ id: "demo-phone", key: "phone", value: phone, kind: "fact", excerpt: phone });
  return fields;
}
