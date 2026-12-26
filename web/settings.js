// Stats, backup, the AI key and sync.
import { CATEGORIES, stats, toCSV } from "./closet.js";
import * as store from "./storage.js";
import { MODELS } from "./ai.js";
import { sync, isRepo } from "./sync.js";
import { resetChat } from "./chat.js";
import { data, pieces, looks, wears, $, view, dlg, esc, count, nice, money, recall, remember, save, toast, shut, sheet, head, options, card, give, nav, actions, setSwaps, styling } from "./ui.js";

const today = () => new Date().toISOString().slice(0, 10);
export function drawStats() {
  const s = stats(data), top = Math.max(1, ...s.categories.map(c => c[1])), row = (title, list, note) => list.length ? `<h2 class="sec">${title}</h2><div class="side">${list.slice(0, 12).map(r => `<div>${card(r.piece, `piece="${r.piece.id}"`)}<p class="hint">${esc(note(r))}</p></div>`).join("")}</div>` : "";
  view.innerHTML = `<div class="page"><div class="facts"><p><b>${s.count}</b>${s.count === 1 ? "piece" : "pieces"}</p><p><b>${looks.size}</b>${looks.size === 1 ? "look" : "looks"}</p><p><b>${s.count ? Math.round(s.recent / s.count * 100) : 0}%</b>worn in 90 days</p><p><b>${s.priced ? money(s.value) : "–"}</b>closet value</p></div>
  ${wears.size ? "" : "<p>Tap Wear this each day and your habits show up here.</p>"}${s.priced ? `<p class="hint">Value covers the ${count(s.priced, "piece")} with a price.</p>` : '<p class="hint">Add prices to your pieces to see closet value and cost per wear.</p>'}
  ${row("Most worn", s.most, r => count(r.wears, "wear"))}${row("Best value", s.best, r => `${money(r.perWear)} per wear`)}${wears.size ? row("Not worn lately", s.resting, r => r.last ? `Last ${nice(r.last)}` : "Not logged yet") : ""}
  <h2 class="sec">What you own</h2>${s.categories.filter(([c, n]) => n || c !== "dresses").map(([c, n]) => `<div class="meter"><span>${CATEGORIES[c]}</span><i style="width:${n / top * 100}%"></i><b>${n}</b></div>`).join("")}
  <div class="bar"><button class="btn" data-do="csv">Save a spreadsheet</button><button class="btn" data-do="settings">Settings</button></div></div>`;
}
actions.csv = () => give(new File(["\ufeff" + toCSV(data)], `closet-${today()}.csv`, { type: "text/csv" }));

export function settingsSheet() {
  const ai = recall("hf-ai", {}), s = recall("hf-sync", {});
  sheet(`${head("Settings", `${count(pieces.size, "piece")}, ${count(looks.size, "look")}`)}
  <h3>Chat with Claude</h3><label>API key<input id="k-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(ai.key)}" placeholder="sk-ant-"></label><label>Model<select id="k-model">${options(MODELS, ai.model)}</select></label>
  <label class="check"><input type="checkbox" id="k-web" ${ai.web === false ? "" : "checked"}>Look up weather and links online. About 1¢ a search.</label><p class="hint"><a href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noopener">Make a key</a>. Use one with a low spending limit. It is kept only on this device.</p><button class="btn dark" id="k-save">Save chat settings</button>
  <h3>AI selfies</h3><p>See yourself in a look before you put it on. Each picture is made by OpenAI and charged to your own key.</p><label>OpenAI API key<input id="o-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(recall("hf-openai", {}).key)}" placeholder="sk-"></label><p class="hint"><a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">Make a key</a>. Use one with a low spending limit. It is kept only on this device.</p><button class="btn dark" id="o-save">Save selfie settings</button>
  ${styling ? "" : `<h3>Style each other</h3><p>Let a stylist, family or friends send you looks.</p><button class="btn dark" data-do="people">People</button>
  <h3>Sync</h3><p>Keep your closet in a private GitHub repository, so you can use it on more than one device and Claude Code can change it from your computer.</p>
  <label>Repository<input id="s-repo" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(s.repo)}" placeholder="yourname/my-closet"></label><label>Access token<input id="s-token" type="password" autocomplete="off" value="${esc(s.token)}" placeholder="github_pat_"></label><p class="hint"><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Make a token</a> for only that repository, with Contents set to read and write.</p>
  <div class="bar"><button class="btn dark" id="s-save">${s.token ? "Sync now" : "Turn on sync"}</button>${s.token ? '<button class="btn" id="s-off">Turn off</button>' : ""}</div><p id="s-msg" role="status">${esc(s.token ? status : "")}</p>
  <h3>Backup</h3><p>A closet file has your photos in it, so share it only with people you trust. Keys and tokens are never included.</p>
  <button class="btn dark" id="f-export" ${pieces.size ? "" : "disabled"}>Save a closet file</button><label class="btn pick">Open a closet file<input type="file" data-import accept=".json,application/json"></label><p class="hint">Opening a file adds to what's here and updates pieces and looks you already have.</p>
  <button class="plain" id="f-erase">Erase this closet</button>`}`);
  $("#o-save").onclick = () => { const key = $("#o-key").value.trim(); if (!remember("hf-openai", key ? { key } : null)) return toast("This browser didn't let the key be saved."); toast(key ? "Saved. Open a look's selfies to make one." : "AI selfies are off."); };
  $("#k-save").onclick = () => { const key = $("#k-key").value.trim(); if (!remember("hf-ai", { key, model: $("#k-model").value, web: $("#k-web").checked })) return toast("This browser didn't let the key be saved."); resetChat(); toast(key ? "Saved. Open Ask to start." : "Chat is off."); if (nav.tab === "ask") nav.go("ask"); };
  if (styling) return;
  $("#s-save").onclick = async e => {
    const repo = $("#s-repo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/?$/, ""), token = $("#s-token").value.trim();
    if (!isRepo(repo) || !token) return toast("Fill in the repository and token.");
    e.target.disabled = true; $("#s-msg").textContent = "Syncing. The first time can take a minute.";
    const was = recall("hf-sync", null); remember("hf-sync", { repo, token });
    const error = await syncNow(); if (error && !was) remember("hf-sync", null);
    if (e.target.isConnected) { e.target.disabled = false; $("#s-msg").textContent = error || status; }
    if (!error) navigator.storage?.persist?.();
  };
  if ($("#s-off")) $("#s-off").onclick = () => { remember("hf-sync", null); settingsSheet(); toast("Sync is off. Your closet stays on this device."); };
  $("#f-export").onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = "Packing your closet";
    try {
      const file = new File([await store.backup()], `closet-${today()}.hiiifashion.json`, { type: "application/json" });
      // Phones only allow sharing straight from a tap, so packing and saving are two taps.
      b.textContent = "Save it now"; b.onclick = () => give(file);
    } catch (x) { b.textContent = "Save a closet file"; toast("The file couldn't be made. " + (x.message || "")); }
    b.disabled = false;
  };
  $("#f-erase").onclick = e => { e.target.textContent = "Tap again to erase everything on this device. This can't be undone."; e.target.onclick = async () => { if (await save(store.eraseAll)) { remember("hf-sync", null); setSwaps({}); resetChat(); shut(); nav.go("today"); toast("Closet erased from this device."); } }; };
}

// ---------- Sync runs when the app opens, when it comes back to the front, and shortly after a change.
let status = "", running = null, timer, again = false;
/** Returns an error message, or nothing when it worked. */
async function syncNow() {
  const s = recall("hf-sync", null); if (!s?.token || !navigator.onLine) return s?.token ? "You're offline." : "";
  if (running) { again = true; return running; }
  running = (async () => {
    try { const moved = await sync(s, store); status = `Synced at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`; if (moved && !dlg.open) nav.refresh(); return ""; }
    catch (e) { status = e instanceof TypeError ? "Couldn't reach GitHub." : e.message; return status; }
  })();
  const error = await running; running = null;
  if (again && !error) { again = false; return syncNow(); } again = false;
  return error;
}
export function startSync() {
  store.onChange(() => { clearTimeout(timer); timer = setTimeout(syncNow, 3000); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) syncNow(); });
  addEventListener("online", syncNow);
  syncNow().then(e => { if (e && navigator.onLine) toast(`Sync: ${e}`); });
}
