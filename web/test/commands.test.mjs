import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, clean, cleanAll, merge, stats, toCSV, dayKey, dayTime, isDay } from "../closet.js";
import { run, apply, describe, TOOLS } from "../commands.js";
import { sync, fileText } from "../sync.js";

const closet = () => {
  const d = cleanAll({ pieces: [{ id: "tee", name: "Tee", category: "tops", price: 20 }, { id: "jeans", name: "Jeans", category: "bottoms" }, { id: "boots", name: "Boots", category: "shoes" }], looks: [{ id: "day", name: "Day", pieces: ["tee", "jeans"] }] });
  return Object.fromEntries(KINDS.map(k => [k, new Map(d[k].map(r => [r.id, r]))]));
};
const go = (data, name, input, more = {}) => { const out = run(name, input, { data, ...more }); apply(data, out, more.now); return out; };

test("adds and changes a piece without losing other details", () => {
  const data = closet(), out = go(data, "save_piece", { name: "Hat", category: "extras", photo: 1 }, { photos: { 1: "p-1" } }), hat = out.put.pieces[0];
  assert.equal(data.pieces.get(hat.id).photo, "p-1");
  go(data, "save_piece", { id: hat.id, price: 12.5 });
  assert.deepEqual([data.pieces.get(hat.id).name, data.pieces.get(hat.id).price, data.pieces.get(hat.id).photo], ["Hat", 12.5, "p-1"]);
});
test("turning a saved photo makes a new one and keeps the piece", () => {
  const data = closet(); assert.throws(() => run("save_piece", { id: "tee", turn: "left" }, { data }), /no photo/);
  data.pieces.get("tee").photo = "p-old"; const out = go(data, "save_piece", { id: "tee", turn: "left" }), tee = data.pieces.get("tee");
  assert.deepEqual([out.turn.from, out.turn.by, out.turn.to === tee.photo, tee.photo !== "p-old", "turn" in tee], ["p-old", "left", true, true, false]);
  assert.throws(() => run("save_piece", { id: "tee", turn: "sideways" }, { data }), /isn't valid/);
});
test("refuses bad input and changes nothing", () => {
  const data = closet(), before = JSON.stringify([...data.pieces]);
  for (const [n, i] of [["save_piece", { name: "X" }], ["save_piece", { id: "nope", name: "X" }], ["save_piece", { id: "tee", photo: 3 }], ["save_piece", { id: "tee", color: 5 }], ["save_piece", { id: "tee", link: "javascript:alert(1)" }], ["mark_pieces", { ids: ["tee"] }], ["save_look", { name: "A", pieces: ["tee"] }], ["plan_look", { date: "2026-02-30", look: "day" }], ["log_wear", { look: "day", date: "2999-01-01" }], ["save_piece", { id: "tee", sneaky: 1 }], ["save_look", { id: "constructor", name: "A" }], ["launch", {}]])
    assert.throws(() => run(n, i, { data }), undefined, n + JSON.stringify(i));
  assert.equal(JSON.stringify([...data.pieces]), before);
});
test("swaps are for today and can be undone", () => {
  const data = closet(), a = run("swap_piece", { look: "day", from: "tee", to: "boots" }, { data });
  assert.deepEqual(a.swaps, { day: { tee: "boots" } });
  assert.deepEqual(run("swap_piece", { look: "day", from: "tee", to: "tee" }, { data, swaps: a.swaps }).swaps, {});
  assert.deepEqual(run("log_wear", { look: "day" }, { data, swaps: a.swaps }).put.wears[0].pieces, ["boots", "jeans"]);
});
test("plans, lists and deletions", () => {
  const data = closet(); go(data, "plan_look", { date: "2027-01-02", look: "day" }); assert.equal(data.plans.get("2027-01-02").lookID, "day");
  go(data, "plan_look", { date: "2027-01-02" }); assert.equal(data.plans.size, 0); assert.ok(data.gone.has("plans:2027-01-02"));
  const id = go(data, "save_list", { name: "LA", pieces: ["tee"], items: ["Toothbrush"] }).put.lists[0].id; assert.deepEqual(data.lists.get(id).items, ["Toothbrush"]);
  go(data, "delete_look", { id: "day" }); assert.equal(data.looks.size, 0); assert.equal(data.pieces.size, 3);
});
test("the AI's view marks what isn't ready", () => {
  const data = closet(); go(data, "mark_pieces", { ids: ["tee"], in_wash: true });
  const t = describe(data); assert.match(t, /tee \| Tee .*IN THE WASH/); assert.match(t, /day \| Day .*NOT READY: Tee/);
  assert.ok(TOOLS.every(x => x.input_schema.additionalProperties === false));
});
test("cost per wear and spreadsheet", () => {
  const data = closet(); go(data, "log_wear", { look: "day" }); go(data, "log_wear", { look: "day", date: "2026-01-05" });
  const s = stats(data); assert.equal(s.rows.get("tee").perWear, 10); assert.equal(s.value, 20);
  data.pieces.get("tee").name = '=SUM(1), "x"'; assert.match(toCSV(data), /"'=SUM\(1\), ""x"""/);
});
test("days survive a round trip", () => { assert.equal(dayKey(dayTime("2026-03-08")), "2026-03-08"); assert.ok(!isDay("2026-13-01")); assert.ok(!isDay("x")); });
test("records from outside are cleaned", () => {
  assert.equal(clean("pieces", { id: "../x" }), null); assert.equal(clean("wears", { id: "w" }), null);
  const p = clean("pieces", { id: "a", category: "__proto__", link: "javascript:1", tags: ["a", "a", 3], price: -4 }); assert.deepEqual([p.category, p.link, p.tags, p.price], ["extras", "", ["a"], 0]);
});
test("merging keeps the newest change and respects deletions", () => {
  const a = cleanAll({ pieces: [{ id: "x", name: "Old", updated: 1 }, { id: "y", updated: 1 }] }), b = cleanAll({ pieces: [{ id: "x", name: "New", updated: 2 }], gone: [{ id: "pieces:y", updated: 3 }] });
  for (const m of [merge(a, b), merge(b, a)]) { assert.deepEqual(m.pieces.map(p => p.name), ["New"]); assert.equal(m.gone.length, 1); }
  const c = cleanAll({ pieces: [{ id: "y", name: "Back", updated: 9 }] }); assert.deepEqual(merge(merge(a, b), c).pieces.map(p => p.name).sort(), ["Back", "New"]);
});

/** A stand-in for GitHub's API. `race` makes someone else push just before our first update. */
function fakeGitHub({ priv = true, race } = {}) {
  const blobs = new Map(), trees = new Map(), commits = new Map(); let ref = null, n = 0; const id = p => p + ++n, b64 = s => Buffer.from(s).toString("base64");
  const commit = files => { const t = id("t"), c = id("c"); trees.set(t, files); commits.set(c, t); return c; };
  const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
  const hub = { files: () => trees.get(commits.get(ref)), text: p => Buffer.from(blobs.get(hub.files().get(p)), "base64").toString(), push(lists) { const s = id("b"); blobs.set(s, b64(fileText(lists))); ref = commit(new Map([...(ref ? hub.files() : []), ["closet.json", s]])); }, commits: () => commits.size };
  globalThis.fetch = async (url, { method, body }) => {
    const p = url.replace(/^https:\/\/api\.github\.com\/repos\/me\/closet/, ""), d = body && JSON.parse(body);
    if (p === "") return reply({ private: priv, default_branch: "main" });
    if (p.startsWith("/git/ref/")) return ref ? reply({ object: { sha: ref } }) : reply({}, 409);
    if (p === "/contents/README.md" && method === "PUT") { const s = id("b"); blobs.set(s, d.content); ref = commit(new Map([["README.md", s]])); return reply({ commit: { sha: ref } }); }
    if (p.startsWith("/git/commits/")) return reply({ tree: { sha: commits.get(p.slice(13)) } });
    if (p.startsWith("/git/trees/")) return reply({ tree: [...trees.get(p.slice(11).split("?")[0])].map(([path, sha]) => ({ path, sha, type: "blob" })) });
    if (p.startsWith("/git/blobs/")) return reply({ content: blobs.get(p.slice(11)) });
    if (p === "/git/blobs") { const s = id("b"); blobs.set(s, d.content); return reply({ sha: s }); }
    if (p === "/git/trees") { const t = id("t"), files = new Map(trees.get(d.base_tree)); for (const f of d.tree) { let s = f.sha; if (!s) { s = id("b"); blobs.set(s, b64(f.content)); } files.set(f.path, s); } trees.set(t, files); return reply({ sha: t }); }
    if (p === "/git/commits") { const c = id("c"); commits.set(c, d.tree); hub.parent = d.parents[0]; hub.made = c; return reply({ sha: c }); }
    if (method === "PATCH") { if (race) { race(hub); race = null; } if (hub.parent !== ref) return reply({}, 422); ref = d.sha; return reply({}); }
    throw new Error("Unexpected " + method + p);
  };
  return hub;
}
function fakeStore(raw, photos = {}) {
  let l = cleanAll(raw); const ph = new Map(Object.entries(photos).map(([k, v]) => [k, new Blob([v])]));
  return { lists: () => l, photoIDs: () => [...ph.keys()], photo: id => ph.get(id), replace: async (m, got) => { l = m; got.forEach(([k, b]) => ph.set(k, b)); } };
}
const me = { repo: "me/closet", token: "t" };
test("two devices end up the same through GitHub", async () => {
  const hub = fakeGitHub(), a = fakeStore({ pieces: [{ id: "x", name: "Tee", photo: "p-x", updated: 5 }] }, { "p-x": "picture" }), b = fakeStore({ pieces: [{ id: "y", name: "Hat", updated: 6 }] });
  await sync(me, a); assert.ok(hub.files().has("photos/p-x"));
  assert.equal(await sync(me, b), true); assert.equal(await b.photo("p-x").text(), "picture"); assert.equal(b.lists().pieces.length, 2);
  assert.equal(await sync(me, a), true); assert.equal(fileText(a.lists()), fileText(b.lists()));
  const n = hub.commits(); assert.equal(await sync(me, a), false); assert.equal(hub.commits(), n, "no change means no commit");
});
test("a change made during a sync isn't lost", async () => {
  const hub = fakeGitHub({ race: h => h.push(cleanAll({ pieces: [{ id: "z", name: "From Claude", updated: 8 }] })) }), a = fakeStore({ pieces: [{ id: "x", name: "Tee", updated: 5 }] });
  await sync(me, a); assert.match(hub.text("closet.json"), /From Claude/); assert.match(hub.text("closet.json"), /Tee/); assert.equal(a.lists().pieces.length, 2);
});
test("won't put a closet in a public repository", async () => { fakeGitHub({ priv: false }); await assert.rejects(sync(me, fakeStore({})), /public/); });
