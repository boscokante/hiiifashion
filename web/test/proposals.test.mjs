import test from "node:test"; import assert from "node:assert/strict";
import { shared, changes, accept } from "../proposals.js"; import { clean, available, stats } from "../closet.js";
const piece = (id, more) => clean("pieces", { id, name: id, category: "tops", ...more }), look = (id, pieces, more) => clean("looks", { id, name: id, pieces, ...more }), map = l => new Map(l.map(x => [x.id, x]));
test("the shared copy leaves out private things", () => {
  const d = { pieces: [piece("a", { price: 90, notes: "gift", link: "https://x.example.com", bought: "2026-01-02" }), piece("old", { retired: true })], looks: [look("l", ["a"], { photos: ["me"], lovedBy: ["Sam"], board: [{ id: "me", photo: true, x: 1, y: 1, w: 100 }, { id: "a", x: 1, y: 1, w: 100 }] })] };
  const all = shared(d), text = JSON.stringify(all); for (const no of ["90", "gift", "example.com", "2026-01-02", "Sam", "old"]) assert.ok(!text.includes(no), no); assert.ok(text.includes("me"));
  const plain = shared(d, { selfies: false }); assert.deepEqual(plain.looks[0].photos, []); assert.deepEqual(plain.looks[0].board.map(i => i.id), ["a"]);
});
test("only real changes become ideas", () => {
  const base = { pieces: [piece("a"), piece("b")], looks: [look("l", ["a", "b"]), look("m", ["a", "b"])] };
  assert.deepEqual(changes(base, base), []);
  assert.deepEqual(changes({ ...base, looks: [{ ...base.looks[0], favorite: true, updated: 9 }, base.looks[1]] }, base), []);
  const c = changes({ pieces: [...base.pieces, piece("new"), piece("alone")], looks: [...base.looks, look("n", ["a", "new"])] }, base);
  assert.deepEqual(c.map(x => [x.look?.id, x.pieces.map(p => p.id)]), [["n", ["new"]], [undefined, ["alone"]]]);
});
test("accepting adds new pieces as to buy and never overwrites yours", () => {
  const mine = piece("a", { price: 50 }), old = { ...look("l", ["a"]), favorite: false, lovedBy: ["Kim"], added: 5 }, data = { pieces: map([mine]), looks: map([old]) };
  const r = accept({ from: "Sam", look: look("l", ["a", "new", "gone"], { name: "Better", board: [{ id: "gone", x: 1, y: 1, w: 90 }, { id: "new", x: 1, y: 1, w: 90 }] }), pieces: [piece("new"), piece("a", { name: "hijack" })] }, data);
  assert.deepEqual(r.pieces.map(p => p.id), ["new"]); assert.ok(r.pieces[0].wanted && !available(r.pieces[0]));
  assert.deepEqual(r.looks[0].pieces, ["a", "new"]); assert.deepEqual(r.looks[0].board.map(i => i.id), ["new"]); assert.equal(r.looks[0].favorite, false); assert.deepEqual(r.looks[0].lovedBy, ["Kim", "Sam"]); assert.equal(r.looks[0].added, 5);
  assert.equal(stats({ pieces: map([mine, r.pieces[0]]), wears: new Map() }).count, 1);
});
