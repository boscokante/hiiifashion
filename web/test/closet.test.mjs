import test from "node:test"; import assert from "node:assert/strict";
import { pickLooks, alternatives, missing, wearing, readBackup } from "../closet.js";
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
test("backup rejects other files", () => { for (const t of ["nope", "{}", "null", '{"app":"x","pieces":[],"looks":[]}']) assert.throws(() => readBackup(t), /isn't a HiiiFashion/); assert.throws(() => readBackup('{"app":"hiiifashion","version":3,"pieces":[],"looks":[]}'), /newer/); });
test("backup drops unsafe ids, photos and values", () => {
  const d = readBackup(JSON.stringify({ app: "hiiifashion", version: 1, photos: { ok: "data:image/png;base64,AAAA", bad: "javascript:alert(1)", svg: "data:image/svg+xml;base64,AAAA" }, pieces: [{ id: 'x"><img>', name: "evil" }, { id: "p", name: "Tee", category: "constructor", photo: "bad" }, { id: "q", name: 5, category: "tops", photo: "ok" }], looks: [{ id: "l", pieces: ["p", "p", "a|b"], photos: ["ok", "svg"], weather: "x" }] }));
  assert.deepEqual(ids(d.pieces), ["p", "q"]); assert.equal(d.pieces[0].category, "extras"); assert.equal(d.pieces[0].photo, ""); assert.equal(d.pieces[1].name, "Unnamed piece"); assert.equal(d.photos.length, 1);
  assert.deepEqual(d.looks[0].pieces, ["p"]); assert.deepEqual(d.looks[0].photos, ["ok"]); assert.equal(d.looks[0].weather, "mild"); assert.deepEqual(d.wears, []);
});
