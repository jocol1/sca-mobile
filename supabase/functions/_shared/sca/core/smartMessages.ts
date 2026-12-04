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
