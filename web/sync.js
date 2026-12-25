// Keeps this device and a private GitHub repository the person owns in step. Off until they set it up.
import { cleanAll, merge, usedPhotos, KINDS, isID, fromBase64 } from "./closet.js";
const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const encode = text => b64(new TextEncoder().encode(text)), decode = body => new TextDecoder().decode(fromBase64(body.replace(/\s/g, "")));
export const isRepo = v => /^[\w.-]+\/[\w.-]+$/.test(v);
const MESSAGE = { 401: "GitHub didn't accept that token. It may have expired.", 403: "That token isn't allowed to change this repository.", 404: "GitHub couldn't find that repository with this token." };

function github({ repo, token }) {
  return async (path, body, method = body ? "POST" : "GET") => {
    const r = await fetch(`https://api.github.com/repos/${repo}${path}`, { method, cache: "no-store", headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" }, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(MESSAGE[r.status] || `GitHub had a problem (${r.status}).`), { status: r.status });
    return r.json();
  };
}
async function each(list, work, wide = 6) { const todo = [...list]; await Promise.all(Array.from({ length: wide }, async () => { while (todo.length) await work(todo.shift()); })); }
const sorted = c => Object.fromEntries(KINDS.map(k => [k, [...c[k]].sort((a, b) => a.id < b.id ? -1 : 1)]));
export const fileText = c => JSON.stringify({ app: "hiiifashion", version: 2, ...sorted(c) }, null, 1) + "\n";

/** One round: download, join, save here, then upload what GitHub is missing. Returns true if this device changed. */
export async function sync(settings, store, tries = 3) {
  const api = github(settings), info = await api("");
  if (!info.private) throw new Error("That repository is public. Use a private one, because it will hold your photos.");
  const branch = encodeURIComponent(info.default_branch || "main");
  let head;
  try { head = (await api(`/git/ref/heads/${branch}`)).object.sha; }
  catch (e) {
    if (e.status !== 409 && e.status !== 404) throw e;
    head = (await api("/contents/README.md", { message: "Start closet", content: encode("# My HiiiFashion closet\n\nKeep this repository private.\n") }, "PUT")).commit.sha;
  }
  const base = await api(`/git/commits/${head}`), { tree, truncated } = await api(`/git/trees/${base.tree.sha}?recursive=1`);
  if (truncated) throw new Error("That repository is too big to sync.");
  const file = tree.find(f => f.path === "closet.json"), there = new Map(tree.filter(f => f.type === "blob" && f.path.startsWith("photos/") && isID(f.path.slice(7))).map(f => [f.path.slice(7), f.sha]));
  let theirs = cleanAll({});
  if (file) {
    const d = JSON.parse(decode((await api(`/git/blobs/${file.sha}`)).content));
    if (d?.app !== "hiiifashion") throw new Error("closet.json in that repository isn't a HiiiFashion closet.");
    if (d.version > 2) throw new Error("That closet was saved by a newer version. Update the app first.");
    theirs = cleanAll(d);
  }
  const before = store.lists(), joined = merge(before, theirs), used = usedPhotos(joined), here = new Set(store.photoIDs()), got = [];
  await each([...used].filter(id => !here.has(id) && there.has(id)), async id => got.push([id, new Blob([fromBase64((await api(`/git/blobs/${there.get(id)}`)).content.replace(/\s/g, ""))], { type: "image/jpeg" })]));
  const moved = got.length > 0 || fileText(joined) !== fileText(before);
  if (moved) await store.replace(joined, got, before);
  const send = [...used].filter(id => here.has(id) && !there.has(id));
  if (!send.length && file && fileText(joined) === fileText(theirs)) return moved;
  const add = [{ path: "closet.json", mode: "100644", type: "blob", content: fileText(joined) }];
  await each(send, async id => { const { sha } = await api("/git/blobs", { encoding: "base64", content: b64(new Uint8Array(await store.photo(id).arrayBuffer())) }); add.push({ path: `photos/${id}`, mode: "100644", type: "blob", sha }); }, 3);
  const next = await api("/git/trees", { base_tree: base.tree.sha, tree: add }), commit = await api("/git/commits", { message: "Update closet", tree: next.sha, parents: [head] });
  try { await api(`/git/refs/heads/${branch}`, { sha: commit.sha }, "PATCH"); }
  catch (e) { if (e.status !== 422 || tries < 2) throw e; return await sync(settings, store, tries - 1) || moved; }
  return moved;
}
