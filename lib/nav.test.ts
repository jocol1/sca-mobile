import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ROUTE_KEYS } from "./navRoutes";

test("module nav has six CRM-matching sections", () => {
  assert.equal(MODULE_ROUTE_KEYS.length, 6);
  assert.deepEqual([...MODULE_ROUTE_KEYS], [
    "dashboard",
    "sources",
    "smart",
    "meetings",
    "messages",
    "settings",
  ]);
});
