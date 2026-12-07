import { getDmPeerUserId, type Room } from "../vendor/roomDisplay.ts";
import { chatPhoneOf, dossierHeadline, dossierMeta } from "./person.ts";
import type { ScaDossier } from "../types.ts";

export type SmartMessagePeer = {
  dossierId: string;
  name: string;
  userId: string;
};

/** DMs whose other participant is a Smart Contact with an app account. */
export function smartDmRooms(rooms: Room[], currentUserId: string, smartUserIds: Set<string>): Room[] {
  return rooms.filter((room) => {
    if (room.type !== "dm") return false;
    const peer = getDmPeerUserId(room, currentUserId);
    return Boolean(peer && smartUserIds.has(peer));
  });
}

export function smartUserIdsOf(peers: SmartMessagePeer[]): Set<string> {
  return new Set(peers.map((peer) => peer.userId));
}

export function peersWithoutRoom(
  peers: SmartMessagePeer[],
  rooms: Room[],
  currentUserId: string,
): SmartMessagePeer[] {
  const chatting = new Set(
    smartDmRooms(rooms, currentUserId, smartUserIdsOf(peers)).map((room) => getDmPeerUserId(room, currentUserId)),
  );
  return peers.filter((peer) => !chatting.has(peer.userId));
}

export function peerPhonesFromDossiers(dossiers: ScaDossier[]): { dossier: ScaDossier; phone: string }[] {
  const out: { dossier: ScaDossier; phone: string }[] = [];
  for (const dossier of dossiers) {
    const phone = chatPhoneOf(dossierMeta(dossier).phone);
    if (phone) out.push({ dossier, phone });
  }
  return out;
}

const EMAIL_RE = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/gi;

/** Emails written anywhere in a person's fields (Smart Contact keeps them in notes, e.g. "Email: a@b.vn"). */
export function emailsOfDossier(dossier: ScaDossier): string[] {
  const found = new Set<string>();
  for (const field of dossier.fields ?? []) {
    for (const match of String(field.value ?? "").match(EMAIL_RE) ?? []) found.add(match.toLowerCase());
  }
  return [...found];
}

const PHONE_SPLIT_RE = /[,;/|\n]|\s(?:hoặc|hoac|or|và|va|and)\s/i;

/** One phone text → numbers. A chunk too long for one number is split on spaces once a number is complete. */
function phonesOfText(text: string): string[] {
  const out: string[] = [];
  for (const chunk of text.split(PHONE_SPLIT_RE)) {
    const whole = chatPhoneOf(chunk);
    if (!whole) continue;
    if (chunk.replace(/[^\d]/g, "").length <= 12) {
      out.push(whole);
      continue;
    }
    let current = "";
    for (const group of chunk.split(/\s+/)) {
      current += group.replace(/[^\d]/g, "");
      if (current.length >= (current.startsWith("84") ? 11 : 10)) {
        const phone = chatPhoneOf(current);
        if (phone) out.push(phone);
        current = "";
      }
    }
    const rest = chatPhoneOf(current);
    if (rest) out.push(rest);
  }
  return out;
}

/** Every number in a person's phone fields (one field can hold several: "0901…, 0912…"). */
export function phonesOfDossier(dossier: ScaDossier): string[] {
  const found = new Set<string>();
  for (const field of dossier.fields ?? []) {
    if (field.key !== "phone") continue;
    for (const phone of phonesOfText(String(field.value ?? ""))) found.add(phone);
  }
  return [...found];
}

export type PeerContact = { dossier: ScaDossier; phones: string[]; emails: string[] };

/** Phone and emails of each saved person, for finding who has an app account. */
export function peerContactsFromDossiers(dossiers: ScaDossier[]): PeerContact[] {
  return dossiers
    .map((dossier) => ({ dossier, phones: phonesOfDossier(dossier), emails: emailsOfDossier(dossier) }))
    .filter((row) => row.phones.length > 0 || row.emails.length > 0);
}

/** Saved people whose phone or email belongs to an app account: one peer per account. */
export function peersFromContactMatches(
  rows: PeerContact[],
  userIdByPhone: Map<string, string>,
  userIdByEmail: Map<string, string>,
): SmartMessagePeer[] {
  const seen = new Set<string>();
  const out: SmartMessagePeer[] = [];
  for (const row of rows) {
    const userId =
      row.phones.map((phone) => userIdByPhone.get(phone)).find(Boolean) ??
      row.emails.map((email) => userIdByEmail.get(email)).find(Boolean);
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    out.push({ dossierId: row.dossier.id, name: dossierHeadline(row.dossier), userId });
  }
  return out;
}

export function peersFromPhoneMap(
  rows: { dossier: ScaDossier; phone: string }[],
  userIdByPhone: Map<string, string>,
): SmartMessagePeer[] {
  const seen = new Set<string>();
  const out: SmartMessagePeer[] = [];
  for (const row of rows) {
    const userId = userIdByPhone.get(row.phone);
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    out.push({ dossierId: row.dossier.id, name: dossierHeadline(row.dossier), userId });
  }
  return out;
}
