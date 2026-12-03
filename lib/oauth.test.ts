import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapOAuthError, OAUTH_REDIRECT, supabaseGoogleCallback } from "./oauth.ts";

describe("oauth helpers", () => {
  it("keeps fixed app redirect", () => {
    assert.equal(OAUTH_REDIRECT, "sca://auth/callback");
  });

  it("builds supabase google callback", () => {
    assert.equal(
      supabaseGoogleCallback("https://cwzjzblkjbnzyywxowgw.supabase.co"),
      "https://cwzjzblkjbnzyywxowgw.supabase.co/auth/v1/callback",
    );
  });

  it("maps common google errors", () => {
    assert.match(mapOAuthError("redirect_uri_mismatch"), /Redirect URI/i);
    assert.match(mapOAuthError("unauthorized_client"), /Client ID\/Secret/i);
    assert.match(mapOAuthError("access_denied"), /hủy/i);
  });
});
