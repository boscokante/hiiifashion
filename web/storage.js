// Everything lives in this browser's IndexedDB. Nothing is sent anywhere.
const KINDS = ["pieces", "looks", "wears"];
let db;
const done = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error || new Error("Storage is full or blocked.")); });
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export const data = { pieces: new Map(), looks: new Map(), wears: new Map() };
const blobs = new Map(), urls = new Map();
const tabs = "BroadcastChannel" in self ? new BroadcastChannel("hiiifashion") : null;

export async function open(onOtherTab) {
  const r = indexedDB.open("hiiifashion", 1);
  r.onupgradeneeded = () => { for (const k of KINDS) r.result.createObjectStore(k, { keyPath: "id" }); r.result.createObjectStore("photos"); };
  db = await ask(r);
  await load();
  if (tabs) tabs.onmessage = async () => { await load(); onOtherTab(); };
}
async function load() {
  const tx = db.transaction([...KINDS, "photos"]);
  const [lists, keys, values] = await Promise.all([Promise.all(KINDS.map(k => ask(tx.objectStore(k).getAll()))), ask(tx.objectStore("photos").getAllKeys()), ask(tx.objectStore("photos").getAll())]);
  KINDS.forEach((k, i) => { data[k].clear(); for (const x of lists[i]) data[k].set(x.id, x); });
  keys.forEach((k, i) => blobs.set(k, values[i]));
}
export function photoURL(id) {
  if (!urls.has(id)) { const b = blobs.get(id); if (!b) return ""; urls.set(id, URL.createObjectURL(b)); }
  return urls.get(id);
}
/** Writes any mix of records and photos together: all of it saves or none of it does. */
export async function put({ photos = [], ...records }) {
  const tx = db.transaction([...KINDS, "photos"], "readwrite"), end = done(tx);
  for (const [id, blob] of photos) tx.objectStore("photos").put(blob, id);
  for (const k of KINDS) for (const x of records[k] || []) tx.objectStore(k).put(x);
  await end;
  for (const [id, blob] of photos) { blobs.set(id, blob); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } }
  for (const k of KINDS) for (const x of records[k] || []) data[k].set(x.id, x);
  tabs?.postMessage("changed");
}
export async function remove(kind, id) {
  const tx = db.transaction(kind, "readwrite"), end = done(tx);
  tx.objectStore(kind).delete(id);
  await end;
  data[kind].delete(id);
  tabs?.postMessage("changed");
}
export async function eraseAll() {
  const tx = db.transaction([...KINDS, "photos"], "readwrite"), end = done(tx);
  for (const k of [...KINDS, "photos"]) tx.objectStore(k).clear();
  await end;
  for (const k of KINDS) data[k].clear();
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear(); blobs.clear();
  tabs?.postMessage("changed");
}
const toDataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function backup() {
  const used = new Set([...[...data.pieces.values()].map(p => p.photo), ...[...data.looks.values()].flatMap(l => l.photos)]), photos = {};
  for (const [id, b] of blobs) if (used.has(id)) photos[id] = await toDataURL(b);
  return JSON.stringify({ app: "hiiifashion", version: 1, ...Object.fromEntries(KINDS.map(k => [k, [...data[k].values()]])), photos });
}
export function toBlob(dataURL) {
  const [head, body] = dataURL.split(","), raw = atob(body), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5, head.indexOf(";")) });
}
