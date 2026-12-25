// The calendar, packing lists, capsules, wish lists and what was worn.
import { LISTS, BAGS, newID, dayKey, dayTime, wearing, packing, inside as insideList } from "./closet.js";
import { data, pieces, looks, wears, plans, lists, $, view, esc, count, nice, put, toast, removeWithUndo, shut, sheet, head, options, pic, card, lookCard, lookPic, chooser, nav, taps, actions, day } from "./ui.js";

let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1), more = 20;
export function drawPlan() {
  const y = month.getFullYear(), m = month.getMonth(), days = new Date(y, m + 1, 0).getDate(), today = dayKey(Date.now()), worn = new Map([...wears.values()].map(w => [dayKey(w.date), w]));
  const cells = Array.from({ length: days }, (_, i) => { const k = dayKey(new Date(y, m, i + 1, 12)), l = looks.get(worn.get(k)?.lookID || plans.get(k)?.lookID); return `<button data-day="${k}" class="${k === today ? "now" : ""} ${worn.has(k) ? "worn" : plans.has(k) ? "plan" : ""}" aria-label="${esc(nice(dayTime(k)))}${l ? ", " + esc(l.name) : ""}"><i>${i + 1}</i>${l ? lookPic(l) : ""}</button>`; });
  const log = [...wears.values()].sort((a, b) => b.date - a.date);
  view.innerHTML = `<div class="page"><div class="month"><button class="x" data-month="-1" aria-label="Month before">‹</button><h2>${month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><button class="x" data-month="1" aria-label="Next month">›</button></div>
  <div class="cal"><b>S</b><b>M</b><b>T</b><b>W</b><b>T</b><b>F</b><b>S</b>${"<span></span>".repeat(month.getDay())}${cells.join("")}</div><p class="hint">Purple is planned. Green is worn. Tap a day to change it.</p>
  <button class="btn" data-go="people">Style each other</button><h2 class="sec">Trips and collections</h2><div class="bar"><button class="btn go" data-newlist="packing">New trip</button><button class="btn" data-newlist="capsule">Collection</button><button class="btn" data-newlist="wishlist">Wish list</button></div>
  ${[...lists.values()].sort((a, b) => b.added - a.added).map(l => { const ids = inside(l); return `<button class="row" data-list="${l.id}"><span><strong>${esc(l.name)}</strong><br>${esc([LISTS[l.kind], l.start && nice(dayTime(l.start)) + (l.end && l.end !== l.start ? " to " + nice(dayTime(l.end)) : ""), count(ids.length + l.items.length, "thing")].filter(Boolean).join(", "))}</span><span class="mini-row">${ids.slice(0, 3).map(id => pic(pieces.get(id))).join("")}</span></button>`; }).join("")}
  <h2 class="sec">What you wore</h2>${log.slice(0, more).map(w => { const l = looks.get(w.lookID); return `<article class="day">${l?.photos.length ? lookPic(l) : pic(pieces.get(w.pieces[0]))}<div><h3>${esc(nice(w.date))}</h3><strong>${esc(w.name)}</strong><p>${w.pieces.map(id => esc(pieces.get(id)?.name || "Removed piece")).join(", ")}</p>
  <div class="bar"><button class="chip" data-rate="${w.id}|again" aria-pressed="${w.verdict === "again"}">Wear again</button><button class="chip" data-rate="${w.id}|change" aria-pressed="${w.verdict === "change"}">Change something</button><button class="chip" data-unwear="${w.id}">Remove</button></div>
  <input class="note" data-note="${w.id}" maxlength="500" placeholder="Add a note" aria-label="Note for ${esc(nice(w.date))}" value="${esc(w.note)}"></div></article>`; }).join("") || "<p>Tap Wear this on a look and it shows up here.</p>"}${log.length > more ? '<button class="btn" data-do="older">Show older</button>' : ""}</div>`;
}
const again = () => { const top = $(".page")?.scrollTop; if (nav.tab === "plan") { drawPlan(); $(".page").scrollTop = top; } };
const inside = l => insideList(l, data);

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

taps.newlist = v => { const [kind, look] = v.split("|"); newList(kind, look ? [look] : []); };
const newList = (kind, some) => editList({ id: newID(), name: "", kind, start: "", end: "", pieces: [], looks: some, packed: [], items: [], notes: "", added: Date.now() }, true);
taps.list = id => openList(id);
function editList(l, isNew) {
  sheet(`${head(isNew ? `New ${LISTS[l.kind].toLowerCase()}` : `Edit ${LISTS[l.kind].toLowerCase()}`)}<label>Name<input id="l-name" maxlength="80" value="${esc(l.name)}" placeholder="${{ packing: "Weekend in LA", capsule: "Stage clothes", wishlist: "Things to find" }[l.kind]}"></label>
  ${l.kind === "packing" ? `<div class="two"><label>From<input id="l-start" type="date" value="${l.start}"></label><label>To<input id="l-end" type="date" value="${l.end}"></label></div><label>Luggage<select id="l-bag">${options(Object.fromEntries(Object.entries(BAGS).map(([k, v]) => [k, v[0]])), l.bag || "carryon")}</select></label>` : ""}<label>${l.kind === "wishlist" ? "Things to buy" : "Anything else"}, one per line<textarea id="l-items" rows="4">${esc(l.items.join("\n"))}</textarea></label><label>Notes<textarea id="l-notes" rows="2" maxlength="1000">${esc(l.notes)}</textarea></label>
  <button class="btn go" id="l-save">Save</button>${isNew ? "" : '<button class="btn" id="l-delete">Delete ${LISTS[l.kind].toLowerCase()}</button>'}`);
  $("#l-save").onclick = async () => { const name = $("#l-name").value.trim(); if (!name) return toast("Give it a name."); const next = { ...l, name, start: $("#l-start")?.value || "", end: $("#l-end")?.value || "", ...($("#l-bag") && { bag: $("#l-bag").value }), items: $("#l-items").value.split("\n"), notes: $("#l-notes").value }; if (await put({ lists: [next] })) { again(); openList(l.id); } };
  if (!isNew) $("#l-delete").onclick = () => removeWithUndo("lists", l, "Deleted.", () => { shut(); again(); });
}
/** What a trip needs: how full the bag is, what could stay home, and a day for each look. */
function tripNotes(l) {
  const p = packing(l, data), name = x => esc(pieces.get(x)?.name || "that piece"), days = tripDays(l), free = days.filter(k => !plans.has(k)).length, idle = l.looks.filter(x => looks.has(x) && ![...plans.values()].some(q => q.lookID === x && days.includes(q.id))).length;
  if (!inside(l).length) return "<p>Add the looks you want to wear and this works out what to pack.</p>";
  return `<div class="full-bar"><p><strong>${p.fits ? "It should fit." : "This may not fit."}</strong> About ${p.liters} of ${p.room} liters in your ${BAGS[l.bag || "carryon"][0].toLowerCase()}.</p><i class="${p.fits ? "" : "over"}" style="width:${Math.min(100, p.liters / p.room * 100)}%"></i></div>
  <p class="hint">A rough guess.${p.worn.length ? ` It counts on you wearing ${p.worn.map(name).join(", ")} on the way.` : ""}${!p.fits && p.smallest ? ` ${BAGS[p.smallest][0]} would hold it.` : ""}</p>
  ${p.ideas.length ? `<h3>Pack lighter</h3>${p.ideas.slice(0, 3).map(x => `<div class="row"><span>Wear <strong>${name(x.instead)}</strong> with ${esc(looks.get(x.look).name)} and leave <strong>${name(x.piece)}</strong> home. Saves about ${x.saves} liters.</span><button class="btn" data-skip="${l.id}|${x.piece}">Leave it</button></div>`).join("")}` : ""}
  ${l.skip?.length ? `<h3>Staying home</h3><div class="wrap">${l.skip.filter(x => pieces.has(x)).map(x => `<button class="chip" data-skip="${l.id}|${x}">Bring ${name(x)}</button>`).join("")}</div>` : ""}
  ${days.length ? `<p>${count(days.length, "day")}, ${count(l.looks.length, "look")}.${l.looks.length < days.length ? ` ${days.length - l.looks.length} more would give you one a day.` : ""}</p>${free && idle ? `<button class="btn dark" data-spread="${l.id}">Give each look a day</button>` : ""}` : ""}`;
}
const tripDays = l => { const out = []; if (l.start) for (let t = dayTime(l.start), end = dayTime(l.end || l.start); t <= end && out.length < 60; ) { out.push(dayKey(t)); const d = new Date(t); d.setDate(d.getDate() + 1); t = d.getTime(); } return out; };
taps.skip = async v => { const [id, x] = v.split("|"), l = lists.get(id), skip = l.skip?.includes(x) ? l.skip.filter(y => y !== x) : [...(l.skip || []), x]; if (await put({ lists: [{ ...l, skip }] })) { again(); openList(id); } };
taps.spread = async id => {
  const l = lists.get(id), today = dayKey(Date.now()), days = tripDays(l).filter(k => k >= today && !plans.has(k)), todo = l.looks.filter(x => looks.has(x) && ![...plans.values()].some(q => q.lookID === x && tripDays(l).includes(q.id))), made = days.slice(0, todo.length).map((k, i) => ({ id: k, lookID: todo[i], note: l.name }));
  if (!made.length) return toast("Those days are already planned or in the past.");
  if (await put({ plans: made })) { again(); openList(id); toast(`${count(made.length, "look")} on the calendar.`, "Undo", async () => { if (await put({ remove: made.map(p => ["plans", p.id]) })) { again(); openList(id); } }); }
};
/** Adds a look to a trip or collection, or takes it out. */
export function collectSheet(id) {
  const all = [...lists.values()].filter(l => l.kind !== "wishlist").sort((a, b) => b.added - a.added);
  sheet(`${head("Trips and collections", looks.get(id).name)}<div>${all.map(l => `<button class="row" data-gather="${l.id}|${id}" aria-pressed="${l.looks.includes(id)}"><span><strong>${esc(l.name)}</strong><br>${LISTS[l.kind]}, ${count(l.looks.length, "look")}</span><span class="chip" aria-hidden="true">${l.looks.includes(id) ? "Added" : "Add"}</span></button>`).join("") || "<p>Group looks for a trip, a season or a stage set.</p>"}</div><div class="bar"><button class="btn go" data-newlist="packing|${id}">New trip</button><button class="btn" data-newlist="capsule|${id}">New collection</button></div>`);
}
taps.gather = async v => { const [list, id] = v.split("|"), l = lists.get(list); if (await put({ lists: [{ ...l, looks: l.looks.includes(id) ? l.looks.filter(x => x !== id) : [...l.looks, id] }] })) { again(); collectSheet(id); } };
function openList(id) {
  const l = lists.get(id), ids = inside(l), pack = l.kind === "packing", extra = l.items.map((t, i) => pack ? `<label class="check"><input type="checkbox" data-item="${i}" ${l.packed.includes("item-" + i) ? "checked" : ""}>${esc(t)}</label>` : `<li>${esc(t)}</li>`);
  sheet(`${head(l.name, pack ? `${l.packed.filter(x => ids.includes(x) || l.items[x.slice(5)]).length} of ${ids.length + l.items.length} packed. Tap a piece once it's packed.` : LISTS[l.kind])}${l.notes ? `<p>${esc(l.notes)}</p>` : ""}${pack ? tripNotes(l) : ""}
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
