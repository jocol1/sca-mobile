import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { peersWithoutThread, smartDmThreads, smartPeersOf } from "./smartMessages.ts";
import type { ScaDossier, ScaThread } from "./types.ts";

function dossier(id: string, name: string, stage: "smart" | "source" = "smart"): ScaDossier {
  return {
    id,
    displayName: name,
    sourceText: name,
    fields: [],
    createdAt: "2026-10-21T00:00:00.000Z",
    archivedAt: null,
    stage,
  };
}

function thread(id: string, dossierId: string | null): ScaThread {
  return {
    id,
    dossierId,
    dossierName: null,
    title: "Hội thoại",
    updatedAt: "2026-10-21T00:00:00.000Z",
  };
}

describe("smart messages (dossier DM)", () => {
  it("builds peers from Smart dossiers only", () => {
    const peers = smartPeersOf([dossier("a", "Nam"), dossier("b", "Lan", "source")]);
    assert.deepEqual(
      peers.map((p) => p.dossierId),
      ["a"],
    );
  });

  it("keeps threads linked to Smart peers", () => {
    const rooms = smartDmThreads(
      [thread("r1", "a"), thread("r2", "z"), thread("r3", null)],
      new Set(["a", "b"]),
    );
    assert.deepEqual(
      rooms.map((r) => r.id),
      ["r1"],
    );
  });

  it("lists Smart people who do not have a DM yet", () => {
    const peers = smartPeersOf([dossier("a", "Nam"), dossier("b", "Lan")]);
    assert.deepEqual(
      peersWithoutThread(peers, [thread("r1", "a")]).map((p) => p.name),
      ["Lan"],
    );
  });
});
