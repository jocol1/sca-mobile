import assert from "node:assert/strict";
import { test } from "node:test";
import { authPhoneOf, phoneJustVerified } from "./myPhones";

test("turns a saved number into the form Supabase Auth expects", () => {
  assert.equal(authPhoneOf("0901 234 567"), "+84901234567");
  assert.equal(authPhoneOf("+84 901 234 567"), "+84901234567");
  assert.equal(authPhoneOf("12025550123"), "+12025550123");
  assert.equal(authPhoneOf("123"), null);
});

test("a number counts as verified only right after its OTP, on this account", () => {
  const now = new Date("2026-12-07T10:00:00Z");
  const user = { phone: "84901234567", phone_confirmed_at: "2026-12-07T09:58:00Z" };
  assert.ok(phoneJustVerified(user, "0901234567", now));
  assert.ok(!phoneJustVerified(user, "0912345678", now), "another number");
  assert.ok(!phoneJustVerified({ ...user, phone_confirmed_at: "2026-12-07T09:00:00Z" }, "0901234567", now), "too old");
  assert.ok(!phoneJustVerified({ ...user, phone_confirmed_at: null }, "0901234567", now), "never confirmed");
  assert.ok(!phoneJustVerified({ phone: "", phone_confirmed_at: "2026-12-07T09:59:00Z" }, "0901234567", now), "no phone");
});
