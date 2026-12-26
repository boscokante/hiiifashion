import test from "node:test"; import assert from "node:assert/strict";
import { pickLooks, alternatives, missing, wearing, readBackup, autoBoard, restack, clean, usedPhotos, packing, inside } from "../closet.js";
const map = list => new Map(list.map(x => [x.id, x]));
const piece = (id, category, more = {}) => ({ id, name: id, category, inWash: false, retired: false, ...more });
const look = (id, pieces, added, more = {}) => ({ id, name: id, photos: [], pieces, weather: "mild", occasion: "casual", favorite: true, lovedBy: [], added, ...more });
const closet = () => ({ pieces: map([piece("tee", "tops"), piece("knit", "tops"), piece("shirt", "tops"), piece("jeans", "bottoms"), piece("boots", "shoes")]), looks: map([look("a", ["tee", "jeans", "boots"], 1), look("b", ["shirt", "jeans"], 2, { lovedBy: ["Sam"] })]), wears: new Map() });
const ids = x => x.map(y => y.id), f = { favorites: true };

test("a dirty piece hides its look until it is swapped", () => {
  const c = closet(); c.pieces.get("tee").inWash = true;
  assert.deepEqual(ids(pickLooks(c, f).ready), ["b"]); assert.deepEqual(ids(pickLooks(c, f).waiting), ["a"]);
  assert.equal(pickLooks(c, f, { a: { tee: "knit" } }).ready.length, 2);
});
test("swaps leave the original look alone", () => { const l = closet().looks.get("a"); assert.deepEqual(wearing(l, { tee: "knit" }), ["knit", "jeans", "boots"]); assert.deepEqual(l.pieces, ["tee", "jeans", "boots"]); });
test("a worn look goes to the back", () => { const c = closet(); assert.deepEqual(ids(pickLooks(c, f).ready), ["b", "a"]); c.wears.set("w", { id: "w", lookID: "b", date: 5 }); assert.deepEqual(ids(pickLooks(c, f).ready), ["a", "b"]); });
test("proven pairings come first, unavailable pieces never", () => { const c = closet(); assert.deepEqual(ids(alternatives(c, c.looks.get("a"), "tee")), ["shirt", "knit"]); c.pieces.get("shirt").retired = true; assert.deepEqual(ids(alternatives(c, c.looks.get("a"), "tee")), ["knit"]); });
test("a deleted piece counts as missing", () => { const c = closet(); c.pieces.delete("boots"); assert.deepEqual(missing(c.looks.get("a"), c.pieces), ["boots"]); });
test("backup rejects other files", () => { for (const t of ["nope", "{}", "null", '{"app":"x","pieces":[],"looks":[]}']) assert.throws(() => readBackup(t), /isn't a HiiiFASHION/); assert.throws(() => readBackup('{"app":"hiiifashion","version":3,"pieces":[],"looks":[]}'), /newer/); });
test("backup drops unsafe ids, photos and values", () => {
  const d = readBackup(JSON.stringify({ app: "hiiifashion", version: 1, photos: { ok: "data:image/png;base64,AAAA", bad: "javascript:alert(1)", svg: "data:image/svg+xml;base64,AAAA" }, pieces: [{ id: 'x"><img>', name: "evil" }, { id: "p", name: "Tee", category: "constructor", photo: "bad" }, { id: "q", name: 5, category: "tops", photo: "ok" }], looks: [{ id: "l", pieces: ["p", "p", "a|b"], photos: ["ok", "svg"], weather: "x" }] }));
  assert.deepEqual(ids(d.pieces), ["p", "q"]); assert.equal(d.pieces[0].category, "extras"); assert.equal(d.pieces[0].photo, ""); assert.equal(d.pieces[1].name, "Unnamed piece"); assert.equal(d.photos.length, 1);
  assert.deepEqual(d.looks[0].pieces, ["p"]); assert.deepEqual(d.looks[0].photos, ["ok"]); assert.equal(d.looks[0].weather, "mild"); assert.deepEqual(d.wears, []);
});
test("a board starts tidy and fits", () => {
  const b = autoBoard([{ id: "a", category: "tops", ratio: 1 }, { id: "b", category: "bottoms", ratio: 2.2 }, { id: "c", category: "shoes", ratio: .5 }, { id: "d", category: "extras", ratio: 1 }]);
  assert.equal(b.length, 4);
  const ratio = { a: 1, b: 2.2, c: .5, d: 1 };
  for (const i of b) { assert.ok(i.x - i.w / 2 >= 0 && i.x + i.w / 2 <= 1000, i.id); const h = i.w * ratio[i.id] * 3 / 4; assert.ok(i.y - h / 2 >= -1 && i.y + h / 2 <= 1001, i.id); }
  assert.deepEqual(autoBoard([]), []);
});
test("forward and backward skip pieces that don't touch", () => {
  const touch = (a, b) => a !== "far" && b !== "far", all = ["a", "far", "b", "c"];
  assert.deepEqual(restack(all, 0, 1, touch), ["far", "b", "a", "c"]); assert.deepEqual(restack(all, 3, -1, touch), ["a", "far", "c", "b"]); assert.deepEqual(restack(["a", "b"], 1, 1), ["a", "b"]); assert.deepEqual(all.length, 4);
});
test("boards are checked, and old looks stay the same", () => {
  assert.ok(!("board" in clean("looks", { id: "l", pieces: ["p"] })));
  assert.deepEqual(clean("looks", { id: "l", board: [{ id: "p", x: 5000, y: "5", w: 1, r: 999, evil: 1 }, { id: "p" }, { id: '"><img>' }, null, { id: "me", photo: 1, x: 500, y: 500, w: 400 }] }).board, [{ id: "p", x: 1000, y: 0, w: 50, r: 180 }, { id: "me", photo: true, x: 500, y: 500, w: 400, r: 0 }]);
  assert.ok(usedPhotos({ pieces: [], looks: [{ photos: [], board: [{ id: "me", photo: true }, { id: "p" }] }] }).has("me"));
});
test("a trip suggests leaving home shoes only one look needs", () => {
  const c = closet(); c.pieces.set("loafers", piece("loafers", "shoes")); c.looks.set("c", look("c", ["knit", "jeans", "loafers"], 3)); c.looks.set("d", look("d", ["shirt", "jeans", "boots"], 4));
  const trip = { pieces: [], looks: ["a", "c", "d"], bag: "personal" }, p = packing(trip, c);
  assert.deepEqual(p.ideas, [{ piece: "loafers", look: "c", instead: "boots", saves: 6 }]); assert.ok(p.fits);
  const less = packing({ ...trip, skip: ["loafers"] }, c); assert.ok(less.liters < p.liters); assert.ok(!inside({ ...trip, skip: ["loafers"] }, c).includes("loafers")); assert.deepEqual(less.ideas, []);
});

test("a dress fills the space bottoms would, and swaps only with other dresses", () => {
  const b = autoBoard([{ id: "coat", category: "layers", ratio: 1 }, { id: "dress", category: "dresses", ratio: 2 }, { id: "heels", category: "shoes", ratio: .6 }]), at = Object.fromEntries(b.map(i => [i.id, i]));
  assert.ok(at.coat.x < at.dress.x && at.dress.x === at.heels.x && at.dress.y < at.heels.y);
  const d = readBackup(JSON.stringify({ app: "hiiifashion", version: 1, pieces: [["red", "dresses"], ["blue", "dresses"], ["tee", "tops"]].map(([id, category]) => ({ id, name: id, category })), looks: [{ id: "x", name: "X", pieces: ["red"] }] }));
  const data = { pieces: new Map(d.pieces.map(p => [p.id, p])), looks: new Map(d.looks.map(l => [l.id, l])) };
  assert.deepEqual(alternatives(data, d.looks[0], "red").map(p => p.id), ["blue"]);
});
