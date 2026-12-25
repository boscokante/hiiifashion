// The calendar, packing lists, capsules, wish lists and what was worn.
import { LISTS, newID, dayKey, dayTime, wearing } from "./closet.js";
import { data, pieces, looks, wears, plans, lists, $, view, esc, count, nice, put, toast, removeWithUndo, shut, sheet, head, options, pic, card, lookCard, lookPic, chooser, nav, taps, actions, day } from "./ui.js";

let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1), more = 20;
export function drawPlan() {
  const y = month.getFullYear(), m = month.getMonth(), days = new Date(y, m + 1, 0).getDate(), today = dayKey(Date.now()), worn = new Map([...wears.values()].map(w => [dayKey(w.date), w]));
  const cells = Array.from({ length: days }, (_, i) => { const k = dayKey(new Date(y, m, i + 1, 12)), l = looks.get(worn.get(k)?.lookID || plans.get(k)?.lookID); return `<button data-day="${k}" class="${k === today ? "now" : ""} ${worn.has(k) ? "worn" : plans.has(k) ? "plan" : ""}" aria-label="${esc(nice(dayTime(k)))}${l ? ", " + esc(l.name) : ""}"><i>${i + 1}</i>${l ? lookPic(l) : ""}</button>`; });
  const log = [...wears.values()].sort((a, b) => b.date - a.date);
  view.innerHTML = `<div class="page"><div class="month"><button class="x" data-month="-1" aria-label="Month before">‹</button><h2>${month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><button class="x" data-month="1" aria-label="Next month">›</button></div>
  <div class="cal"><b>S</b><b>M</b><b>T</b><b>W</b><b>T</b><b>F</b><b>S</b>${"<span></span>".repeat(month.getDay())}${cells.join("")}</div><p class="hint">Purple is planned. Green is worn. Tap a day to change it.</p>
  <h2 class="sec">Lists</h2><div class="bar"><button class="btn go" data-newlist="packing">Packing list</button><button class="btn" data-newlist="capsule">Capsule</button><button class="btn" data-newlist="wishlist">Wish list</button></div>
  ${[...lists.values()].sort((a, b) => b.added - a.added).map(l => { const ids = inside(l); return `<button class="row" data-list="${l.id}"><span><strong>${esc(l.name)}</strong><br>${esc([LISTS[l.kind], l.start && nice(dayTime(l.start)) + (l.end && l.end !== l.start ? " to " + nice(dayTime(l.end)) : ""), count(ids.length + l.items.length, "thing")].filter(Boolean).join(", "))}</span><span class="mini-row">${ids.slice(0, 3).map(id => pic(pieces.get(id))).join("")}</span></button>`; }).join("")}
  <h2 class="sec">What you wore</h2>${log.slice(0, more).map(w => { const l = looks.get(w.lookID); return `<article class="day">${l?.photos.length ? lookPic(l) : pic(pieces.get(w.pieces[0]))}<div><h3>${esc(nice(w.date))}</h3><strong>${esc(w.name)}</strong><p>${w.pieces.map(id => esc(pieces.get(id)?.name || "Removed piece")).join(", ")}</p>
  <div class="bar"><button class="chip" data-rate="${w.id}|again" aria-pressed="${w.verdict === "again"}">Wear again</button><button class="chip" data-rate="${w.id}|change" aria-pressed="${w.verdict === "change"}">Change something</button><button class="chip" data-unwear="${w.id}">Remove</button></div>
  <input class="note" data-note="${w.id}" maxlength="500" placeholder="Add a note" aria-label="Note for ${esc(nice(w.date))}" value="${esc(w.note)}"></div></article>`; }).join("") || "<p>Tap Wear this on a look and it shows up here.</p>"}${log.length > more ? '<button class="btn" data-do="older">Show older</button>' : ""}</div>`;
}
const again = () => { const top = $(".page")?.scrollTop; if (nav.tab === "plan") { drawPlan(); $(".page").scrollTop = top; } };
/** Every piece on a list, including the pieces of its looks. */
const inside = l => [...new Set([...l.pieces, ...l.looks.flatMap(id => looks.get(id)?.pieces || [])])].filter(id => pieces.has(id));

taps.month = n => { month = new Date(month.getFullYear(), month.getMonth() + Number(n), 1); again(); };
taps.day = k => {
  const today = dayKey(Date.now()), worn = [...wears.values()].filter(w => dayKey(w.date) === k), plan = plans.get(k), l = looks.get(plan?.lookID), past = k < today;
  sheet(`${head(nice(dayTime(k)), past ? "" : plan ? "Planned" : "Nothing planned")}
  ${worn.map(w => `<p>You wore <strong>${esc(w.name)}</strong>.</p>`).join("")}${l ? `<div class="grid big">${lookCard(l, `look="${l.id}"`)}</div>${plan.note ? `<p>${esc(plan.note)}</p>` : ""}` : ""}
  ${k >= today ? `<label>What's happening?<input id="d-note" maxlength="500" value="${esc(plan?.note)}" placeholder="Dinner downtown"></label><button class="btn go" id="d-plan">${plan ? "Change the look" : "Plan a look"}</button>` : ""}
  ${k <= today ? '<button class="btn dark" id="d-worn">Log what I wore</button>' : ""}${plan ? '<button class="btn" id="d-clear">Clear the plan</button>' : ""}`);
  if ($("#d-plan")) $("#d-plan").onclick = () => { const note = $("#d-note").value; chooser({ title: "Which look?", kind: "looks", many: false, done: async id => { if (await put({ plans: [{ id: k, lookID: id, note }] })) { shut(); again(); toast(`Planned for ${nice(dayTime(k))}.`); } } }); };
  if (plan) $("#d-note")?.addEventListener("change", e => put({ plans: [{ ...plans.get(k), note: e.target.value }] }));
  if ($("#d-worn")) $("#d-worn").onclick = () => chooser({ title: "What did you wear?", kind: "looks", many: false, done: async id => { const x = looks.get(id); if (await put({ wears: [{ id: newID(), date: k === today ? Date.now() : dayTime(k), lookID: id, name: x.name, pieces: k === today ? wearing(x, day.swaps[id]) : x.pieces, verdict: "", note: "" }] })) { shut(); again(); toast("Logged."); } } });
  if (plan) $("#d-clear").onclick = () => removeWithUndo("plans", plan, "Plan cleared.", () => { shut(); again(); });
};
/** Asks which day to wear a look. */
export function dayPicker(id) {
  const l = looks.get(id); sheet(`${head(`Plan ${l.name}`)}<label>Day<input type="date" id="d-day" min="${dayKey(Date.now())}" value="${dayKey(Date.now() + 86400000)}"></label><label>What's happening?<input id="d-note" maxlength="500" placeholder="Optional"></label><button class="btn go" id="d-save">Plan it</button>`);
  $("#d-save").onclick = async () => { const k = $("#d-day").value; if (!k) return toast("Pick a day."); const was = plans.get(k); if (await put({ plans: [{ id: k, lookID: id, note: $("#d-note").value }] })) { shut(); toast(`Planned for ${nice(dayTime(k))}.`, was ? "Undo" : "", () => put({ plans: [was] })); } };
}

taps.newlist = kind => editList({ id: newID(), name: "", kind, start: "", end: "", pieces: [], looks: [], packed: [], items: [], notes: "", added: Date.now() }, true);
taps.list = id => openList(id);
function editList(l, isNew) {
  sheet(`${head(isNew ? `New ${LISTS[l.kind].toLowerCase()}` : "Edit list")}<label>Name<input id="l-name" maxlength="80" value="${esc(l.name)}" placeholder="${{ packing: "Weekend in LA", capsule: "Stage clothes", wishlist: "Things to find" }[l.kind]}"></label>
  ${l.kind === "packing" ? `<div class="two"><label>From<input id="l-start" type="date" value="${l.start}"></label><label>To<input id="l-end" type="date" value="${l.end}"></label></div>` : ""}<label>${l.kind === "wishlist" ? "Things to buy" : "Anything else"}, one per line<textarea id="l-items" rows="4">${esc(l.items.join("\n"))}</textarea></label><label>Notes<textarea id="l-notes" rows="2" maxlength="1000">${esc(l.notes)}</textarea></label>
  <button class="btn go" id="l-save">Save</button>${isNew ? "" : '<button class="btn" id="l-delete">Delete list</button>'}`);
  $("#l-save").onclick = async () => { const name = $("#l-name").value.trim(); if (!name) return toast("Give it a name."); const next = { ...l, name, start: $("#l-start")?.value || "", end: $("#l-end")?.value || "", items: $("#l-items").value.split("\n"), notes: $("#l-notes").value }; if (await put({ lists: [next] })) { again(); openList(l.id); } };
  if (!isNew) $("#l-delete").onclick = () => removeWithUndo("lists", l, "List deleted.", () => { shut(); again(); });
}
function openList(id) {
  const l = lists.get(id), ids = inside(l), pack = l.kind === "packing", extra = l.items.map((t, i) => pack ? `<label class="check"><input type="checkbox" data-item="${i}" ${l.packed.includes("item-" + i) ? "checked" : ""}>${esc(t)}</label>` : `<li>${esc(t)}</li>`);
  sheet(`${head(l.name, pack ? `${l.packed.length} of ${ids.length + l.items.length} packed. Tap a piece once it's packed.` : LISTS[l.kind])}${l.notes ? `<p>${esc(l.notes)}</p>` : ""}
  <div class="bar"><button class="btn" id="l-looks">Add looks</button><button class="btn" id="l-pieces">Add pieces</button><button class="btn" id="l-edit">Edit</button></div>
  ${l.looks.length ? `<h3>Looks</h3><div class="grid">${l.looks.filter(x => looks.has(x)).map(x => lookCard(looks.get(x), `look="${x}"`)).join("")}</div>` : ""}${ids.length ? `<h3>Pieces</h3><div class="grid">${ids.map(x => card(pieces.get(x), pack ? `pack="${id}|${x}"` : `piece="${x}"`, pack ? l.packed.includes(x) : undefined)).join("")}</div>` : ""}${extra.length ? pack ? `<h3>Also bring</h3>${extra.join("")}` : `<ul class="steps">${extra.join("")}</ul>` : ""}`);
  $("#l-edit").onclick = () => editList(l, false);
  $("#l-looks").onclick = () => chooser({ title: "Add looks", kind: "looks", chosen: l.looks, done: async x => { if (await put({ lists: [{ ...l, looks: x }] })) { again(); openList(id); } } });
  $("#l-pieces").onclick = () => chooser({ title: "Add pieces", kind: "pieces", chosen: l.pieces, done: async x => { if (await put({ lists: [{ ...l, pieces: x }] })) { again(); openList(id); } } });
  $("#dlg").querySelectorAll("[data-item]").forEach(b => b.onchange = () => pack && toggle(id, "item-" + b.dataset.item));
}
const toggle = async (id, x) => { const l = lists.get(id), packed = l.packed.includes(x) ? l.packed.filter(y => y !== x) : [...l.packed, x], top = $("#dlg").scrollTop; if (await put({ lists: [{ ...l, packed }] })) { openList(id); $("#dlg").scrollTop = top; } };
taps.pack = v => toggle(...v.split("|"));

actions.older = () => { more += 50; again(); };
taps.rate = async v => { const [id, r] = v.split("|"), w = wears.get(id); if (await put({ wears: [{ ...w, verdict: w.verdict === r ? "" : r }] })) again(); };
taps.unwear = id => removeWithUndo("wears", wears.get(id), "Removed.", again);
document.addEventListener("change", e => { const id = e.target.dataset.note; if (id) put({ wears: [{ ...wears.get(id), note: e.target.value }] }); });
