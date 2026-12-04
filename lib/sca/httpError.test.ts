import assert from "node:assert/strict";
import { test } from "node:test";
import { ScaHttpError, scaErrorFromStatus } from "./httpError";

test("401, 403 and 503 keep the server sentence", () => {
  const expired = scaErrorFromStatus(401, { error: "Phiên đăng nhập hết hạn. Đăng nhập lại rồi thử lại." });
  assert.equal(expired.status, 401);
  assert.ok(expired instanceof ScaHttpError);

  const blocked = scaErrorFromStatus(403, { error: "profile_blocked" });
  assert.equal(blocked.message, "profile_blocked");

  const missing = scaErrorFromStatus(503, {});
  assert.equal(missing.message, "AI chưa cấu hình");
  assert.equal(missing.status, 503);
});
