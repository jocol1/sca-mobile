import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scaApiPath } from "./apiPath";

describe("scaApiPath", () => {
  it("maps web URLs onto sca-api", () => {
    assert.equal(scaApiPath("/api/sca/dossiers/analyze?id=1"), "dossiers/analyze?id=1");
    assert.equal(scaApiPath("/api/smart-contact-ai/scan/card"), "sai/scan/card");
    assert.equal(scaApiPath("sai/directory"), "sai/directory");
  });
});
