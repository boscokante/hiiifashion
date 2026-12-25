import { CATEGORIES, WEATHER, OCCASIONS, WEAR_ORDER, available, wearing, missing, pickLooks, alternatives, readBackup } from "./closet.js";
import * as store from "./storage.js";

const { pieces, looks, wears } = store.data;
const $ = s => document.querySelector(s), view = $("#view"), dlg = $("#dlg");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const nice = t => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const recall = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } };
const remember = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let tab = "today", filter = { favorites: true, weather: "", occasion: "", ...recall("hf-filter", {}) };
let order = [], waiting = 0, showWaiting = false, here = 0, shelf = "all", search = "", picking = null, turned = {};
// Swaps last until tomorrow unless saved as a new look.
let swapDay = recall("hf-swaps", {}), swaps = swapDay.day === today() ? swapDay.swaps : {};
const keepSwaps = () => remember("hf-swaps", { day: today(), swaps });

/** Runs a save. Tells the person if it fails and returns whether it worked. */
async function save(work) {
  try { await work(); return true; } catch (e) { toast("That didn't save. " + (e?.message || "Your storage may be full.")); return false; }
}
const put = records => save(() => store.put(records));

let toastTimer;
function toast(message, label, action) {
  const t = $("#toast"); t.innerHTML = `<span>${esc(message)}</span>${label ? `<button>${esc(label)}</button>` : ""}`; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, label ? 7000 : 4000);
  if (label) t.querySelector("button").onclick = () => { t.hidden = true; action(); };
}

// ---------- Today
const pic = (p, extra = "") => p?.photo ? `<img src="${esc(store.photoURL(p.photo))}" alt="${esc(p.name)}" ${extra}>` : `<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M35 20 15 32l8 16 9-4v38h36V44l9 4 8-16-20-12c-4 9-26 9-30 0Z' fill='%23ddd'/%3E%3C/svg%3E" alt="${esc(p?.name || "Missing piece")}" ${extra}>`;
function reorder() { const r = pickLooks(store.data, filter, swaps); waiting = r.waiting.length; order = [...r.ready, ...(showWaiting ? r.waiting : [])].map(l => l.id); }

function page(l) {
  const mine = swaps[l.id] || {}, on = wearing(l, mine), changed = Object.entries(mine), n = l.photos.length, last = Math.max(0, ...[...wears.values()].filter(w => w.lookID === l.id).map(w => w.date));
  const info = [WEATHER[l.weather], OCCASIONS[l.occasion], l.lovedBy.length && l.lovedBy.join(" and ") + " loves it", last && "Worn " + nice(last)].filter(Boolean);
  return `<div class="photo">${n ? `<img src="${esc(store.photoURL(l.photos[(turned[l.id] || 0) % n]))}" alt="${esc(l.name)}">` : `<div class="board">${on.map(id => pic(pieces.get(id))).join("")}</div>`}
  <button class="heart" data-fav="${l.id}" aria-pressed="${l.favorite}" aria-label="Favorite"><svg viewBox="0 0 24 24"><path d="M12 20S3 14.5 3 8.5A4.7 4.7 0 0 1 12 6.6 4.7 4.7 0 0 1 21 8.5C21 14.5 12 20 12 20Z"/></svg></button>
  ${n > 1 ? `<button class="flip" data-flip="${l.id}">Photo ${(turned[l.id] || 0) % n + 1} of ${n}</button>` : ""}
  ${n ? changed.slice(0, 2).map(([a, b]) => `<button class="in" data-swap="${l.id}|${a}">${pic(pieces.get(b))}Instead of ${esc(pieces.get(a)?.name || "that piece")}</button>`).join("") : ""}</div>
  <div class="meta"><div><h2>${esc(l.name)}</h2><p>${esc(info.join(", "))}</p></div><button data-edit="${l.id}">Edit</button></div>
  <p class="hint">Tap a piece to swap it</p>
  <div class="strip">${l.pieces.map((id, i) => { const p = pieces.get(on[i]), bad = !available(p); return `<button data-swap="${l.id}|${id}" class="${bad ? "no" : on[i] !== id ? "sw" : ""}" aria-label="Swap ${esc(p?.name || "missing piece")}">${pic(p)}${bad ? `<span class="tag">${p?.inWash ? "In wash" : p ? "Retired" : "Missing"}</span>` : ""}</button>`; }).join("")}</div>
  <div class="acts">${changed.length ? `<button class="btn" data-unswap="${l.id}">Undo swap</button><button class="btn" data-remix="${l.id}">Save look</button>` : ""}<button class="btn go" data-wear="${l.id}">Wear this</button></div>`;
}
const refresh = id => { const s = document.getElementById("look-" + id), l = looks.get(id); if (s && l) s.innerHTML = page(l); };

function drawToday() {
  if (!looks.size) return drawStart();
  const chip = (key, value, label) => `<button class="chip" data-filter="${key}" data-value="${value}" aria-pressed="${key === "favorites" ? filter.favorites === !!value : filter[key] === value}">${label}</button>`;
  view.innerHTML = `<div class="chips">${chip("favorites", "1", "Favorites")}${chip("favorites", "", "All looks")}${Object.entries(WEATHER).map(x => chip("weather", ...x)).join("")}${Object.entries(OCCASIONS).map(x => chip("occasion", ...x)).join("")}</div>
  <div id="deck" tabindex="0" aria-label="Looks, swipe sideways">${order.filter(id => looks.has(id)).map(id => `<section class="slide" id="look-${id}">${page(looks.get(id))}</section>`).join("")}
  <section class="slide end"><h2>${order.length ? "That's every look that fits." : "No looks fit right now."}</h2>${waiting && !showWaiting ? `<p>${waiting} more ${waiting === 1 ? "needs a piece that isn't" : "need pieces that aren't"} available.</p><button class="btn wash" data-do="waiting">Show ${waiting === 1 ? "it" : "them"}</button>` : ""}${filter.favorites || filter.weather || filter.occasion ? '<button class="btn" data-do="clear">Clear filters</button>' : ""}${order.length > 1 ? '<button class="btn" data-do="first">Back to the first look</button>' : ""}</section></div>`;
  const d = $("#deck"); d.scrollLeft = here * d.clientWidth;
  d.addEventListener("scroll", () => { here = Math.round(d.scrollLeft / d.clientWidth); }, { passive: true });
}
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const installTip = () => installed() ? "" : /iPhone|iPad/.test(navigator.userAgent)
  ? "<p><strong>Do this first:</strong> tap Share in Safari, then Add to Home Screen, and open HiiiFashion from there. Safari can clear closets kept in a browser tab.</p>"
  : "<p><strong>Do this first:</strong> choose Install or Add to Home Screen in your browser's menu, so your closet is kept safely.</p>";
function drawStart() {
  view.innerHTML = `<div class="start"><h2>Get dressed faster with clothes you already own.</h2>${installTip()}
  <ol class="steps"><li>Add a few pieces from your camera or photos.</li><li>Put them together as a look, with a mirror photo if you have one.</li><li>Each morning, swipe, swap anything dirty and go.</li></ol>
  <button class="btn go" data-do="add">Add ${pieces.size ? "another" : "your first"} piece</button>${pieces.size > 1 ? '<button class="btn dark" data-do="make">Make a look</button>' : ""}
  <label class="btn pick">Open a closet file<input type="file" data-import accept=".json,application/json"></label>
  <p>Your closet stays on this device. No account, no ads, no tracking.</p></div>`;
}

// ---------- Closet
const card = (p, attr, on) => `<button class="card cut" data-${attr} ${on === undefined ? "" : `aria-pressed="${on}"`}>${pic(p, 'loading="lazy"')}${p.retired ? '<b class="off">Retired</b>' : p.inWash ? "<b>In the wash</b>" : ""}<span>${esc(p.name)}</span></button>`;
function drawGrid() {
  const all = [...pieces.values()].sort((a, b) => b.added - a.added), s = search.toLowerCase();
  const list = all.filter(p => (shelf === "wash" ? p.inWash && !p.retired : shelf === "retired" ? p.retired : !p.retired && (shelf === "all" || p.category === shelf)) && (!s || `${p.name} ${CATEGORIES[p.category]}`.toLowerCase().includes(s)));
  $("#grid").innerHTML = list.map(p => picking ? card(p, `pick="${p.id}"`, picking.has(p.id)) : card(p, `piece="${p.id}"`)).join("");
  $("#count").textContent = picking ? "Tap the pieces that go together" : list.length === 1 ? "1 piece" : `${list.length} pieces`;
  const dirty = all.filter(p => p.inWash && !p.retired).length, c = $("#clean");
  c.hidden = !dirty || !!picking; c.textContent = dirty === 1 ? "Mark 1 piece clean" : `Mark all ${dirty} clean`;
  if (picking) $("#savepick").textContent = `Save look (${picking.size})`;
}
function drawCloset() {
  view.innerHTML = `<div id="closet"><input class="search" id="q" type="search" placeholder="Search closet" aria-label="Search closet" value="${esc(search)}">
  <div class="chips" style="padding-inline:0;margin-top:8px">${Object.entries({ all: "All", ...CATEGORIES, wash: "In the wash", retired: "Retired" }).map(([k, v]) => `<button class="chip" data-shelf="${k}" aria-pressed="${k === shelf}">${v}</button>`).join("")}</div>
  <div class="bar">${picking ? '<button class="btn go" id="savepick" data-do="savepick"></button><button class="btn" data-do="stop">Cancel</button>' : '<button class="btn dark" data-do="add">Add a piece</button><button class="btn" data-do="make">Make a look</button>'}<button class="btn wash" id="clean" data-do="clean" hidden></button></div>
  <p id="count" class="hint" style="padding-bottom:8px" role="status"></p><div class="grid" id="grid"></div></div>`;
  $("#q").oninput = e => { search = e.target.value; drawGrid(); };
  drawGrid();
}

// ---------- Worn
function drawWorn() {
  const list = [...wears.values()].sort((a, b) => b.date - a.date);
  view.innerHTML = `<div id="worn"><h2 style="padding:8px 0">What you wore</h2>${list.map(w => { const shot = looks.get(w.lookID)?.photos[0]; return `<article class="day">${shot ? `<img src="${esc(store.photoURL(shot))}" alt="" loading="lazy">` : pic(pieces.get(w.pieces[0]))}<div><h3>${esc(nice(w.date))}</h3><strong>${esc(w.name)}</strong><p>${w.pieces.map(id => esc(pieces.get(id)?.name || "Removed piece")).join(", ")}</p>
  <div class="bar"><button class="chip" data-rate="${w.id}|again" aria-pressed="${w.verdict === "again"}">Wear again</button><button class="chip" data-rate="${w.id}|change" aria-pressed="${w.verdict === "change"}">Change something</button><button class="chip" data-unwear="${w.id}">Remove</button></div>
  <input class="note" data-note="${w.id}" maxlength="500" placeholder="Add a note" aria-label="Note for ${esc(nice(w.date))}" value="${esc(w.note)}"></div></article>`; }).join("") || "<p>Tap Wear this on a look and it shows up here.</p>"}</div>`;
}

function draw() {
  for (const b of document.querySelectorAll("nav button")) b.dataset.go === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  ({ today: drawToday, closet: drawCloset, worn: drawWorn })[tab]();
}
/** Opens a tab. Looks reorder only here, so pages never move under your thumb. */
function go(name, look) {
  const stay = look || order[here]; tab = name;
  if (name === "today") { reorder(); here = Math.max(0, order.indexOf(stay)); }
  draw();
}

// ---------- Sheets
const shut = () => dlg.open && dlg.close();
function sheet(html) { dlg.innerHTML = `<div class="sheet">${html}</div>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const head = (title, sub = "", p) => `<div class="top">${p ? pic(p) : ""}<div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div><button class="x" data-do="shut" aria-label="Close">×</button></div>`;
const options = (all, value) => Object.entries(all).map(([k, v]) => `<option value="${k}" ${k === value ? "selected" : ""}>${v}</option>`).join("");

function swapSheet(lookID, original) {
  const l = looks.get(lookID), mine = swaps[lookID] || {}, id = mine[original] || original, p = pieces.get(id), alts = alternatives(store.data, l, original, mine);
  sheet(`${head(p?.name || "Missing piece", available(p) ? "Tap a piece to wear it instead." : "Not available. Pick another.", p || {})}
  ${p ? `<div class="bar"><button class="btn wash" data-wash="${id}|${lookID}|${original}">${p.inWash ? "It's clean again" : "In the wash"}</button></div>` : ""}
  <div class="grid">${alts.map(a => card(a, `use="${lookID}|${original}|${a.id}"`)).join("") || "<p>Nothing else is clean in this category.</p>"}</div>`);
}
function pieceSheet(id) {
  const p = pieces.get(id), n = [...looks.values()].filter(l => l.pieces.includes(id)).length;
  sheet(`${head(p.name, n ? `In ${n} ${n === 1 ? "look" : "looks"}` : "Not in a look yet", p)}
  <label>Name<input id="f-name" value="${esc(p.name)}" maxlength="80"></label><label>Category<select id="f-cat">${options(CATEGORIES, p.category)}</select></label>
  <label class="check"><input type="checkbox" id="f-wash" ${p.inWash ? "checked" : ""}>In the wash</label><label class="check"><input type="checkbox" id="f-off" ${p.retired ? "checked" : ""}>Retired: keep it in history, stop suggesting it</label>
  <button class="btn dark" id="f-save">Save</button>`);
  $("#f-save").onclick = async () => { if (await put({ pieces: [{ ...p, name: $("#f-name").value.trim() || p.name, category: $("#f-cat").value, inWash: $("#f-wash").checked, retired: $("#f-off").checked }] })) { shut(); drawGrid(); } };
}
/** Shrinks and straightens a photo. Redrawing it also drops hidden location data. */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url;
    try { await im.decode(); } catch { throw new Error("That photo couldn't be opened. Try a JPEG or PNG."); }
    const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85));
    if (!blob) throw new Error("That photo couldn't be prepared.");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
/** Wires a photo button to a preview. Returns a function that gives the chosen photo. */
function photoField(input, preview, message) {
  let blob = null, url;
  input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    message.textContent = "Getting the photo ready";
    try { blob = await shrink(file); URL.revokeObjectURL(url); url = URL.createObjectURL(blob); preview.src = url; preview.hidden = false; message.textContent = ""; }
    catch (e) { message.textContent = e.message; }
  };
  return () => blob;
}
function addSheet() {
  sheet(`${head("Add a piece")}<img class="shot" id="f-shot" alt="Your photo" hidden><label class="btn pick">Take or choose a photo<input type="file" id="f-file" accept="image/*"></label>
  <label>Name<input id="f-name" maxlength="80" placeholder="Black button up"></label><label>Category<select id="f-cat">${options(CATEGORIES, "tops")}</select></label><p id="f-msg" role="status"></p>
  <button class="btn go" id="f-save">Add to closet</button>`);
  const photo = photoField($("#f-file"), $("#f-shot"), $("#f-msg"));
  $("#f-save").onclick = async () => {
    const name = $("#f-name").value.trim(), blob = photo();
    if (!blob || !name) { $("#f-msg").textContent = blob ? "Give it a name." : "Add a photo first."; return; }
    const id = uid(); $("#f-save").disabled = true;
    if (await put({ photos: [["p-" + id, blob]], pieces: [{ id, name, category: $("#f-cat").value, photo: "p-" + id, inWash: false, retired: false, added: Date.now() }] })) {
      navigator.storage?.persist?.(); shut(); shelf = "all"; search = ""; tab = "closet"; draw(); toast(`${name} is in your closet.`, "Add another", addSheet);
    } else $("#f-save").disabled = false;
  };
}
function lookSheet(l, isNew) {
  sheet(`${head(isNew ? "Save a look" : "Edit look", l.pieces.map(id => pieces.get(id)?.name || "Missing piece").join(", "))}<img class="shot" id="f-shot" alt="Photo of this look" hidden>
  <label>Name<input id="f-name" value="${esc(l.name)}" maxlength="80" placeholder="Studio day"></label><label>Weather<select id="f-weather">${options(WEATHER, l.weather)}</select></label><label>Occasion<select id="f-occasion">${options(OCCASIONS, l.occasion)}</select></label>
  <label class="btn pick">Add a photo of you in it<input type="file" id="f-file" accept="image/*"></label><p id="f-msg" role="status"></p><button class="btn go" id="f-save">Save</button>${isNew ? "" : '<button class="btn" id="f-delete">Delete look</button>'}`);
  const photo = photoField($("#f-file"), $("#f-shot"), $("#f-msg"));
  $("#f-save").onclick = async () => {
    const name = $("#f-name").value.trim(), blob = photo(), key = "l-" + uid();
    if (!name) { $("#f-msg").textContent = "Give it a name."; return; }
    const next = { ...l, name, weather: $("#f-weather").value, occasion: $("#f-occasion").value, photos: blob ? [key, ...l.photos] : l.photos };
    if (!await put({ photos: blob ? [[key, blob]] : [], looks: [next] })) return;
    turned[l.id] = 0; shut();
    if (!isNew) return refresh(l.id);
    picking = null; filter = { favorites: true, weather: "", occasion: "" }; remember("hf-filter", filter); go("today", l.id); toast("Saved to your favorites.");
  };
  if (!isNew) $("#f-delete").onclick = async () => { if (await save(() => store.remove("looks", l.id))) { shut(); go("today"); toast("Look deleted.", "Undo", async () => { if (await put({ looks: [l] })) go("today", l.id); }); } };
}
const newLook = (name, ids, from = {}) => ({ id: uid(), name, photos: [], pieces: ids, weather: from.weather || "mild", occasion: from.occasion || "casual", favorite: true, lovedBy: [], added: Date.now() });

function settingsSheet() {
  sheet(`${head("Backup", `${count(pieces.size, "piece")}, ${count(looks.size, "look")}`)}<p>Your closet is only on this device. Save a file now and then, or to move to a new phone. It includes your photos, so share it only with people you trust.</p>
  <button class="btn dark" id="f-export" ${pieces.size ? "" : "disabled"}>Save a closet file</button><label class="btn pick">Open a closet file<input type="file" data-import accept=".json,application/json"></label>
  <p>Opening a file adds to what's here. Pieces and looks already in your closet are updated to match the file.</p>
  <button class="plain" id="f-erase">Erase this closet</button>`);
  $("#f-export").onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = "Packing your closet";
    try {
      const file = new File([await store.backup()], `closet-${new Date().toISOString().slice(0, 10)}.hiiifashion.json`, { type: "application/json" });
      b.textContent = "Save it now"; b.disabled = false;
      const give = async () => {
        if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (x) { if (x.name === "AbortError") return; } }
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      };
      // Phones only allow sharing straight from a tap, so packing and saving are two taps.
      b.onclick = give;
    } catch (x) { b.textContent = "Save a closet file"; b.disabled = false; toast("The file couldn't be made. " + (x.message || "")); }
  };
  $("#f-erase").onclick = e => { e.target.textContent = "Tap again to erase everything. This can't be undone."; e.target.onclick = async () => { if (await save(store.eraseAll)) { swaps = {}; keepSwaps(); shut(); go("today"); toast("Closet erased."); } }; };
}
async function importFile(file) {
  toast("Opening your closet");
  try {
    const d = readBackup(await file.text());
    await store.put({ ...d, photos: d.photos.map(([id, url]) => [id, store.toBlob(url)]) });
    navigator.storage?.persist?.(); shut(); here = 0; order = []; go("today"); toast(`Added ${count(d.pieces.length, "piece")} and ${count(d.looks.length, "look")}.`);
  } catch (e) { toast(e.message || "That file couldn't be opened."); }
}

// ---------- Taps
const actions = {
  shut, add: addSheet, make: () => { picking = new Set(); shelf = "all"; tab = "closet"; draw(); }, stop: () => { picking = null; draw(); },
  waiting: () => { showWaiting = true; here = 0; reorder(); draw(); },
  clear: () => { filter = { favorites: false, weather: "", occasion: "" }; remember("hf-filter", filter); here = 0; reorder(); draw(); },
  first: () => $("#deck").scrollTo({ left: 0, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }),
  clean: async () => { if (await put({ pieces: [...pieces.values()].filter(p => p.inWash).map(p => ({ ...p, inWash: false })) })) drawGrid(); },
  savepick: () => picking.size < 2 ? toast("Pick at least two pieces.") : lookSheet(newLook("", [...picking].sort((a, b) => WEAR_ORDER.indexOf(pieces.get(a).category) - WEAR_ORDER.indexOf(pieces.get(b).category))), true),
};
const taps = {
  go: name => { showWaiting = false; go(name); }, do: name => actions[name](),
  filter: async (key, b) => { const v = b.dataset.value; filter[key] = key === "favorites" ? !!v : filter[key] === v ? "" : v; remember("hf-filter", filter); here = 0; showWaiting = false; const x = $(".chips").scrollLeft; reorder(); draw(); $(".chips").scrollLeft = x; },
  fav: async id => { const l = looks.get(id); if (await put({ looks: [{ ...l, favorite: !l.favorite }] })) refresh(id); },
  flip: id => { turned[id] = (turned[id] || 0) + 1; refresh(id); },
  swap: v => swapSheet(...v.split("|")),
  use: v => { const [l, from, to] = v.split("|"), mine = { ...swaps[l] }; if (from === to) delete mine[from]; else mine[from] = to; swaps[l] = mine; keepSwaps(); shut(); refresh(l); },
  unswap: id => { delete swaps[id]; keepSwaps(); refresh(id); },
  remix: id => { const l = looks.get(id); lookSheet(newLook(l.name + " remix", wearing(l, swaps[id]), l), true); },
  wash: async v => { const [id, l, original] = v.split("|"), p = pieces.get(id); if (await put({ pieces: [{ ...p, inWash: !p.inWash }] })) { order.forEach(refresh); swapSheet(l, original); } },
  edit: id => lookSheet(looks.get(id), false),
  wear: async id => {
    const l = looks.get(id), gone = missing(l, pieces, swaps[id])[0];
    if (gone) return toast(`Swap the ${pieces.get(gone)?.name || "missing piece"} first. It isn't available.`);
    const w = { id: uid(), date: Date.now(), lookID: id, name: l.name, pieces: wearing(l, swaps[id]), verdict: "", note: "" };
    if (await put({ wears: [w] })) { refresh(id); toast("Logged for today. Looking good.", "Undo", async () => { if (await save(() => store.remove("wears", w.id))) refresh(id); }); }
  },
  shelf: (key, b) => { shelf = key; const x = b.parentNode.scrollLeft; drawCloset(); $("#closet .chips").scrollLeft = x; },
  piece: pieceSheet,
  pick: (id, b) => { picking.has(id) ? picking.delete(id) : picking.add(id); b.setAttribute("aria-pressed", picking.has(id)); $("#savepick").textContent = `Save look (${picking.size})`; },
  rate: async v => { const [id, r] = v.split("|"), w = wears.get(id); if (await put({ wears: [{ ...w, verdict: w.verdict === r ? "" : r }] })) drawWorn(); },
  unwear: async id => { const w = wears.get(id); if (await save(() => store.remove("wears", id))) { drawWorn(); toast("Removed.", "Undo", async () => { if (await put({ wears: [w] }) && tab === "worn") drawWorn(); }); } },
};
document.addEventListener("click", e => {
  if (e.target === dlg) return shut();
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "settings") return settingsSheet();
  for (const key in taps) if (key in b.dataset) return taps[key](b.dataset[key], b);
});
document.addEventListener("change", e => {
  if ("import" in e.target.dataset && e.target.files[0]) { importFile(e.target.files[0]); e.target.value = ""; }
  if (e.target.dataset.note) put({ wears: [{ ...wears.get(e.target.dataset.note), note: e.target.value.trim() }] });
});
document.addEventListener("keydown", e => {
  const d = $("#deck"), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d && step && !dlg.open && !e.target.matches("input,select")) { e.preventDefault(); d.scrollTo({ left: (here + step) * d.clientWidth }); }
});
addEventListener("resize", () => { const d = $("#deck"); if (d) d.scrollLeft = here * d.clientWidth; });
// A phone can keep the app open for days: start fresh when a new day begins.
document.addEventListener("visibilitychange", () => { const d = recall("hf-swaps", {}).day; if (!document.hidden && d && d !== today() && Object.keys(swaps).length) { swaps = {}; keepSwaps(); if (!dlg.open) go(tab); } });

try { await store.open(() => { if (!dlg.open) go(tab); }); go("today"); }
catch (e) { view.innerHTML = `<div class="start"><h2>Your closet can't open here.</h2><p>This browser is blocking storage. Try a normal window instead of a private one.</p></div>`; console.error(e); }
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
