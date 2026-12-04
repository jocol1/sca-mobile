import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyLink, linkMatches, readLink, writeLink } from "./link";

describe("relation link", () => {
  it("round-trips a verified trusted person two steps away", () => {
    const stored = writeLink({
      ...emptyLink(),
      name: "Ông B",
      degree: "2",
      path: "Tôi → chị Hà → ông B",
      organization: "An Phú",
      industry: "Bất động sản",
      locality: "Đồng Nai",
      role: "Giám đốc",
      status: "verified",
      kind: "trusted",
      willing: "yes",
    });
    assert.deepEqual(readLink(stored), {
      name: "Ông B",
      degree: "2",
      path: "Tôi → chị Hà → ông B",
      organization: "An Phú",
      industry: "Bất động sản",
      locality: "Đồng Nai",
      role: "Giám đốc",
      status: "verified",
      kind: "trusted",
      willing: "yes",
    });
  });

  it("does not treat a common connector as willing to introduce", () => {
    const stored = writeLink({ ...emptyLink(), name: "Chị My", kind: "bridge" });
    assert.match(stored, /Người kết nối chung/);
    assert.match(stored, /Chưa rõ/);
    assert.equal(readLink(stored).willing, "unknown");
  });

  it("hides filled rows that miss the degree or place filter and keeps blank drafts", () => {
    const near = { ...emptyLink(), name: "A", degree: "1" as const, locality: "Huế" };
    const far = { ...emptyLink(), name: "B", degree: "3" as const, locality: "Huế" };
    assert.equal(linkMatches(near, { degree: "1", status: "", organization: "", industry: "", locality: "huế", role: "" }), true);
    assert.equal(linkMatches(far, { degree: "1", status: "", organization: "", industry: "", locality: "", role: "" }), false);
    assert.equal(linkMatches(emptyLink(), { degree: "1", status: "pending", organization: "x", industry: "", locality: "", role: "" }), true);
  });
});
