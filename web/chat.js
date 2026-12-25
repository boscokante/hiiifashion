// The Ask screen: talk to Claude and it changes the closet.
import { describe, run } from "./commands.js";
import { newID, KINDS } from "./closet.js";
import * as store from "./storage.js";
import { shrink, cutOut, turn } from "./photos.js";
import { data, pieces, looks, $, view, esc, recall, put, toast, day, setSwaps, nav, card, lookCard, actions, taps } from "./ui.js";

const told = []; // things to tell Claude with the next message
let chat, busy = false, log = [], files = [], shots = {}, turns = {};
const setup = () => { const s = recall("hf-ai", {}); return { key: s.key || "", model: s.model || "claude-opus-5-6", web: s.web !== false }; };
const TRY = ["What should I wear today?", "Make three new looks for a warm studio day", "What haven't I worn in a while?", "Pack me for a three day trip"];

export function drawChat() {
  if (!setup().key) {
    view.innerHTML = `<div class="start"><h2>Tell your closet what to do.</h2><p>Ask for an outfit, add clothes from photos, put things in the wash or pack for a trip.</p>
    <ol class="steps"><li>Claude Max, Ultra and Team plans include monthly API credits. <a href="https://claude.ai/settings/billing" target="_blank" rel="noopener">Claim them on claude.ai</a>. On other plans you can buy credits.</li><li><a href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noopener">Make an API key</a> and set a spending limit you're happy with.</li><li>Paste the key into Settings here.</li></ol>
    <button class="btn go" data-do="settings">Open Settings</button><p>The key stays on this device. What you type, the photos you attach and your closet list go to Anthropic to answer you.</p></div>`;
    return;
  }
  view.innerHTML = `<div class="page chat" id="log" aria-live="polite"></div><form class="say" id="say"><div id="s-files" class="mini-row"></div><div class="line"><label class="round pick" aria-label="Attach photos">+<input type="file" id="s-add" accept="image/*" multiple></label><textarea id="s-text" rows="1" placeholder="Ask or tell me something" aria-label="Message"></textarea><button class="btn go" id="s-go"></button></div></form>`;
  $("#s-add").onchange = async e => { const some = [...e.target.files]; e.target.value = ""; for (const f of some.slice(0, 10 - files.length)) { try { const blob = await shrink(f); files.push({ blob, url: URL.createObjectURL(blob) }); } catch (x) { toast(x.message); } } drawFiles(); };
  const box = $("#s-text"); box.oninput = () => { box.style.height = "auto"; box.style.height = Math.min(140, box.scrollHeight) + "px"; };
  box.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover:hover)").matches) { e.preventDefault(); $("#say").requestSubmit(); } };
  $("#say").onsubmit = e => { e.preventDefault(); if (busy) return chat?.stop(); const text = box.value.trim(); if (text || files.length) { box.value = ""; box.oninput(); say(text); } };
  drawFiles(); drawLog();
}
const drawFiles = () => { if ($("#s-files")) $("#s-files").innerHTML = files.map((f, i) => `<button type="button" data-unfile="${i}" aria-label="Remove photo ${i + 1}"><img src="${f.url}" alt=""></button>`).join(""); };
taps.unfile = i => { files.splice(i, 1); drawFiles(); };
taps.try = text => say(text);
actions.newchat = () => { if (busy) chat?.stop(); chat = null; told.length = 0; log = []; shots = {}; turns = {}; drawChat(); };

function drawLog() {
  const el = $("#log"); if (!el) return;
  $("#s-go").textContent = busy ? "Stop" : "Send";
  el.innerHTML = log.length ? log.map(m => m.me !== undefined ? `<div class="me">${m.pics.map(u => `<img src="${u}" alt="Your photo">`).join("")}${m.me ? `<p>${esc(m.me)}</p>` : ""}</div>` : `<div class="ai ${m.error ? "err" : ""}">${m.text ? `<p>${esc(m.text)}</p>` : ""}${m.links?.length ? `<p class="hint">${m.links.map(([u, t]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`).join(", ")}</p>` : ""}
    ${m.show ? `<div class="grid">${m.show.looks.filter(x => looks.has(x)).map(x => lookCard(looks.get(x), `look="${x}"`)).join("")}${m.show.pieces.filter(x => pieces.has(x)).map(x => card(pieces.get(x), `piece="${x}"`)).join("")}</div>` : ""}${m.did?.length ? `<ul class="did">${m.did.map(d => `<li>${esc(d)}</li>`).join("")}</ul>${turns[m.id] ? `<button class="btn" data-undo="${m.id}">Undo</button>` : ""}` : ""}</div>`).join("") + (busy ? '<div class="ai"><p class="dots" role="status">Working on it</p></div>' : '<button class="plain" data-do="newchat">Start a new chat</button>')
    : `<div class="ai"><p>What do you need?</p></div>${TRY.map(t => `<button class="chip" data-try="${esc(t)}">${esc(t)}</button>`).join("")}`;
  el.scrollTop = el.scrollHeight;
}

// Claude can ask for several changes at once. They run one by one so none overwrites another.
let line = Promise.resolve();
const inLine = work => { const job = line.then(work); line = job.catch(() => {}); return job; };
/** Runs one tool for Claude, saving the change and remembering how to undo it. */
async function act(m, name, input) {
  const photos = shots;
  const out = run(name, input, { data, swaps: day.swaps, photos: Object.fromEntries(Object.keys(photos).map(n => [n, `${name === "save_look" ? "l" : "p"}-${newID()}-${n}`])) });
  if (out.show) { m.show = { looks: [...new Set([...(m.show?.looks || []), ...out.show.looks])], pieces: [...new Set([...(m.show?.pieces || []), ...out.show.pieces])] }; drawLog(); return out.result; }
  if (!out.put && !out.remove && !out.swaps) return out.result;
  const back = turns[m.id] ||= { records: new Map(), swaps: day.swaps }, add = [];
  if ("photo" in input) {
    const whole = photos[input.photo], id = name === "save_look" ? out.put.looks[0].photos[0] : out.put.pieces[0].photo;
    let blob = whole; if (name === "save_piece") { try { blob = await cutOut(whole) || whole; } catch {} }
    add.push([id, out.turn ? await turn(blob, out.turn.by) : blob]);
  } else if (out.turn) { const old = store.photo(out.turn.from); if (!old) throw new Error("That photo isn't on this device."); add.push([out.turn.to, await turn(old, out.turn.by)]); }
  for (const k of KINDS) for (const r of out.put?.[k] || []) if (!back.records.has(`${k}:${r.id}`)) back.records.set(`${k}:${r.id}`, data[k].get(r.id) || null);
  for (const [k, id] of out.remove || []) if (!back.records.has(`${k}:${id}`)) back.records.set(`${k}:${id}`, data[k].get(id) || null);
  if (out.put || out.remove) await store.put({ ...out.put, photos: add, remove: out.remove });
  if (out.swaps) setSwaps(out.swaps);
  (m.did ||= []).push(out.result.replace(/ Its id is .*$/, "")); drawLog();
  return out.result;
}
taps.undo = async id => {
  const t = turns[id], records = {}, remove = [];
  for (const [key, was] of t.records) { const at = key.indexOf(":"), k = key.slice(0, at), x = key.slice(at + 1); if (was) (records[k] ||= []).push(was); else if (data[k].has(x)) remove.push([k, x]); }
  if (!await put({ ...records, remove })) return;
  setSwaps(t.swaps); delete turns[id]; log.find(m => m.id === id).did = ["Undone."]; told.push("The person tapped Undo on your last changes, so they are no longer in the closet."); drawLog();
};

async function say(text) {
  if (busy) return;
  busy = true; const mine = files; files = []; drawFiles();
  log.push({ me: text, pics: mine.map(f => f.url) }); const m = { id: newID() }; log.push(m); drawLog();
  try {
    const { startChat, image } = await import("./ai.js");
    chat ||= await startChat(setup(), { describe: () => describe(data, day.swaps), run: (name, input) => inLine(() => act(m0(), name, input)), photo: id => jpeg(pieces.get(id)?.photo || looks.get(id)?.photos[0]) });
    const content = [];
    for (const f of mine) { const n = Object.keys(shots).length + 1; shots[n] = f.blob; content.push({ type: "text", text: `Attached photo ${n}:` }, image((await store.toDataURL(await shrink(f.blob, 1024, .8))).split(",")[1])); }
    if (told.length) content.push({ type: "text", text: `[App note: ${told.splice(0).join(" ")}]` });
    content.push({ type: "text", text: text || "Add these to my closet." });
    await chat.send(content, (t, links) => { const at = m0(); at.text = at.text ? `${at.text}\n\n${t}` : t; at.links = links; drawLog(); });
  } catch (e) { if (m.did?.length) told.push(`Your last reply was cut off, but these changes were saved: ${m.did.join(" ")}`); const why = chat ? chat.explain(e) : e.message; log.push({ id: newID(), error: true, text: why }); }
  busy = false; drawLog();
}
const m0 = () => log.findLast(m => m.id && !m.error);
const jpeg = async id => { const b = id && store.photo(id); return b && (await store.toDataURL(await shrink(b, 768, .8))).split(",")[1]; };
/** New settings start a new conversation. */
export const resetChat = () => { chat = null; };
