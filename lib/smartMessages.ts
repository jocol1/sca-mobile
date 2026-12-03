import type { ScaDossier, ScaThread } from "./types";
import { dossierHeadline } from "./person";

export type SmartDmPeer = {
  dossierId: string;
  name: string;
};

/** Peers = Smart Contact dossiers (mobile DM is per dossier, not CRM user id). */
export function smartPeersOf(dossiers: ScaDossier[]): SmartDmPeer[] {
  return dossiers
    .filter((d) => d.stage !== "source" && !d.archivedAt)
    .map((d) => ({ dossierId: d.id, name: dossierHeadline(d) || d.displayName || "—" }));
}

/** Rooms gắn Smart peer — bỏ thread không gắn / gắn dossier không còn Smart. */
export function smartDmThreads(threads: ScaThread[], smartIds: Set<string>): ScaThread[] {
  return threads.filter((row) => Boolean(row.dossierId && smartIds.has(row.dossierId)));
}

export function peersWithoutThread(peers: SmartDmPeer[], threads: ScaThread[]): SmartDmPeer[] {
  const chatting = new Set(
    threads.map((row) => row.dossierId).filter((id): id is string => Boolean(id)),
  );
  return peers.filter((peer) => !chatting.has(peer.dossierId));
}

export function filterByQuery<T extends { name?: string; title?: string; preview?: string; dossierName?: string | null }>(
  rows: T[],
  query: string,
  nameOf: (row: T) => string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => {
    const hay = `${nameOf(row)} ${row.preview || ""}`.toLowerCase();
    return hay.includes(q);
  });
}
