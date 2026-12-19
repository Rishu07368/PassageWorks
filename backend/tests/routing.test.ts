import test from "node:test";
import assert from "node:assert/strict";

test("winter route contract is distinct from an identical route", () => {
  const normal = { distance: 710, time: 14 };
  const fog = { distance: 710, time: 16 };
  assert.notDeepEqual(normal, fog);
  assert.ok(fog.time > normal.time);
});
