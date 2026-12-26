// Adding clothes: many photos at once, backgrounds removed, names filled in.
import { CATEGORIES, newID } from "./closet.js";
import * as store from "./storage.js";
import { shrink, cutOut, turn } from "./photos.js";
import { product, signedIn } from "./share.js";
import { $, dlg, esc, count, recall, put, toast, shut, sheet, head, options, nav, taps, actions, styling } from "./ui.js";

let rows = [];
export function addSheet() {
  rows = [];
  sheet(`${head("Add pieces", "One piece per photo works best.")}
  <div class="bar"><label class="btn go pick">Choose photos<input type="file" id="a-files" accept="image/*" multiple></label><label class="btn pick">Camera<input type="file" id="a-camera" accept="image/*" capture="environment"></label>${navigator.clipboard?.read ? '<button class="btn" data-do="paste">Paste</button>' : ""}${signedIn() ? '<button class="btn" data-do="fromlink">From a link</button>' : ""}</div><div id="a-link" hidden><label>Address of the item<input id="a-url" type="url" inputmode="url" autocapitalize="off" placeholder="https://"></label><button class="btn dark" id="a-find">Get it</button></div>
  <div id="a-rows"></div><p id="a-msg" role="status"></p><button class="btn dark" id="a-name" hidden>Name them with AI</button><button class="btn go stick" id="a-save" hidden></button>
  <p class="hint">Blouses go in Tops, skirts in Bottoms, and jumpsuits in Dresses.</p><p class="hint">Tip for iPhone: in Photos, hold your finger on the piece, tap Copy, then Paste here.</p>`);
  for (const id of ["#a-files", "#a-camera"]) $(id).onchange = e => { const files = [...e.target.files]; e.target.value = ""; take(files); };
  $("#a-save").onclick = add; $("#a-name").onclick = nameAll;
}
actions.fromlink = () => { $("#a-link").hidden = false; $("#a-url").focus(); $("#a-find").onclick = async e => {
  const b = e.target, url = $("#a-url").value.trim(); if (!/^https:\/\/\S+\.\S+/i.test(url)) return toast("The address should start with https://");
  b.disabled = true; b.textContent = "Reading the page";
  try { const p = await product(url); if (!b.isConnected) return; $("#a-url").value = ""; await take([p.blob], { name: p.name, brand: p.brand, price: p.price, link: p.link, wanted: true }); } catch (x) { if (b.isConnected) $("#a-msg").textContent = x.message; }
  b.disabled = false; b.textContent = "Get it";
}; };
actions.paste = async () => {
  try {
    const files = []; for (const item of await navigator.clipboard.read()) { const t = item.types.find(x => x.startsWith("image/")); if (t) files.push(await item.getType(t)); }
    files.length ? take(files) : toast("Copy a picture first.");
  } catch { toast("Your browser didn't allow pasting. Choose the photo instead."); }
};
const alive = r => rows.includes(r) && dlg.open;
async function take(files, more = {}) {
  const fresh = files.map(file => ({ id: newID(), file, name: "", category: "tops", color: "", brand: "", state: "wait", plain: false, wanted: !!styling, ...more }));
  rows.push(...fresh);
  for (const r of fresh) { $("#a-rows").insertAdjacentHTML("beforeend", `<div class="add" id="a-${r.id}"></div>`); drawRow(r); }
  drawEnd();
  for (const r of fresh) {
    if (!r.file) { r.state = "ready"; r.error = "The shop didn't share a picture. You can add one later."; drawRow(r); drawEnd(); continue; }
    try { r.whole = await shrink(r.file); r.file = null; r.url = URL.createObjectURL(r.whole); r.state = "cut"; if (!alive(r)) continue; drawRow(r); } catch (e) { r.state = "bad"; r.error = e.message; if (alive(r)) { drawRow(r); drawEnd(); } continue; }
    try { r.cut = await cutOut(r.whole); if (r.cut === r.whole) r.cut = null; else if (r.cut) r.cutURL = URL.createObjectURL(r.cut); else r.error = "Kept the whole photo, because no piece stood out."; } catch (e) { r.error = "Kept the whole photo. " + e.message; }
    r.state = "ready"; if (alive(r)) { drawRow(r); drawEnd(); }
  }
}
function drawRow(r) {
  const el = document.getElementById("a-" + r.id); if (!el) return;
  const typed = el.querySelector("input"); if (typed) { r.name = typed.value; r.category = el.querySelector("select").value; }
  el.innerHTML = `${r.url ? `<img src="${r.cutURL && !r.plain ? r.cutURL : r.url}" alt="">` : "<span></span>"}<div>${r.state === "bad" ? `<p>${esc(r.error)}</p>` : `<input value="${esc(r.name)}" maxlength="80" placeholder="Name" aria-label="Name"><select aria-label="Category">${options(CATEGORIES, r.category)}</select><p>${r.state !== "ready" ? "Removing the background" : esc(r.error || "")}</p>`}
  <div class="bar">${r.state === "ready" && r.whole ? `<button class="plain" data-rotate="${r.id}">Rotate</button>` : ""}${r.cut ? `<button class="plain" data-plain="${r.id}">${r.plain ? "Remove background" : "Keep background"}</button>` : ""}<button class="plain" data-drop="${r.id}">Leave out</button></div></div>`;
}
const read = () => rows.forEach(r => { const el = document.getElementById("a-" + r.id), i = el?.querySelector("input"); if (i) { r.name = i.value.trim(); r.category = el.querySelector("select").value; } });
function drawEnd() {
  const good = rows.filter(r => r.state !== "bad"), busy = good.filter(r => r.state !== "ready").length;
  $("#a-save").hidden = !good.length; $("#a-save").disabled = !!busy; $("#a-save").textContent = busy ? `Getting ${count(busy, "photo")} ready` : `Add ${count(good.length, "piece")}`;
  $("#a-name").hidden = !good.length || !!busy || !recall("hf-ai", {}).key;
}
taps.plain = id => { const r = rows.find(x => x.id === id); r.plain = !r.plain; drawRow(r); };
async function rotate(r, by) {
  try {
    const whole = await turn(r.whole, by), cut = r.cut && await turn(r.cut, by);
    URL.revokeObjectURL(r.url); URL.revokeObjectURL(r.cutURL);
    r.whole = whole; r.url = URL.createObjectURL(whole); if (cut) { r.cut = cut; r.cutURL = URL.createObjectURL(cut); }
  } catch (e) { toast(e.message); }
}
taps.rotate = async (id, b) => { const r = rows.find(x => x.id === id); b.disabled = true; $("#a-save").disabled = true; await rotate(r, "left"); if (alive(r)) { drawRow(r); drawEnd(); } };
taps.drop = id => { rows = rows.filter(r => r.id !== id); document.getElementById("a-" + id).remove(); drawEnd(); };
async function nameAll() {
  const b = $("#a-name"), good = rows.filter(r => r.state === "ready" && r.whole); b.disabled = true; $("#a-msg").textContent = "Looking at your photos";
  try {
    const { nameClothes, MODELS } = await import("./ai.js"), s = recall("hf-ai", {});
    for (let i = 0; i < good.length; i += 10) {
      const some = good.slice(i, i + 10), shots = await Promise.all(some.map(async r => (await store.toDataURL(await shrink(r.cut || r.whole, 640, .8))).split(",")[1]));
      for (const x of await nameClothes({ key: s.key, model: MODELS[s.model] ? s.model : Object.keys(MODELS)[0] }, shots)) { const r = some[x.photo - 1]; if (!r || !alive(r)) continue; const el = document.getElementById("a-" + r.id); el.querySelector("input").value = x.name.slice(0, 80); el.querySelector("select").value = x.category; r.color = x.color; r.brand = x.brand; if (x.turn !== "none") await rotate(r, x.turn); drawRow(r); }
    }
    $("#a-msg").textContent = "Check the names, then add them.";
  } catch (e) { $("#a-msg").textContent = e.message; }
  b.disabled = false;
}
async function add() {
  read(); const good = rows.filter(r => r.state === "ready"), now = Date.now(); $("#a-save").disabled = true;
  const made = good.map((r, i) => ({ id: r.id, name: r.name || `New ${CATEGORIES[r.category].toLowerCase().replace(/(?<=ss)es$|s$/, "")}`, category: r.category, color: r.color, brand: r.brand, price: r.price, link: r.link, wanted: r.wanted, photo: r.whole ? "p-" + r.id : "", added: now - i }));
  if (!await put({ photos: good.filter(r => r.whole).map(r => ["p-" + r.id, r.cut && !r.plain ? r.cut : r.whole]), pieces: made })) { $("#a-save").disabled = false; return; }
  rows.forEach(r => { URL.revokeObjectURL(r.url); URL.revokeObjectURL(r.cutURL); }); rows = [];
  navigator.storage?.persist?.(); shut(); nav.go(styling ? "drafts" : "closet"); toast(`Added ${count(made.length, "piece")}.`, "Add more", addSheet);
}
