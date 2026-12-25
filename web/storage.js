// Everything lives in this browser's IndexedDB. Only sync.js and chat.js send anything out, and only once the person sets them up.
import { KINDS, cleanAll, usedPhotos, fromBase64 } from "./closet.js";
let db; const told = [], room = new URLSearchParams(self.location?.search).get("for"), NAME = room && /^[0-9a-f-]{36}$/.test(room) ? `hiiifashion-for-${room}` : "hiiifashion";
const done = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error || new Error("Storage is full or blocked.")); });
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const ALL = [...KINDS, "photos"];

export const data = Object.fromEntries(KINDS.map(k => [k, new Map()]));
const blobs = new Map(), urls = new Map();
const tabs = "BroadcastChannel" in self ? new BroadcastChannel(NAME) : null;

/** The closet being styled, when it belongs to someone else. Each one is kept apart from your own. */
export const styling = NAME === "hiiifashion" ? "" : room;
/** Opens the closet. `onBlocked` runs if an older version in another tab is holding it; this carries on once that tab closes. */
export async function open(onOtherTab, onBlocked) {
  const r = indexedDB.open(NAME, 2);
  r.onupgradeneeded = () => { for (const k of ALL) if (!r.result.objectStoreNames.contains(k)) k === "photos" ? r.result.createObjectStore(k) : r.result.createObjectStore(k, { keyPath: "id" }); };
  r.onblocked = onBlocked;
  db = await ask(r);
  db.onversionchange = () => db.close();
  await load();
  if (tabs) tabs.onmessage = async () => { await load(); onOtherTab(); };
}
/** Calls back after every change made on this device. */
export const onChange = f => told.push(f);
const tell = () => { tabs?.postMessage("changed"); told.forEach(f => f()); };

async function load() {
  const tx = db.transaction(ALL);
  const [lists, keys, values] = await Promise.all([Promise.all(KINDS.map(k => ask(tx.objectStore(k).getAll()))), ask(tx.objectStore("photos").getAllKeys()), ask(tx.objectStore("photos").getAll())]);
  const good = cleanAll(Object.fromEntries(KINDS.map((k, i) => [k, lists[i]])));
  for (const k of KINDS) { data[k].clear(); for (const x of good[k]) data[k].set(x.id, x); }
  blobs.clear(); keys.forEach((k, i) => blobs.set(k, values[i]));
}
export const photo = id => blobs.get(id);
export const photoIDs = () => [...blobs.keys()];
export function photoURL(id) {
  if (!urls.has(id)) { const b = blobs.get(id); if (!b) return ""; urls.set(id, URL.createObjectURL(b)); }
  return urls.get(id);
}
const keep = (id, blob) => { blobs.set(id, blob); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } };

/** Saves records, photos and deletions together: all of it saves or none of it does. */
export async function put({ photos = [], remove = [], ...records }) {
  const now = Date.now(), tx = db.transaction(ALL, "readwrite"), end = done(tx), next = {};
  for (const [id, blob] of photos) tx.objectStore("photos").put(blob, id);
  for (const k of KINDS) for (const x of next[k] = (records[k] || []).map(r => ({ ...r, updated: now }))) { tx.objectStore(k).put(x); tx.objectStore("gone").delete(`${k}:${x.id}`); }
  const gone = remove.map(([k, id]) => ({ id: `${k}:${id}`, updated: now }));
  remove.forEach(([k, id], i) => { tx.objectStore(k).delete(id); tx.objectStore("gone").put(gone[i]); });
  await end;
  photos.forEach(p => keep(...p));
  for (const k of KINDS) for (const x of next[k]) { data[k].set(x.id, x); data.gone.delete(`${k}:${x.id}`); }
  remove.forEach(([k, id], i) => { data[k].delete(id); data.gone.set(gone[i].id, gone[i]); });
  tell();
}
export const remove = (kind, id) => put({ remove: [[kind, id]] });
/** Every record as plain lists, for a backup or a sync. */
export const lists = () => Object.fromEntries(KINDS.map(k => [k, [...data[k].values()]]));
/** Swaps in a merged closet from a sync, keeping its time stamps. Skips records changed since `before` was read. */
export async function replace(merged, photos, before) {
  const tx = db.transaction(ALL, "readwrite"), end = done(tx), was = Object.fromEntries(KINDS.map(k => [k, new Map(before[k].map(r => [r.id, r.updated]))]));
  const same = (k, id) => data[k].get(id)?.updated === was[k].get(id);
  for (const [id, blob] of photos) tx.objectStore("photos").put(blob, id);
  const fresh = Object.fromEntries(KINDS.map(k => [k, new Map(merged[k].map(r => [r.id, r]))])), next = Object.fromEntries(KINDS.map(k => [k, new Map(data[k])]));
  for (const k of KINDS) {
    for (const id of data[k].keys()) if (!fresh[k].has(id) && same(k, id)) { tx.objectStore(k).delete(id); next[k].delete(id); }
    for (const [id, r] of fresh[k]) if (same(k, id)) { tx.objectStore(k).put(r); next[k].set(id, r); }
  }
  await end;
  photos.forEach(p => keep(...p));
  for (const k of KINDS) { data[k].clear(); for (const [id, r] of next[k]) data[k].set(id, r); }
  tabs?.postMessage("changed");
}
export async function eraseAll() {
  const tx = db.transaction(ALL, "readwrite"), end = done(tx);
  for (const k of ALL) tx.objectStore(k).clear();
  await end;
  for (const k of KINDS) data[k].clear();
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear(); blobs.clear();
  tabs?.postMessage("changed");
}
export const toDataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function backup() {
  const used = usedPhotos(lists()), photos = {};
  for (const [id, b] of blobs) if (used.has(id)) photos[id] = await toDataURL(b);
  return JSON.stringify({ app: "hiiifashion", version: 2, ...lists(), photos });
}
export function toBlob(dataURL) {
  const [head, body] = dataURL.split(",");
  return new Blob([fromBase64(body)], { type: head.slice(5, head.indexOf(";")) });
}
