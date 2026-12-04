import { corePersonName } from "./person.ts";
import type { ScaDossier, ScaSavedField } from "../types.ts";

/**
 * Smart Contact list ↔ a file. The export keeps what makes a contact: its fields and original notes (not photos, library
 * documents, analyses or notes about people on the network). The import reads the same file back.
 */
export const CONTACTS_FORMAT = "smart-contact-export";
export const CONTACTS_VERSION = 1;
/** Contacts sent to the server per request (keeps each request small). */
export const CONTACTS_IMPORT_BATCH = 40;
/** The most contacts one import reads. */
export const CONTACTS_IMPORT_MAX = 1000;

export type ExportedContact = {
  displayName: string;
  sourceText: string;
  fields: ScaSavedField[];
  sourceKey?: string | null;
};

export type ContactsFile = {
  format: typeof CONTACTS_FORMAT;
  version: number;
  exportedAt: string;
  count: number;
  contacts: ExportedContact[];
};

export function buildContactsFile(dossiers: readonly ScaDossier[], now = new Date()): ContactsFile {
  const contacts = dossiers.map((dossier) => ({
    displayName: dossier.displayName,
    sourceText: dossier.sourceText,
    fields: dossier.fields,
    ...(dossier.sourceKey ? { sourceKey: dossier.sourceKey } : {}),
  }));
  return { format: CONTACTS_FORMAT, version: CONTACTS_VERSION, exportedAt: now.toISOString(), count: contacts.length, contacts };
}

export function contactsFileName(now = new Date()): string {
  return `smart-contact-${now.toISOString().slice(0, 10)}.json`;
}

/** The contacts in a file's text; throws a short message when it is not a Smart Contact export. */
export function readContactsFile(text: string): unknown[] {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    throw new Error("notJson");
  }
  const file = data as Partial<ContactsFile> | null;
  if (!file || typeof file !== "object" || file.format !== CONTACTS_FORMAT || !Array.isArray(file.contacts)) throw new Error("notExport");
  if (typeof file.version === "number" && file.version > CONTACTS_VERSION) throw new Error("newerVersion");
  return file.contacts.slice(0, CONTACTS_IMPORT_MAX);
}

/** Who a contact is, for spotting one that is already in the list: the name without titles, and the phone's digits. */
export function contactIdentity(displayName: string, fields: readonly Pick<ScaSavedField, "key" | "value">[]): { name: string; phone: string } {
  const phone = fields.find((field) => field.key === "phone")?.value.replace(/\D/g, "") ?? "";
  return { name: corePersonName(displayName), phone };
}

/** Same name, and the same phone when both have one. */
export function sameContact(a: { name: string; phone: string }, b: { name: string; phone: string }): boolean {
  if (!a.name || a.name !== b.name) return false;
  return !a.phone || !b.phone || a.phone === b.phone;
}

export type ContactsImportResult = { created: number; skipped: number; failed: number };

export function addImportResults(a: ContactsImportResult, b: ContactsImportResult): ContactsImportResult {
  return { created: a.created + b.created, skipped: a.skipped + b.skipped, failed: a.failed + b.failed };
}
