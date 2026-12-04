import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ROUTE_KEYS } from "./navRoutes";

test("module nav has only the sections whose screens work", () => {
  assert.equal(MODULE_ROUTE_KEYS.length, 4);
  assert.deepEqual([...MODULE_ROUTE_KEYS], [
    "dashboard",
    "smart",
    "meetings",
    "settings",
  ]);
});
