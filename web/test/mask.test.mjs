import test from "node:test"; import assert from "node:assert/strict";
test("white space around a person is found, and real backgrounds are left alone", async () => {
  const { edges } = await import("../mask.js"), w = 60, h = 90, px = new Uint8ClampedArray(w * h * 4).fill(253), box = (l, t, W, H, v) => { for (let y = t; y < t + H; y++) for (let x = l; x < l + W; x++) px.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3); };
  assert.equal(edges(px, w, h), null); box(20, 10, 15, 70, 90); px.fill(0, 0, 3); assert.deepEqual(edges(px, w, h), [20, 10, 15, 70]);
  box(0, 0, w, h, 120); assert.equal(edges(px, w, h), null);
});
