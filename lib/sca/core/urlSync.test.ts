import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scaUrlSync } from "./urlSync";

describe("scaUrlSync", () => {
  it("returns to the list when the URL has no person and a dossier is open", () => {
    assert.deepEqual(
      scaUrlSync({
        isNew: false,
        personId: null,
        phase: { name: "saved", dossier: { id: "p1" } },
      }),
      { type: "list" },
    );
  });

  it("does not put the person back in the URL after the user left the dossier", () => {
    const action = scaUrlSync({
      isNew: false,
      personId: null,
      phase: { name: "saved", dossier: { id: "p1" } },
    });
    assert.notEqual(action.type, "writePerson");
  });

  it("writes the saved id after creating from ?new=1", () => {
    assert.deepEqual(
      scaUrlSync({
        isNew: true,
        personId: null,
        phase: { name: "saved", dossier: { id: "p1" } },
      }),
      { type: "writePerson", id: "p1" },
    );
  });

  it("keeps the open dossier when the URL still has that id", () => {
    assert.deepEqual(
      scaUrlSync({
        isNew: false,
        personId: "p1",
        phase: { name: "saved", dossier: { id: "p1" } },
      }),
      { type: "none" },
    );
  });

  it("opens the person when the list gets ?id=", () => {
    assert.deepEqual(
      scaUrlSync({
        isNew: false,
        personId: "p1",
        phase: { name: "list" },
      }),
      { type: "open", id: "p1" },
    );
  });
});
