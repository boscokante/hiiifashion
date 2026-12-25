// Small pieces every screen shares.
import { CATEGORIES, available, dayKey, wearing, clean } from "./closet.js";
import * as store from "./storage.js";
export const { data, styling } = store, { pieces, looks, wears, plans, lists } = data;
export const $ = s => document.querySelector(s), view = $("#view"), dlg = $("#dlg");
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const nice = t => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
export const money = n => new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: n < 20 ? 2 : 0 }).format(n);
export const recall = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } };
export const remember = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/** Each screen adds what its buttons do: actions for data-do, taps for data-<name>="value". */
export const actions = {}, taps = {}, nav = { tab: "today", go() {}, refresh() {} };

// Swaps last until tomorrow unless saved as a new look.
const kept = recall("hf-today", {}); remember("hf-swaps", null);
export const day = { swaps: kept.day === dayKey(Date.now()) ? kept.swaps : {} };
export const setSwaps = next => { day.swaps = next; remember("hf-today", { day: dayKey(Date.now()), swaps: next }); };
export const onNow = l => wearing(l, day.swaps[l.id]);

/** Runs a save. Tells the person if it fails and returns whether it worked. */
export async function save(work) { try { await work(); return true; } catch (e) { toast("That didn't save. " + (e?.message || "Your storage may be full.")); return false; } }
export const put = records => save(() => store.put(Object.fromEntries(Object.entries(records).map(([k, v]) => [k, k === "photos" || k === "remove" ? v : v.map(r => clean(k, r))]))));

let timer;
export function toast(message, label, action) {
  const t = $("#toast"); t.innerHTML = `<span>${esc(message)}</span>${label ? `<button>${esc(label)}</button>` : ""}`; t.hidden = false;
  (dlg.open ? dlg : $("#board").open ? $("#board") : document.body).append(t);
  clearTimeout(timer); timer = setTimeout(() => t.hidden = true, label ? 7000 : 4000);
  if (label) t.querySelector("button").onclick = () => { t.hidden = true; action(); };
}
/** Deletes something, with an Undo button. */
export async function removeWithUndo(kind, r, message, after) {
  if (await put({ remove: [[kind, r.id]] })) { after(); toast(message, "Undo", async () => { if (await put({ [kind]: [r] })) after(); }); }
}

export const shut = () => dlg.open && dlg.close();
export function sheet(html) { $("#toast").hidden = true; document.body.append($("#toast")); dlg.innerHTML = `<div class="sheet">${html}</div>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
dlg.addEventListener("close", () => document.body.append($("#toast")));
export const head = (title, sub = "", p) => `<div class="top">${p ? pic(p) : ""}<div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div><button class="x" data-do="shut" aria-label="Close">×</button></div>`;
export const options = (all, value) => Object.entries(all).map(([k, v]) => `<option value="${esc(k)}" ${k === value ? "selected" : ""}>${esc(v)}</option>`).join("");
const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M35 20 15 32l8 16 9-4v38h36V44l9 4 8-16-20-12c-4 9-26 9-30 0Z' fill='%23ddd'/%3E%3C/svg%3E";
export const pic = (p, extra = "") => `<img src="${esc((p?.photo && store.photoURL(p.photo)) || BLANK)}" alt="${esc(p?.name || "Missing piece")}" ${extra}>`;
export const card = (p, attr, on) => `<button class="card cut" data-${attr} ${on === undefined ? "" : `aria-pressed="${on}"`}>${pic(p, 'loading="lazy"')}${p.retired ? '<b class="off">Retired</b>' : p.wanted ? '<b class="buy">To buy</b>' : p.inWash ? "<b>In the wash</b>" : ""}<span>${esc(p.name)}</span></button>`;
/** A look's photo. Real photos keep their background, so a soft copy fills the space around them. */
export const shot = (id, alt) => `${/^r-/.test(id) ? `<img class="behind" src="${esc(store.photoURL(id))}" alt="">` : ""}<img src="${esc(store.photoURL(id))}" alt="${esc(alt)}">${/^ai-/.test(id) ? '<span class="ai">AI picture</span>' : ""}`;
export const lookPic = l => l.photos.length ? `<img src="${esc(store.photoURL(l.photos[0]) || BLANK)}" alt="${esc(l.name)}" loading="lazy">` : `<span class="mini">${onNow(l).slice(0, 4).map(id => pic(pieces.get(id), 'loading="lazy"')).join("")}</span>`;
export const lookCard = (l, attr, on) => `<button class="card look" data-${attr} ${on === undefined ? "" : `aria-pressed="${on}"`}>${lookPic(l)}${onNow(l).every(id => available(pieces.get(id))) ? "" : "<b>Not ready</b>"}<span>${esc(l.name)}</span></button>`;
export const categoryOptions = v => options(CATEGORIES, v);

/** Hands a file to the phone's share menu, or downloads it. */
export async function give(file) {
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** A sheet for choosing pieces and looks. Calls back with the chosen ids. */
export function chooser({ title, kind, chosen = [], many = true, done }) {
  const on = new Set(chosen), all = [...data[kind].values()].filter(x => !x.retired).sort((a, b) => b.added - a.added);
  sheet(`${head(title)}<input class="search" id="c-q" type="search" placeholder="Search" aria-label="Search"><div class="grid" id="c-grid"></div>${many ? '<button class="btn go stick" id="c-done">Done</button>' : ""}`);
  const draw = () => { const s = $("#c-q").value.toLowerCase(); $("#c-grid").innerHTML = all.filter(x => x.name.toLowerCase().includes(s)).map(x => (kind === "looks" ? lookCard : card)(x, `choose="${x.id}"`, many ? on.has(x.id) : undefined)).join("") || "<p>Nothing here yet.</p>"; };
  $("#c-q").oninput = draw; draw();
  taps.choose = (id, b) => { if (!many) return done(id); on.has(id) ? on.delete(id) : on.add(id); b.setAttribute("aria-pressed", on.has(id)); };
  if (many) $("#c-done").onclick = () => done([...on]);
}
