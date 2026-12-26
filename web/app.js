import { WEATHER, OCCASIONS, CATEGORIES, available, missing, pickLooks, alternatives, newID, dayKey, dayTime, stats, byWearOrder } from "./closet.js";
import * as store from "./storage.js";
import { shrink, cutOut, poster, turn, trim } from "./photos.js";
import { lookCard, data, pieces, looks, wears, plans, $, view, dlg, esc, count, nice, money, recall, remember, actions, taps, nav, day, setSwaps, onNow, put, toast, removeWithUndo, shut, sheet, head, options, pic, card, give, shot, styling } from "./ui.js";
import { addSheet } from "./add.js";
import { drawPlan, dayPicker, collectSheet } from "./plan.js";
import { editBoard, boardPhoto, watch } from "./board.js";
import { drawPeople, drawReview, drawDrafts, openInvite, openGuest, welcome, startSharing, guest, guestNews, badge } from "./share.js";
import { makeSelfie } from "./selfie.js";
import { drawChat } from "./chat.js";
import { drawStats, settingsSheet, startSync } from "./settings.js";

let filter = { favorites: true, weather: "", occasion: "", ...recall("hf-filter", {}) };
let order = [], waiting = 0, showWaiting = false, here = 0, shelf = "all", search = "", picking = null, turned = {}, full = false, depth = new Map(), extra = new Map();
const WARDROBE = { ...CATEGORIES, wash: "In the wash", retired: "Gone" }, root = $("#app");

// ---------- Looks, one per screen
const plannedToday = () => plans.get(dayKey(Date.now()))?.lookID;
function reorder() {
  const r = pickLooks(data, filter, day.swaps), first = plannedToday();
  waiting = r.waiting.length; order = [...r.ready, ...(showWaiting ? r.waiting : [])].map(l => l.id);
  if (looks.has(first)) order = [first, ...order.filter(id => id !== first)];
}
const filterName = () => [filter.favorites ? "Favorites" : "All looks", WEATHER[filter.weather], OCCASIONS[filter.occasion]].filter(Boolean).join(", ");

/** The pieces laid flat: tops beside bottoms, dresses and shoes, with the small things down the side. */
function board(l) {
  if (l.board) return `<div class="board free"><div class="collage" data-board="${l.id}"></div></div>`;
  const kind = id => { const c = pieces.get(id)?.category; return c === "extras" ? "small" : ["bottoms", "dresses", "shoes"].includes(c) ? "under" : "over"; };
  const cols = ["over", "under", "small"].map(k => [k, onNow(l).filter(id => kind(id) === k)]).filter(c => c[1].length);
  return `<div class="board">${cols.map(([k, ids]) => `<div class="${k}">${ids.map(id => `<div class="${esc(pieces.get(id)?.category || "")}">${pic(pieces.get(id))}</div>`).join("")}</div>`).join("")}</div>`;
}
/** Every piece in the look, to swap or check. It comes after the board as you scroll down. */
function list(l) {
  const id = l.id, mine = day.swaps[id] || {}, on = onNow(l);
  return `<div class="pane list"><div class="top"><div><h2>Pieces</h2><p>${WEATHER[l.weather]}, ${OCCASIONS[l.occasion].toLowerCase()}. Tap a piece to swap it.</p></div><button class="x" data-flat="${id}|0" aria-label="Back to the top"><svg viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg></button></div>
  <div class="grid big">${l.pieces.map((p, i) => card(pieces.get(on[i]) || { name: "Missing piece", retired: true }, `swap="${id}|${p}"`)).join("")}</div>
  <div class="bar">${Object.keys(mine).length ? `<button class="btn" data-unswap="${id}">Undo swaps</button><button class="btn dark" data-remix="${id}">Save as a new look</button>` : ""}${styling ? "" : `<button class="btn" data-planlook="${id}">Plan it</button>`}<button class="btn" data-share="${id}">Share</button><button class="btn" data-edit="${id}">Edit look</button></div></div>`;
}
function page(l) {
  const mine = day.swaps[l.id] || {}, n = l.photos.length, at = (turned[l.id] || 0) % (n || 1), gone = missing(l, pieces, mine), worn = [...wears.values()].filter(w => w.lookID === l.id).map(w => w.date), last = Math.max(0, ...worn);
  const info = [plannedToday() === l.id && "Planned for today", l.lovedBy.length && l.lovedBy.join(" and ") + " loves it", last && `Worn ${worn.length === 1 ? "once" : count(worn.length, "time")}, last ${nice(last)}`].filter(Boolean);
  const down = depthOf(l.id) > 0, swapped = Object.entries(mine).slice(0, 2).map(([a, b]) => `<button class="in" data-swap="${l.id}|${a}">${pic(pieces.get(b))}Instead of ${esc(pieces.get(a)?.name || "that piece")}</button>`).join("");
  return `<div class="photo" data-full="${l.id}"><div class="stack" data-look="${l.id}">${n ? `<div class="pane">${shot(l.photos[at], l.name)}
  ${n > 1 ? `<button class="flip" data-flip="${l.id}" aria-label="Next photo of this look">${at + 1} of ${n}</button>` : ""}<div class="ins">${swapped}</div></div>` : ""}<div class="pane">${board(l)}</div>${list(l)}</div>
  <button class="round heart" data-fav="${l.id}" aria-pressed="${l.favorite}" aria-label="Favorite"><svg viewBox="0 0 24 24"><path d="M12 20S3 14.5 3 8.5A4.7 4.7 0 0 1 12 6.6 4.7 4.7 0 0 1 21 8.5C21 14.5 12 20 12 20Z"/></svg></button>
  <button class="round dots3" data-menu="${l.id}" aria-label="More for this look"><svg viewBox="0 0 24 24"><path d="M12 5v.01M12 12v.01M12 19v.01"/></svg></button>
  ${n ? `<div class="both" role="group" aria-label="View"><button data-flat="${l.id}|" aria-pressed="${!down}">Selfie</button><button data-flat="${l.id}|1" aria-pressed="${down}">Board</button></div>` : ""}</div>
  <div class="foot"><div class="name"><h2>${esc(l.name)}</h2><p>${esc(info.join(", "))}</p></div><div class="acts"><button class="btn ${gone.length ? "wash" : ""}" data-open="${l.id}">${gone.length ? "Swap needed" : "Pieces"}</button><button class="btn go" data-wear="${l.id}">Wear this</button></div></div>`;
}
const refresh = id => { const s = document.getElementById("look-" + id), l = looks.get(id); if (s && l) { s.innerHTML = page(l); level(s); watch(s); } };
// Each look is one page to scroll: the photo if there is one, the board, then the list of pieces. `depth` says which one shows, and `extra` how far down the list is.
const depthOf = id => depth.get(id) || 0, lastOf = s => s.children.length - 1, topOf = s => depthOf(s.dataset.look) * s.clientHeight;
const stackAt = i => document.getElementById("look-" + order[i])?.querySelector(".stack");
const level = (el = view) => { el.querySelectorAll(".stack").forEach(s => { s.scrollTop = topOf(s) + (atList(s) ? extra.get(s.dataset.look) || 0 : 0); mark(s); }); listing(); };
const atList = s => !!s && depthOf(s.dataset.look) === lastOf(s), slideTo = (s, i) => s?.scrollTo({ top: Math.min(Math.max(i, 0), lastOf(s)) * s.clientHeight, behavior: calm() });
// The buttons over the photo and board step aside for the list.
const mark = s => s.closest(".slide").classList.toggle("listed", atList(s)), listing = () => root.classList.toggle("listing", atList(stackAt(here)));

function drawToday() {
  if (!looks.size) return drawStart();
  view.innerHTML = `<img class="logo" src="logo.svg" alt="HiiiFASHION"><button class="jump" id="jump" data-do="jump"></button><button class="filter" data-do="filter">${esc(filterName())}</button>
  <div id="deck" tabindex="0" aria-label="Looks. Swipe sideways for more, or down for the pieces.">${order.filter(id => looks.has(id)).map(id => `<section class="slide" id="look-${id}">${page(looks.get(id))}</section>`).join("")}
  <section class="slide end"><h2>${order.length ? "That's every look that fits." : "No looks fit right now."}</h2>${waiting && !showWaiting ? `<p>${waiting} more ${waiting === 1 ? "needs a piece that isn't" : "need pieces that aren't"} available.</p><button class="btn wash" data-do="waiting">Show ${waiting === 1 ? "it" : "them"}</button>` : ""}${filter.favorites || filter.weather || filter.occasion ? '<button class="btn" data-do="clear">Show all looks</button>' : ""}${order.length > 1 ? '<button class="btn" data-do="first">Back to the first look</button>' : ""}</section></div>`;
  const d = $("#deck"); d.scrollLeft = here * d.clientWidth;
  level(); watch(d); place();
  const on = (type, f) => d.addEventListener(type, f, { passive: true, capture: true }), lift = () => { touching = false; settle(); };
  touching = false;
  on("scroll", e => {
    const s = e.target;
    if (s !== d) { if (s.clientHeight && s.dataset.look) { const id = s.dataset.look, i = Math.min(lastOf(s), Math.round(s.scrollTop / s.clientHeight)); depth.set(id, i); extra.set(id, Math.max(0, s.scrollTop - i * s.clientHeight)); mark(s); listing(); s.parentNode.querySelectorAll(".both button").forEach((b, k) => b.setAttribute("aria-pressed", !!k === i > 0)); } return settle(); }
    if (d.clientWidth) here = Math.round(d.scrollLeft / d.clientWidth); place(); listing(); settle();
  });
  // Any clear swipe up or down finishes, however short. Pulling the first page down moves on too. The list scrolls freely, and pulling it down from its top goes back.
  let from = null;
  on("touchstart", e => { touching = true; const s = e.target.closest(".stack"), t = e.touches[0]; from = s && e.touches.length === 1 && !between(d) ? { s, x: t.clientX, y: t.clientY, at: depthOf(s.dataset.look), top: s.scrollTop } : null; });
  on("touchend", e => {
    const f = from, t = e.changedTouches[0], y = f ? t.clientY - f.y : 0; from = null; lift();
    if (f && Math.abs(y) > 40 && Math.abs(y) > 1.5 * Math.abs(t.clientX - f.x)) {
      if (f.at < lastOf(f.s)) slideTo(f.s, f.at + (y < 0 || !f.at ? 1 : -1)); else if (y > 0 && f.top <= f.at * f.s.clientHeight + 2) slideTo(f.s, f.at - 1);
    }
  });
  on("scrollend", lift);
  // Chrome sends touchcancel when a scroll starts, with the finger still down. It also has scrollend, which says when it's over.
  on("touchcancel", () => { if (!("onscrollend" in window)) lift(); });
}
/** Says which look this is. Tapping it shows them all. */
function place() {
  const b = $("#jump"), n = order.length, text = here < n ? `${here + 1} of ${n}` : count(n, "look"); if (!b) return;
  b.hidden = n < 2; if (b.textContent !== text) { b.textContent = text; b.setAttribute("aria-label", `Look ${text}. See them all`); }
}
/** Every look in the current filter, to go straight to one or delete several. */
function jumpSheet(chosen) {
  const l = order.map(id => looks.get(id)).filter(Boolean), at = order[here];
  sheet(`${head(chosen ? "Delete looks" : count(l.length, "look"), chosen ? "Tap the ones you're done with." : `${filterName()}. Tap one to go to it.`)}<input class="search" id="j-q" type="search" placeholder="Search looks" aria-label="Search looks">
  <div class="grid jumps ${chosen ? "toss" : ""}" id="j-grid"></div>${chosen ? '<button class="btn go stick" id="j-go"></button>' : styling ? "" : '<button class="btn stick" id="j-many">Delete some</button>'}`);
  const label = () => { const b = $("#j-go"); if (b) { b.disabled = !chosen.size; b.textContent = chosen.size ? `Delete ${count(chosen.size, "look")}` : "Delete looks"; } };
  const show = () => { const q = $("#j-q").value.toLowerCase(); $("#j-grid").innerHTML = l.map((x, i) => [x, i + 1]).filter(([x]) => x.name.toLowerCase().includes(q)).map(([x, i]) => lookCard({ ...x, name: `${i}. ${x.name}` }, `${chosen ? "cull" : "look"}="${x.id}"`, chosen ? chosen.has(x.id) : x.id === at)).join("") || "<p>No look has that name.</p>"; };
  $("#j-q").oninput = show; show(); label();
  if (!chosen) { $("#j-grid [aria-pressed=true]")?.scrollIntoView({ block: "center" }); if (!styling) $("#j-many").onclick = () => jumpSheet(new Set()); return; }
  taps.cull = (id, b) => { chosen.has(id) ? chosen.delete(id) : chosen.add(id); b.setAttribute("aria-pressed", chosen.has(id)); label(); };
  $("#j-go").onclick = async () => {
    const out = [...chosen].map(id => looks.get(id)).filter(Boolean); if (!await put({ remove: out.map(x => ["looks", x.id]) })) return;
    shut(); nav.refresh(); toast(`${count(out.length, "look")} deleted.`, "Undo", async () => { if (await put({ looks: out })) nav.refresh(); });
  };
}
// A swipe always ends on a whole look, even when a tap or a redraw interrupts the browser's own snapping.
let touching = false, settling = 0, stale = false;
const halfway = s => !!s && (atList(s) ? topOf(s) - s.scrollTop > 1 : Math.abs(s.scrollTop - topOf(s)) > 1);
const between = d => Math.abs(d.scrollLeft - here * d.clientWidth) > 1 || halfway(stackAt(here));
function settle() {
  clearTimeout(settling);
  settling = setTimeout(() => {
    const d = $("#deck"); if (!d?.clientWidth || touching) return;
    const s = stackAt(here);
    if (Math.abs(d.scrollLeft - here * d.clientWidth) > 1) d.scrollTo({ left: here * d.clientWidth, behavior: calm() });
    else if (halfway(s)) slideTo(s, depthOf(s.dataset.look)); else if (stale) nav.refresh();
  }, 150);
}
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth";
function setFull(on) {
  const at = here; full = on; root.classList.toggle("full", on);
  const d = $("#deck"); if (d) { d.scrollLeft = at * d.clientWidth; here = at; level(); }
  if (on && !recall("hf-full-tip", false)) { toast("Swipe sideways for more looks, or down for the pieces. Tap to bring the buttons back."); remember("hf-full-tip", true); }
}
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const installTip = () => installed() ? "" : /iPhone|iPad/.test(navigator.userAgent)
  ? "<p><strong>Do this first:</strong> in Safari, tap Share (on newer iPhones, tap the three dots first), then Add to Home Screen. If you don't see it, tap More. Then open HiiiFASHION from your Home Screen. Safari can clear closets kept in a browser tab.</p>"
  : "<p><strong>Do this first:</strong> choose Install or Add to Home Screen in your browser's menu, so your closet is kept safely.</p>";
function drawStart() {
  if (styling) { view.innerHTML = `<div class="start"><h2>${guest?.name ? `${esc(guest.name)}'s` : "Their"} closet has no looks yet.</h2><button class="btn go" data-do="make">Make a look</button></div>`; return; }
  view.innerHTML = `<div class="start"><h2>Look better in clothes you already own.</h2>${installTip()}
  <ol class="steps"><li>Add photos of your clothes. The backgrounds come off by themselves.</li><li>Put them together as a look, and see the whole outfit before you wear it.</li><li>Swap pieces until it looks right, and keep the looks you feel great in. Mornings get quicker, too.</li></ol>
  <button class="btn go" data-do="add">Add ${pieces.size ? "more" : "your first"} pieces</button>${pieces.size > 1 ? '<button class="btn dark" data-do="make">Make a look</button>' : ""}
  <label class="btn pick">Open a closet file<input type="file" data-import accept=".json,application/json"></label><button class="btn" data-do="settings">Settings and sync</button>
  <p>Your closet stays on this device unless you turn on sync, chat or sharing. No ads, no tracking.</p></div>`;
}
function filterSheet() {
  const chip = (key, value, label) => `<button class="chip" data-filter="${key}" data-value="${value}" aria-pressed="${key === "favorites" ? filter.favorites === !!value : filter[key] === value}">${label}</button>`;
  sheet(`${head("Which looks?", count(order.length, "look"))}<div class="wrap">${chip("favorites", "1", "Favorites")}${chip("favorites", "", "All looks")}</div><h3>Weather</h3><div class="wrap">${Object.entries(WEATHER).map(x => chip("weather", ...x)).join("")}</div><h3>Occasion</h3><div class="wrap">${Object.entries(OCCASIONS).map(x => chip("occasion", ...x)).join("")}</div><button class="btn go" data-do="shut">Show ${count(order.length, "look")}</button>`);
}

// ---------- Inside a look
function lookOpen(id) {
  if (dlg.open) shut();
  if (nav.tab !== "today" || order[here] !== id) nav.go("today", id);
  const s = stackAt(here); if (!atList(s)) slideTo(s, lastOf(s));
}
const showBoard = id => { depth.set(id, looks.get(id)?.photos.length ? 1 : 0); refresh(id); };
function menuSheet(id) {
  const l = looks.get(id), worn = [...wears.values()].filter(w => w.lookID === id).length, row = (key, label, note = "") => `<button class="row" data-${key}="${id}"><strong>${label}</strong><span>${esc(note)}</span></button>`;
  sheet(`${head(l.name)}<div>${row("editboard", "Edit board", "Move, resize and layer")}${row("selfies", "Selfies", l.photos.length || "Add one")}${row("edit", "Edit details", `${WEATHER[l.weather]}, ${OCCASIONS[l.occasion].toLowerCase()}`)}${styling ? "" : row("history", "Wear history", worn ? count(worn, "time") : "Not worn yet")}${styling ? "" : row("planlook", "Plan a day", [...plans.values()].filter(p => p.lookID === id && p.id >= dayKey(Date.now())).map(p => p.id).sort().slice(0, 1).map(k => nice(dayTime(k)))[0] || "")}${styling ? "" : row("collect", "Add to a trip or collection")}${row("double", "Make a copy")}${row("share", "Share")}${styling && guest?.base.looks.some(x => x.id === id) ? "" : row("droplook", "Delete look")}</div>`);
}
function selfieSheet(id) {
  const l = looks.get(id);
  sheet(`${head("Selfies", l.photos.length ? "The first one shows on the look." : "Add a photo of you in this look.")}${l.photos.map((x, i) => `<div class="selfie"><img src="${esc(store.photoURL(x))}" alt="Photo ${i + 1} of ${esc(l.name)}"><div>${i ? `<button class="btn" data-first="${id}|${x}">Show first</button>` : "<strong>Shows first</strong>"}<button class="btn" data-unphoto="${id}|${x}">Remove</button></div></div>`).join("")}<div class="bar"><label class="btn go pick">Selfie, cut out<input type="file" data-new="l-" accept="image/*"></label><label class="btn go pick">Real photo<input type="file" data-new="r-" accept="image/*"></label></div><p class="hint">A real photo keeps the place you were in, such as an event.</p>${!styling || guest?.selfies ? `<button class="btn dark" data-ai="${id}">Make an AI picture</button>` : ""}<p id="p-msg" role="status"></p>`);
  dlg.querySelectorAll("[data-new]").forEach(input => input.onchange = async e => {
    const file = e.target.files[0], kind = e.target.dataset.new, key = kind + newID(); if (!file) return;
    $("#p-msg").textContent = "Getting the photo ready";
    try { const whole = await shrink(file), blob = kind === "l-" ? await trim(await cutOut(whole).catch(() => null) || whole) : whole, now = looks.get(id); if (await put({ photos: [[key, blob]], looks: [{ ...now, photos: [key, ...now.photos] }] })) { turned[id] = 0; refresh(id); if ($("#p-msg")) selfieSheet(id); } }
    catch (x) { if ($("#p-msg")) $("#p-msg").textContent = x.message; }
  });
}
const photosTo = async (id, change) => { const l = looks.get(id); if (await put({ looks: [{ ...l, photos: change(l.photos) }] })) { turned[id] = 0; refresh(id); selfieSheet(id); } };
const menu = {
  ai: id => makeSelfie(looks.get(id), async blob => { const key = "ai-" + newID(), now = looks.get(id); if (now && await put({ photos: [[key, blob]], looks: [{ ...now, photos: [key, ...now.photos] }] })) { turned[id] = 0; depth.delete(id); shut(); nav.go("today", id); return true; } }, () => selfieSheet(id)),
  editboard: id => { shut(); editBoard(id, showBoard); }, selfies: selfieSheet, collect: id => collectSheet(id),
  first: v => { const [id, x] = v.split("|"); photosTo(id, all => [x, ...all.filter(y => y !== x)]); },
  unphoto: async v => { const [id, x] = v.split("|"), was = looks.get(id); await photosTo(id, all => all.filter(y => y !== x)); toast("Selfie removed.", "Undo", async () => { if (await put({ looks: [was] })) { refresh(id); if (dlg.open) selfieSheet(id); } }); },
  history: id => {
    const l = looks.get(id), all = [...wears.values()].filter(w => w.lookID === id).sort((a, b) => b.date - a.date);
    sheet(`${head("Wear history", `${l.name}. ${all.length ? `Worn ${all.length === 1 ? "once" : count(all.length, "time")}.` : "Not worn yet."}`)}${all.map(w => `<div class="row"><span><strong>${esc(nice(w.date))}</strong>${w.note ? `<br>${esc(w.note)}` : ""}</span><span>${{ again: "Wear again", change: "Change something" }[w.verdict] || ""}</span></div>`).join("")}<button class="btn go" data-wear="${id}">Wear this today</button><button class="btn" data-menu="${id}">Back</button>`);
  },
  double: async id => { const l = looks.get(id), next = { ...l, id: newID(), name: (l.name + " copy").slice(0, 80), lovedBy: [], added: Date.now() }; if (await put({ looks: [next] })) { shut(); nav.go("today", next.id); toast("Copied. This is the new one."); } },
  droplook: id => dropLook(looks.get(id)),
};
const dropLook = l => removeWithUndo("looks", l, "Look deleted.", () => { shut(); looks.has(l.id) && nav.tab === "today" ? nav.go("today", l.id) : nav.refresh(); });
function swapSheet(lookID, original) {
  const l = looks.get(lookID), mine = day.swaps[lookID] || {}, id = mine[original] || original, p = pieces.get(id), alts = alternatives(data, l, original, mine);
  sheet(`${head(p?.name || "Missing piece", available(p) ? "Tap a piece to wear it instead." : "Not available. Pick another.", p || {})}
  <div class="bar">${p ? `<button class="btn wash" data-wash="${id}|${lookID}|${original}">${p.inWash ? "It's clean again" : "In the wash"}</button>` : ""}<button class="btn" data-open="${lookID}">Back to the look</button></div>
  <div class="grid">${alts.map(a => card(a, `use="${lookID}|${original}|${a.id}"`)).join("") || "<p>Nothing else is clean in this category.</p>"}</div>${p && !p.retired && !styling ? `<button class="plain" data-toss="${id}">Get rid of this piece</button>` : ""}`);
}
/** Wires a photo button to a preview. Returns a function that gives the chosen photo. */
function photoField(input, preview, message) {
  let blob = null, url;
  input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    message.textContent = "Getting the photo ready";
    try { blob = await shrink(file); show(blob); message.textContent = ""; } catch (e) { message.textContent = e.message; }
  };
  const show = b => { blob = b; URL.revokeObjectURL(url); url = URL.createObjectURL(b); preview.src = url; preview.hidden = false; };
  return { get: () => blob, show };
}
function lookSheet(l, isNew) {
  sheet(`${head(isNew ? "Save a look" : "Edit look")}<img class="shot" id="f-shot" alt="Photo of this look" hidden>
  <label>Name<input id="f-name" value="${esc(l.name)}" maxlength="80" placeholder="Studio day"></label><label>Weather<select id="f-weather">${options(WEATHER, l.weather)}</select></label><label>Occasion<select id="f-occasion">${options(OCCASIONS, l.occasion)}</select></label>
  <div class="mini-row">${l.pieces.map(id => pic(pieces.get(id))).join("")}</div>${isNew ? "" : '<button class="btn" id="f-pieces">Change the pieces</button>'}
  <label class="btn pick">Add a photo of you in it<input type="file" id="f-file" accept="image/*"></label><p id="f-msg" role="status"></p><button class="btn go" id="f-save">Save</button>${isNew ? "" : '<button class="btn" id="f-delete">Delete look</button>'}`);
  const photo = photoField($("#f-file"), $("#f-shot"), $("#f-msg"));
  $("#f-save").onclick = async () => {
    const name = $("#f-name").value.trim(), blob = photo.get(), key = "l-" + newID();
    if (!name) { $("#f-msg").textContent = "Give it a name."; return; }
    const next = { ...l, name, weather: $("#f-weather").value, occasion: $("#f-occasion").value, photos: blob ? [key, ...l.photos] : l.photos };
    if (!await put({ photos: blob ? [[key, blob]] : [], looks: [next] })) return;
    turned[l.id] = 0; shut();
    if (!isNew) return refresh(l.id);
    picking = null; setFilter({ favorites: true, weather: "", occasion: "" }); nav.go("today", l.id); toast("Saved to your favorites.");
  };
  if (isNew) return;
  $("#f-pieces").onclick = () => { picking = new Set(l.pieces); picking.look = l.id; shelf = "all"; shut(); nav.go("closet"); };
  $("#f-delete").onclick = () => dropLook(l);
}
const newLook = (name, ids, from = {}) => ({ id: newID(), name, photos: [], pieces: ids, weather: from.weather || "mild", occasion: from.occasion || "casual", favorite: true, lovedBy: [], added: Date.now() });

// ---------- Closet
function drawGrid() {
  const all = [...pieces.values()].sort((a, b) => b.added - a.added), s = search.toLowerCase();
  const list = all.filter(p => (shelf === "wash" ? p.inWash && !p.retired : shelf === "retired" ? p.retired : !p.retired && (shelf === "all" || p.category === shelf)) && (!s || [p.name, CATEGORIES[p.category], p.brand, p.color, ...p.tags].join(" ").toLowerCase().includes(s)));
  $("#grid").innerHTML = list.map(p => picking ? card(p, `pick="${p.id}"`, picking.has(p.id)) : card(p, `piece="${p.id}"`)).join("");
  $("#count").textContent = picking ? picking.out ? "Tap the pieces you're done with" : "Tap the pieces that go together" : count(list.length, "piece");
  const dirty = all.filter(p => p.inWash && !p.retired).length, c = $("#clean");
  c.hidden = !dirty || !!picking; c.textContent = dirty === 1 ? "Mark 1 piece clean" : `Mark all ${dirty} clean`;
  if (picking) pickLabel();
}
const pickLabel = () => { $("#savepick").textContent = picking.out ? `Get rid of ${picking.size || "pieces"}` : `Save look (${picking.size})`; };
function drawCloset() {
  view.innerHTML = `<div class="page"><input class="search" id="q" type="search" placeholder="Search closet" aria-label="Search closet" value="${esc(search)}">
  <div class="chips">${Object.entries({ all: "All", ...WARDROBE }).filter(([k]) => k !== "dresses" || k === shelf || [...pieces.values()].some(p => p.category === k)).map(([k, v]) => `<button class="chip" data-shelf="${k}" aria-pressed="${k === shelf}">${v}</button>`).join("")}</div>
  <div class="bar">${picking ? '<button class="btn go" id="savepick" data-do="savepick"></button><button class="btn" data-do="stop">Cancel</button>' : '<button class="btn go" data-do="add">Add pieces</button><button class="btn dark" data-do="make">Make a look</button>' + (styling ? "" : '<button class="btn" data-do="clearout">Clear out</button>')}<button class="btn wash" id="clean" data-do="clean" hidden></button></div>
  <p id="count" class="hint" role="status"></p><div class="grid" id="grid"></div></div>`;
  $("#q").oninput = e => { search = e.target.value; drawGrid(); };
  drawGrid();
}
function pieceSheet(id) {
  if (styling && guest?.base.pieces.some(p => p.id === id)) { const p = pieces.get(id); return sheet(`${head(p.name, [CATEGORIES[p.category], p.brand, p.color, p.size, p.wanted ? "To buy" : p.inWash ? "In the wash" : ""].filter(Boolean).join(", "))}<img class="shot tall" src="${esc(store.photoURL(p.photo))}" alt="${esc(p.name)}">`); }
  const p = pieces.get(id), used = [...looks.values()].filter(l => l.pieces.includes(id)), s = stats(data).rows.get(id);
  const facts = [s.wears ? `Worn ${count(s.wears, "time")}, last ${nice(s.last)}` : "No wears logged yet", s.perWear !== null && s.wears && `${money(s.perWear)} per wear`, used.length && `In ${count(used.length, "look")}`].filter(Boolean).join(". ");
  sheet(`${head(p.name, facts)}<img class="shot tall" id="f-shot" src="" alt="${esc(p.name)}">
  <div class="bar"><button class="btn" id="f-turn">Rotate</button><button class="btn" id="f-cut">Remove background</button><label class="btn pick">New photo<input type="file" id="f-file" accept="image/*"></label>${p.retired ? "" : `<button class="btn dark" data-toss="${id}">Get rid of this</button>`}</div><p id="f-msg" role="status"></p>
  <label class="check"><input type="checkbox" id="f-wash" ${p.inWash ? "checked" : ""}>In the wash</label><label class="check"><input type="checkbox" id="f-wanted" ${p.wanted ? "checked" : ""}>Not bought yet</label>
  <label>Name<input id="f-name" value="${esc(p.name)}" maxlength="80"></label><label>Category<select id="f-category">${options(CATEGORIES, p.category)}</select></label>
  <div class="two"><label>Brand<input id="f-brand" value="${esc(p.brand)}" maxlength="80"></label><label>Color<input id="f-color" value="${esc(p.color)}" maxlength="80"></label><label>Size<input id="f-size" value="${esc(p.size)}" maxlength="40"></label><label>Price<input id="f-price" type="number" inputmode="decimal" min="0" step="0.01" value="${p.price || ""}"></label></div>
  <label>Bought<input id="f-bought" type="date" value="${esc(p.bought)}"></label><label>Tags, with commas between<input id="f-tags" value="${esc(p.tags.join(", "))}" placeholder="linen, stage, summer"></label>
  <label>Link<input id="f-link" type="url" value="${esc(p.link)}" placeholder="https://"></label>${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Open the link</a>` : ""}<label>Notes<textarea id="f-notes" rows="2" maxlength="1000">${esc(p.notes)}</textarea></label>
  <button class="btn go stick" id="f-save">Save</button>${p.retired ? '<button class="btn" id="f-back">Bring it back</button><button class="plain" id="f-delete">Delete it for good</button>' : ""}`);
  const shot = $("#f-shot"), msg = $("#f-msg"), photo = photoField($("#f-file"), shot, msg), old = store.photo(p.photo);
  old ? shot.src = store.photoURL(p.photo) : shot.hidden = true; $("#f-cut").disabled = $("#f-turn").disabled = !old; $("#f-file").addEventListener("change", () => $("#f-cut").disabled = $("#f-turn").disabled = false);
  $("#f-turn").onclick = async e => { const b = e.target; b.disabled = true; try { const out = await turn(photo.get() || old, "left"); if (b.isConnected) { photo.show(out); msg.textContent = "Tap Save to keep it."; } } catch (x) { msg.textContent = x.message; } b.disabled = false; };
  $("#f-cut").onclick = async e => {
    const b = e.target; b.disabled = true; msg.textContent = "Removing the background. The first time takes longer.";
    try { const from = photo.get() || old, cut = await cutOut(from); if (!b.isConnected) return; if (cut === from) msg.textContent = "The background is already gone."; else if (cut) { photo.show(cut); msg.textContent = "Tap Save to keep it, or close to leave it as it was."; } else msg.textContent = "No piece stood out from the background. Try a plainer background."; } catch (x) { msg.textContent = x.message; }
    b.disabled = false;
  };
  $("#f-save").onclick = async () => {
    const link = $("#f-link").value.trim(), blob = photo.get(), key = "p-" + newID();
    if (link && !/^https?:\/\/\S+\.\S+/i.test(link)) { toast("The link should start with https://"); return; }
    const next = { ...p, name: $("#f-name").value.trim() || p.name, category: $("#f-category").value, brand: $("#f-brand").value, color: $("#f-color").value, size: $("#f-size").value, price: Number($("#f-price").value) || 0, bought: $("#f-bought").value, tags: $("#f-tags").value.split(","), link, notes: $("#f-notes").value, inWash: $("#f-wash").checked, wanted: $("#f-wanted").checked, ...(blob && { photo: key }) };
    if (await put({ photos: blob ? [[key, blob]] : [], pieces: [next] })) { shut(); nav.refresh(); }
  };
  if (!p.retired) return;
  $("#f-back").onclick = async () => { if (await put({ pieces: [{ ...p, retired: false }] })) { shut(); nav.refresh(); toast(`${p.name} is back in your closet.`); } };
  $("#f-delete").onclick = () => used.length ? toast(`It's still in ${count(used.length, "look")}. Delete ${used.length === 1 ? "that look" : "those looks"} first.`) : removeWithUndo("pieces", p, "Piece deleted.", () => { shut(); nav.refresh(); });
}
/** Gets rid of pieces, and of the looks that need them unless a look is kept. Pieces move to Gone, so the wear history stays and they can come back. */
function tossSheet(ids) {
  const all = ids.map(id => pieces.get(id)).filter(p => p && !p.retired), out = new Set(all.map(p => p.id)), used = [...looks.values()].filter(l => l.pieces.some(id => out.has(id))), going = new Set(used.map(l => l.id));
  if (!all.length) return;
  const it = all.length === 1 ? "it" : "them", what = all.length === 1 ? all[0].name : count(all.length, "piece");
  sheet(`${head(`Get rid of ${what}?`, "", all.length === 1 ? all[0] : undefined)}${all.length > 1 ? `<div class="mini-row">${all.map(p => pic(p)).join("")}</div>` : ""}
  ${used.length ? `<p>${used.length === 1 ? "This look goes" : `These ${used.length} looks go`} too. Tap a look to keep it without ${it}.</p><div class="grid toss">${used.map(l => lookCard(l, `keep="${l.id}"`, true)).join("")}</div>` : `<p>No looks use ${it}.</p>`}
  <button class="btn go stick" id="t-go"></button><p class="hint">Pieces move to Gone in your closet, where you can bring them back. Looks are deleted.</p>`);
  const label = () => { $("#t-go").textContent = `Get rid of ${all.length === 1 ? "it" : count(all.length, "piece")}${going.size ? ` and ${count(going.size, "look")}` : ""}`; };
  label();
  taps.keep = (id, b) => { going.has(id) ? going.delete(id) : going.add(id); b.setAttribute("aria-pressed", going.has(id)); label(); };
  $("#t-go").onclick = async () => {
    const kept = used.filter(l => !going.has(l.id)).map(l => ({ ...l, pieces: l.pieces.filter(id => !out.has(id)), ...(l.board && { board: l.board.filter(i => !out.has(i.id)) }) }));
    if (kept.some(l => !l.pieces.length)) return toast("A look you're keeping would have no pieces left.");
    if (!await put({ pieces: all.map(p => ({ ...p, retired: true })), looks: kept, remove: [...going].map(id => ["looks", id]) })) return;
    picking = null; shut(); nav.refresh();
    toast(`Gone: ${what}${going.size ? `, with ${count(going.size, "look")}` : ""}.`, "Undo", async () => { if (await put({ pieces: all, looks: used })) nav.refresh(); });
  };
}

// ---------- Getting around
const screens = { today: drawToday, closet: drawCloset, ask: drawChat, plan: drawPlan, stats: drawStats, people: drawPeople, review: drawReview, drafts: drawDrafts };
function draw() {
  for (const b of document.querySelectorAll("nav button")) b.dataset.go === nav.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  root.classList.toggle("looks", nav.tab === "today" && looks.size > 0);
  if (nav.tab !== "today" || !looks.size) { full = false; root.classList.remove("full"); }
  $("header h1").textContent = { today: "HiiiFASHION", closet: "Closet", ask: "Ask", plan: "Plan", stats: "Stats", people: "People", review: "New ideas", drafts: "Ideas" }[nav.tab];
  screens[nav.tab](); styling ? guestNews() : badge();
}
/** Opens a tab. Looks reorder only here, so pages never move under your thumb. */
nav.go = (name, look) => {
  const was = order, stay = look || was[here]; nav.tab = name;
  if (name === "today") { reorder(); if (look && !order.includes(look) && looks.has(look)) order = [look, ...order]; 
    // When the look on screen is gone, the next one takes its place, or the one before it at the end.
    const near = [stay, ...was.slice(here + 1), ...was.slice(0, here).reverse()].find(id => order.includes(id));
    here = !stay && was.length ? order.length : Math.max(0, order.indexOf(near));
  }
  draw();
};
/** Redraws after a change made elsewhere, such as by the chat or a sync. */
nav.refresh = () => {
  if (["ask", "people", "review"].includes(nav.tab)) return;
  const d = $("#deck"); stale = !!d && (touching || between(d)); if (stale) return settle(); // wait for the swipe to finish
  const top = $(".page")?.scrollTop; nav.go(nav.tab); if (top) $(".page").scrollTop = top;
};
const setFilter = f => { filter = f; remember("hf-filter", f); };

Object.assign(actions, {
  shut, add: addSheet, settings: settingsSheet, filter: filterSheet, jump: () => jumpSheet(), make: () => { picking = new Set(); shelf = "all"; nav.go("closet"); }, stop: () => { picking = null; draw(); },
  waiting: () => { showWaiting = true; here = 0; reorder(); draw(); }, clear: () => { setFilter({ favorites: false, weather: "", occasion: "" }); here = 0; reorder(); draw(); },
  first: () => $("#deck").scrollTo({ left: 0, behavior: calm() }),
  clean: async () => { if (await put({ pieces: [...pieces.values()].filter(p => p.inWash).map(p => ({ ...p, inWash: false })) })) drawGrid(); },
  clearout: () => { picking = new Set(); picking.out = true; if (["wash", "retired"].includes(shelf)) shelf = "all"; draw(); },
  savepick: async () => {
    if (picking.out) return picking.size ? tossSheet([...picking]) : toast("Tap the pieces you're done with first.");
    if (picking.size < 2) return toast("Pick at least two pieces.");
    const ids = [...picking].sort(byWearOrder(pieces)), old = looks.get(picking.look);
    if (!old) return lookSheet(newLook("", ids), true);
    if (await put({ looks: [{ ...old, pieces: ids }] })) { picking = null; nav.go("today", old.id); toast("Look updated."); }
  },
});
Object.assign(taps, {
  go: name => { if (dlg.open) shut(); showWaiting = false; if (name === "today" && nav.tab === "today" && looks.size) { here = 0; order = []; depth.clear(); } nav.go(name); }, do: name => actions[name](),
  filter: (key, b) => { const v = b.dataset.value; setFilter({ ...filter, [key]: key === "favorites" ? !!v : filter[key] === v ? "" : v }); here = 0; showWaiting = false; reorder(); draw(); filterSheet(); },
  fav: async id => { const l = looks.get(id); if (await put({ looks: [{ ...l, favorite: !l.favorite }] })) refresh(id); },
  flip: id => { turned[id] = (turned[id] || 0) + 1; refresh(id); }, full: () => setFull(!full), flat: v => { const [id, i] = v.split("|"); slideTo(document.getElementById("look-" + id)?.querySelector(".stack"), Number(i)); }, menu: menuSheet, ...menu,
  open: lookOpen, swap: v => swapSheet(...v.split("|")),
  use: v => { const [l, from, to] = v.split("|"), mine = { ...day.swaps[l] }; if (from === to) delete mine[from]; else mine[from] = to; const was = day.swaps; setSwaps({ ...was, [l]: mine }); refresh(l); lookOpen(l);
    toast(mine[from] ? `Just for today: ${pieces.get(to)?.name} instead of ${pieces.get(from)?.name || "a missing piece"}.` : "Back to the original piece.", "Undo", () => { setSwaps(was); refresh(l); }); },
  unswap: id => { const { [id]: _, ...rest } = day.swaps; setSwaps(rest); refresh(id); lookOpen(id); },
  remix: id => { const l = looks.get(id); lookSheet(newLook(l.name + " remix", onNow(l), l), true); },
  wash: async v => { const [id, l, original] = v.split("|"), p = pieces.get(id); if (await put({ pieces: [{ ...p, inWash: !p.inWash }] })) { order.forEach(refresh); swapSheet(l, original); } },
  edit: id => lookSheet(looks.get(id), false), planlook: id => dayPicker(id), look: id => { shut(); nav.go("today", id); },
  share: async id => { const l = looks.get(id); if (l.board && (depthOf(id) || !l.photos.length)) return give(new File([await boardPhoto(l)], "board.jpg", { type: "image/jpeg" })); const swapped = Object.keys(day.swaps[id] || {}).length, shots = (l.photos.length && !swapped ? [l.photos[0]] : onNow(l).map(x => pieces.get(x)?.photo)).map(store.photo).filter(Boolean); if (!shots.length) return toast("Add a photo first."); await give(new File([await poster(l.name, shots)], "look.jpg", { type: "image/jpeg" })); },
  wear: async id => {
    const l = looks.get(id), gone = missing(l, pieces, day.swaps[id])[0];
    if (gone) { lookOpen(id); return toast(`Swap the ${pieces.get(gone)?.name || "missing piece"} first. It isn't available.`); }
    const w = { id: newID(), date: Date.now(), lookID: id, name: l.name, pieces: onNow(l), verdict: "", note: "" };
    if (await put({ wears: [w] })) { shut(); refresh(id); toast("Logged for today. Looking good.", "Undo", async () => { if (await put({ remove: [["wears", w.id]] })) refresh(id); }); }
  },
  shelf: (key, b) => { shelf = key; const x = b.parentNode.scrollLeft; drawCloset(); $(".chips").scrollLeft = x; },
  piece: pieceSheet, toss: id => tossSheet([id]),
  pick: (id, b) => { picking.has(id) ? picking.delete(id) : picking.add(id); b.setAttribute("aria-pressed", picking.has(id)); pickLabel(); },
});
document.addEventListener("click", e => {
  if (e.target === dlg) return shut();
  const b = e.target.closest("button,[data-full]"); if (!b || b.disabled || "full" in b.dataset && e.target.closest(".list")) return;
  for (const key in taps) if (key in b.dataset) return taps[key](b.dataset[key], b);
});
document.addEventListener("change", async e => {
  if (!("import" in e.target.dataset) || !e.target.files[0]) return;
  const file = e.target.files[0]; e.target.value = ""; toast("Opening your closet");
  try {
    const { readBackup } = await import("./closet.js"), { photos, gone, ...d } = readBackup(await file.text());
    await store.put({ ...d, photos: photos.map(([id, url]) => [id, store.toBlob(url)]) });
    navigator.storage?.persist?.(); shut(); here = 0; order = []; nav.go("today"); toast(`Added ${count(d.pieces.length, "piece")} and ${count(d.looks.length, "look")}.`);
  } catch (x) { toast(x.message || "That file couldn't be opened."); }
});
document.addEventListener("keydown", e => {
  const d = $("#deck"), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d || dlg.open || e.target.matches("input,select,textarea")) return;
  if (step) { e.preventDefault(); d.scrollTo({ left: (here + step) * d.clientWidth }); }
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") { const s = stackAt(here), by = e.key === "ArrowDown" ? 1 : -1; if (!s) return; e.preventDefault(); atList(s) && (by > 0 || s.scrollTop > topOf(s) + 1) ? s.scrollBy({ top: by * 240, behavior: calm() }) : slideTo(s, depthOf(s.dataset.look) + by); }
  else if (e.key === "Escape" && full) setFull(false);
});
addEventListener("resize", () => { const d = $("#deck"), at = here; if (d) { d.scrollLeft = at * d.clientWidth; here = at; level(); } });
// A phone can keep the app open for days: start fresh when a new day begins.
let opened = dayKey(Date.now());
document.addEventListener("visibilitychange", () => { if (document.hidden || opened === dayKey(Date.now())) return; opened = dayKey(Date.now()); setSwaps({}); here = 0; order = []; if (!dlg.open) nav.refresh(); });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
const blocked = () => { view.innerHTML = `<div class="start"><h2>Close your other HiiiFASHION tabs.</h2><p>An older version is still open. Once it's closed, your closet opens here by itself.</p></div>`; };
if (styling) {
  document.body.classList.add("guest");
  const plan = $('nav [data-go="plan"]'); plan.dataset.go = "drafts"; plan.textContent = "Ideas"; $('nav [data-go="stats"]').remove();
}
try {
  await store.open(() => { if (!dlg.open) nav.refresh(); }, blocked);
  const invite = location.hash.match(/^#join=([\w-]{20,100})$/)?.[1];
  if (styling) await openGuest();
  nav.go("today"); if (!styling) startSync(); startSharing(); if (styling) welcome();
  if (invite) openInvite(invite);
}
catch (e) { view.innerHTML = `<div class="start"><h2>Your closet can't open here.</h2><p>This browser is blocking storage. Try a normal window instead of a private one.</p></div>`; console.error(e); }
