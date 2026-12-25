// Styling each other: sharing a closet, proposing looks for someone else, and accepting or rejecting what they send.
import { clean, usedPhotos, newID, CATEGORIES } from "./closet.js";
import { shared, changes, accept } from "./proposals.js";
import * as store from "./storage.js";
import { ask, token, setToken, getPhoto, putPhoto, each } from "./server.js";
import { watch, draftBoard } from "./board.js";
import { data, pieces, looks, $, view, dlg, esc, count, nice, money, recall, remember, put, toast, removeWithUndo, shut, sheet, head, pic, give, nav, taps, actions, styling } from "./ui.js";

const fail = e => toast(e.message), busy = async (b, work) => { b.disabled = true; try { await work(); } catch (e) { fail(e); } if (b.isConnected) b.disabled = false; };

// ---------- Signing in
function linkSheet() {
  sheet(`${head("Sign in", "Paste your invite link here.")}<label>Invite link<input id="i-link" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://"></label><button class="btn go" id="i-use">Sign in</button><p class="hint">Each link works once. If yours was already used, ask for a new one.</p>`);
  $("#i-use").onclick = e => { const link = $("#i-link").value.trim().split("#join=").pop(); if (!link) return toast("Paste the link first."); busy(e.target, async () => { shut(); await openInvite(link); }); };
}
actions.uselink = linkSheet;
/** Asks for the email, then the code sent to it. Runs `then` once they're in. */
export async function signIn(then = () => nav.go("people"), email = "") {
  const { mail } = await ask("status").catch(() => ({ mail: false }));
  if (!mail) return linkSheet();
  sheet(`${head("Sign in", "We'll email you a code. There's no password.")}<label>Email<input id="i-email" type="email" autocomplete="email" inputmode="email" value="${esc(email)}"></label><div id="i-more" hidden><label>Code from the email<input id="i-code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label></div><button class="btn go" id="i-go">Email me a code</button><button class="btn" data-do="uselink">I have an invite link</button><p class="hint">Accounts start with an invite for now.</p>`);
  let sent = false;
  $("#i-go").onclick = e => busy(e.target, async () => {
    const to = $("#i-email").value.trim();
    if (!sent) { await ask("code", { email: to }); sent = true; if (!$("#i-more")) return; $("#i-more").hidden = false; $("#i-email").readOnly = true; $("#i-go").textContent = "Sign in"; $("#i-code").focus(); return; }
    setToken((await ask("enter", { email: to, code: $("#i-code").value })).token); shut(); await then();
  });
}
/** Runs when an invite link is opened. */
export async function openInvite(link) {
  try {
    const r = await ask("join", { link });
    if (r.signIn) return signIn(() => openInvite(link), r.signIn);
    if (r.token) setToken(r.token);
    history.replaceState(null, "", location.pathname);
    if (r.closet) location.href = `./?for=${r.closet}`; else { nav.go("people"); toast("You're signed in."); }
  } catch (e) { history.replaceState(null, "", location.pathname + location.search); sheet(`${head("That link didn't work", e.message)}<button class="btn go" data-do="shut">Close</button>`); }
}

// ---------- Your people
let me = null;
export async function drawPeople() {
  if (!token()) { view.innerHTML = `<div class="page people"><h2>Style each other</h2><p>Invite a stylist, family or friends into your closet. They put looks together from your clothes, add things they find online, and send them to you. You accept or reject each one.</p><p>They never see prices, notes, or what you wore and planned.</p><button class="btn go" data-do="signin">Sign in</button></div>`; return; }
  if (!me) view.innerHTML = '<div class="page"><p>Getting your people</p></div>';
  try { me = await ask("me"); } catch (e) { if (nav.tab === "people") view.innerHTML = `<div class="page people"><p>${esc(e.message)}</p><button class="btn" data-go="people">Try again</button></div>`; if (!token()) me = null; return; }
  if (nav.tab !== "people") return;
  const s = me.sharing, person = (p, note, attr, label) => `<div class="row"><span><strong>${esc(p.name)}</strong>${note ? `<br>${esc(note)}` : ""}</span><button class="btn" data-${attr}="${esc(p.id)}">${label}</button></div>`;
  view.innerHTML = `<div class="page people"><h2 class="sec">Who can style you</h2>${s ? `<div>${me.people.map(p => person(p, p.email, "unfriend", "Remove")).join("")}${me.waiting.map(p => person(p, "Invited, not joined yet", "reinvite", "New link")).join("") || (me.people.length ? "" : "<p>Nobody yet.</p>")}</div>` : "<p>Nobody. Your closet isn't shared.</p>"}
  <button class="btn go" data-do="invite">Invite someone</button>${s ? `<button class="btn" data-do="sharing">What they can see</button>` : ""}<button class="btn" data-go="review">Looks proposed to you</button>
  <h2 class="sec">Who you style</h2><div>${me.styling.map(c => person(c, "", "style", "Open closet")).join("") || "<p>When someone invites you, their closet shows up here.</p>"}</div>
  <h2 class="sec">Your account</h2><label>Your name<input id="m-name" maxlength="40" value="${esc(me.name)}"></label><p class="hint">${esc(me.email)}</p><button class="btn" data-do="signout">Sign out</button></div>`;
  $("#m-name").onchange = e => ask("name", { name: e.target.value }).then(() => toast("Saved."), fail);
}
const redraw = () => nav.tab === "people" ? drawPeople() : undefined;
actions.signin = () => signIn(); actions.people = () => { shut(); nav.go("people"); };
actions.signout = async () => { await ask("leave").catch(() => {}); setToken(""); me = null; remember("hf-share", null); inbox = []; badge(); nav.go("people"); };
actions.sharing = () => {
  const on = me?.sharing, mine = recall("hf-share", {});
  sheet(`${head("What they can see", "Your pieces and looks. Never prices, notes, or what you wore and planned.")}<label class="check"><input type="checkbox" id="s-self" ${mine.selfies === false ? "" : "checked"}>Photos of me</label><label class="check"><input type="checkbox" id="s-ai" ${on?.selfies ? "checked" : ""}>They can use my photos to make AI pictures of me in new looks. I'm 18 or older.</label>
  <button class="btn go" id="s-save">${on ? "Save" : "Share my closet"}</button>${on ? '<button class="plain" id="s-stop">Stop sharing and delete the shared copy</button>' : ""}`);
  $("#s-self").onchange = e => { if (!e.target.checked) $("#s-ai").checked = false; }; $("#s-ai").onchange = e => { if (e.target.checked) $("#s-self").checked = true; };
  return new Promise(ok => {
    $("#s-save").onclick = e => busy(e.target, async () => { remember("hf-share", { on: true, selfies: $("#s-self").checked, ai: $("#s-ai").checked }); e.target.textContent = "Sharing your closet"; await pushNow(true); me = await ask("me"); if (dlg.open) shut(); redraw(); ok(true); });
    if (on) $("#s-stop").onclick = e => busy(e.target, async () => { if (e.target.dataset.sure === undefined) { e.target.dataset.sure = ""; e.target.textContent = "Tap again to stop. Everyone loses access and unanswered looks are deleted."; return; } await ask("unshare"); remember("hf-share", null); inbox = []; badge(); shut(); redraw(); toast("Your closet isn't shared any more."); });
  });
};
async function inviteSheet(name = "", email = "") {
  if (!me) me = await ask("me"); if (!me.sharing) await actions.sharing();
  sheet(`${head("Invite someone", "They can see your closet and send you looks. Only you can change it.")}<label>Name<input id="v-name" maxlength="40" value="${esc(name)}"></label><label>Email<input id="v-email" type="email" inputmode="email" autocapitalize="off" value="${esc(email)}"></label><button class="btn go" id="v-make">Make the invite</button><p class="hint">Send the link only to them. It signs in the first person who opens it, works once, and runs out in 14 days.</p>`);
  $("#v-make").onclick = e => busy(e.target, async () => {
    const who = $("#v-name").value.trim(), { link } = await ask("invite", { name: who, email: $("#v-email").value }), url = `${location.origin}${location.pathname}#join=${link}`;
    if (!$("#v-make")) return;
    // Phones only allow sharing straight from a tap, so making and sending are two taps.
    const b = $("#v-make"), send = b.cloneNode(); send.textContent = "Send the link"; b.replaceWith(send); send.disabled = false;
    send.insertAdjacentHTML("afterend", `<label>Or copy it<input readonly id="v-link" value="${esc(url)}"></label>`); $("#v-link").onfocus = x => x.target.select();
    send.onclick = async () => { const text = `${who ? who + ", style" : "Style"} me in HiiiFASHION. This link is just for you:`; try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast("Copied. Paste it in a message."); } } catch (x) { if (x.name !== "AbortError") toast("Copy the link below instead."); } };
    redraw();
  });
}
actions.invite = () => inviteSheet().catch(fail);
taps.reinvite = id => { const p = me.waiting.find(x => x.id === id); inviteSheet(p.name, p.email).catch(fail); };
taps.unfriend = (id, b) => { const p = me.people.find(x => x.id === id); if (b.dataset.sure === undefined) { b.dataset.sure = ""; b.textContent = "Tap to confirm"; return; } busy(b, async () => { await ask("remove", { person: id }); toast(`${p.name} can't see your closet any more.`); redraw(); }); };
taps.style = id => { location.href = `./?for=${id}`; };

// ---------- Keeping the shared copy fresh
let timer, last = "", pushing = null;
async function pushNow(force) {
  const s = recall("hf-share", null); if (!s?.on || !token() || styling) return;
  if (pushing) await pushing.catch(() => {});
  const copy = shared(store.lists(), s), text = JSON.stringify([copy, s]); if (text === last && !force) return;
  pushing = (async () => { const id = me?.id || (me = await ask("me")).id, { missing } = await ask("share", { data: copy, selfies: !!s.ai && s.selfies !== false }); await each(missing.filter(store.photo), p => putPhoto(id, p, store.photo(p))); last = text; })();
  try { await pushing; } finally { pushing = null; }
}

// ---------- What people proposed to you
let inbox = [];
const badge = () => { const b = $("#news"); if (!b || styling) return; const names = [...new Set(inbox.map(p => p.from))]; b.hidden = !inbox.length || nav.tab === "review"; b.textContent = inbox.length ? `${count(inbox.length, "new idea")} from ${names.length > 2 ? `${names.length} people` : names.join(" and ")}. Take a look` : ""; b.dataset.go = "review"; };
const seen = new Map();
async function photoOf(id) { if (store.photo(id)) return store.photoURL(id); if (!seen.has(id)) seen.set(id, URL.createObjectURL(await getPhoto(me.id, id))); return seen.get(id); }
async function check() {
  if (!token() || styling || !recall("hf-share", null)?.on) return;
  me ||= await ask("me"); const { all } = await ask("inbox");
  inbox = all.map(p => ({ ...p, look: clean("looks", p.look), pieces: (Array.isArray(p.pieces) ? p.pieces : []).map(x => clean("pieces", x)).filter(Boolean) })).filter(p => p.look || p.pieces.length); badge();
}
export async function drawReview() {
  view.innerHTML = '<div class="page"><p>Looking for new ideas</p></div>';
  try { await check(); } catch (e) { if (nav.tab === "review") view.innerHTML = `<div class="page"><p>${esc(e.message)}</p><button class="btn" data-go="review">Try again</button></div>`; return; }
  if (nav.tab !== "review") return;
  const drawn = inbox.map(p => {
    const l = p.look, fresh = new Map(p.pieces.map(x => [x.id, x])), was = l && looks.get(l.id);
    return `<article class="idea" id="idea-${esc(p.id)}"><h2>${esc(l?.name || p.pieces[0].name)}</h2><p>${esc(p.from)} ${was ? "changed this look" : l ? "put this together" : "found this for you"}${p.note ? `: “${esc(p.note)}”` : "."}</p>
    ${l ? `<div class="shots">${l.photos.map(x => `<img data-photo="${esc(x)}" alt="${esc(l.name)}">${aiNote(x)}`).join("")}<div class="collage" data-idea="${esc(p.id)}"></div></div>` : ""}
    ${p.pieces.map(x => `<div class="row"><img data-photo="${esc(x.photo)}" alt="${esc(x.name)}"><span><strong>${esc(x.name)}</strong><br>${esc(["You don't own this yet", x.brand, x.price ? money(x.price) : ""].filter(Boolean).join(", "))}${x.link ? `<br><a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">See it at ${esc(new URL(x.link).hostname.replace(/^www\./, ""))}</a>` : ""}</span></div>`).join("")}
    ${l ? `<p class="hint">${esc(l.pieces.map(id => (fresh.get(id) || pieces.get(id))?.name || "A piece you removed").join(", "))}</p>` : ""}
    <input data-reply maxlength="500" placeholder="Say something back (optional)" aria-label="Reply to ${esc(p.from)}"><div class="bar"><button class="btn go" data-answer="${esc(p.id)}|1">Accept</button><button class="btn" data-answer="${esc(p.id)}|">Not for me</button></div></article>`;
  });
  view.innerHTML = `<div class="page">${drawn.join("") || '<h2 class="sec">Nothing new</h2><p>When someone you invited sends you a look or a piece, it shows up here.</p><button class="btn go" data-go="people">Invite someone</button>'}</div>`;
  for (const im of view.querySelectorAll("[data-photo]")) im.dataset.photo ? photoOf(im.dataset.photo).then(u => im.src = u, () => im.remove()) : im.remove();
  for (const p of inbox) if (p.look) { const fresh = new Map(p.pieces.map(x => [x.id, x])); const el = view.querySelector(`[data-idea="${CSS.escape(p.id)}"]`); draftBoard(el, p.look, id => fresh.get(id) || pieces.get(id), async id => store.photo(id) || getPhoto(me.id, id)).catch(() => el?.remove()); }
}
taps.answer = (v, b) => busy(b, async () => {
  const [id, yes] = v.split("|"), p = inbox.find(x => x.id === id), el = document.getElementById("idea-" + id), reply = el.querySelector("[data-reply]").value;
  if (yes) {
    const made = accept(p, data), need = [...usedPhotos({ pieces: made.pieces, looks: made.looks })].filter(x => !store.photo(x)), photos = [];
    await each(need, async x => photos.push([x, await getPhoto(me.id, x)])); if (!await put({ ...made, photos })) return;
  }
  await ask("decide", { id, accept: !!yes, reply }); inbox = inbox.filter(x => x !== p); badge(); el.remove(); if (!inbox.length && nav.tab === "review") drawReview();
  const toBuy = yes ? p.pieces.filter(x => pieces.get(x.id)?.wanted).length : 0;
  toast(yes ? `Added to your closet.${toBuy ? ` ${count(toBuy, "piece")} marked to buy.` : ""}` : `${p.from} will see that it's not for you.`, yes && p.look ? "See it" : "", () => nav.go("today", p.look.id));
});

// ---------- Styling someone else: their closet opens as a separate copy, and anything you change becomes a proposal
export let guest = null; let isNew = false;
export async function openGuest() {
  const key = "hf-base-" + styling; guest = { name: "them", base: { pieces: [], looks: [] }, sent: [], ...recall(key, {}) };
  let r; try { r = await ask("closet", { closet: styling }); } catch (e) { if (!token()) { await signIn(() => location.reload()); return; } toast(e.message); if (e.status === 403) { await store.eraseAll(); remember(key, null); location.href = "./"; } return; }
  isNew = !recall(key, null);
  const was = guest.base, base = { pieces: (r.data.pieces || []).map(p => clean("pieces", p)).filter(Boolean), looks: (r.data.looks || []).map(l => clean("looks", l)).filter(Boolean) };
  const before = store.lists(), gone = k => new Set(was[k].map(x => x.id).filter(id => !base[k].some(b => b.id === id))), lost = { pieces: gone("pieces"), looks: gone("looks") };
  // Their pieces always win. For looks, whoever changed it last wins, so your ideas stay until they answer.
  const join = (k, newer) => { const all = new Map(before[k].filter(x => !lost[k].has(x.id)).map(x => [x.id, x])); for (const b of base[k]) if (!newer || !(all.get(b.id)?.updated > b.updated)) all.set(b.id, b); return [...all.values()]; };
  const merged = { ...before, gone: [], pieces: join("pieces"), looks: join("looks", true) }, need = [...usedPhotos(merged)].filter(id => !store.photo(id)), got = [];
  if (need.length > 8) toast(`Getting ${r.name}'s closet ready`);
  await each(need, async id => { try { got.push([id, await getPhoto(styling, id)]); } catch { /* shown as missing */ } }, 8);
  await store.replace(merged, got, before);
  guest = { name: r.name, selfies: r.selfies, base, sent: r.sent }; remember(key, guest); document.title = `Styling ${r.name}`;
}
/** Greets a stylist the first time they open someone's closet. */
export function welcome() { if (isNew) sheet(`${head("Welcome to HiiiFASHION", `You're styling ${guest.name}.`)}<p>Swipe through ${esc(guest.name)}'s looks, put new ones together, or add something you found online. Nothing changes in their closet until they accept it.</p><button class="btn go" data-do="shut">Look around</button><button class="btn" data-do="make">Make a look</button>`); }
const drafts = () => changes(store.lists(), guest.base);
export const guestNews = () => { const b = $("#news"); if (!styling || !guest || !b) return; const n = drafts().filter(d => !sentOf(d)).length; b.hidden = nav.tab === "drafts"; b.dataset.go = "drafts"; b.textContent = n ? `Styling ${guest.name}. ${count(n, "idea")} to send` : `You're styling ${guest.name}`; };
const idOf = d => d.look?.id || d.pieces[0].id, sentOf = d => guest.sent.find(s => s.target === idOf(d) && (s.status !== "rejected") && Date.parse(s.created) >= Math.max(d.look?.updated || 0, ...d.pieces.map(p => p.updated)));
export function drawDrafts() {
  const all = drafts(), left = guest.sent.filter(s => s.status === "accepted" || !all.some(d => idOf(d) === s.target));
  view.innerHTML = `<div class="page"><h2 class="sec">Ideas for ${esc(guest.name)}</h2>${all.map(d => {
    const id = idOf(d), s = sentOf(d), no = !s && guest.sent.find(x => x.target === id && x.status === "rejected"), l = d.look, p = d.pieces[0];
    return `<article class="day">${l ? l.photos.length ? `<img src="${esc(store.photoURL(l.photos[0]))}" alt="">` : `<span class="mini">${l.pieces.slice(0, 4).map(x => pic(pieces.get(x))).join("")}</span>` : pic(p)}<div><h3>${esc(l?.name || p.name)}</h3><p>${esc(s ? s.status === "accepted" ? "Accepted" : "Sent. Waiting for an answer." : no ? `Not for them.${no.reply ? ` “${no.reply}”` : ""}` : d.pieces.length && l ? `With ${count(d.pieces.length, "new piece")}` : l ? "Not sent yet" : "A single piece. Not sent yet")}</p>
    ${s ? s.status === "pending" ? `<div class="bar"><button class="btn" data-back="${s.id}">Take it back</button></div>` : "" : `<input class="note" maxlength="500" placeholder="Add a note" aria-label="Note about ${esc(l?.name || p.name)}"><div class="bar"><button class="btn go" data-propose="${esc(id)}">${no ? "Send again" : "Send"}</button><button class="btn" data-discard="${esc(id)}">Discard</button></div>`}</div></article>`;
  }).join("") || `<p>Make a look from ${esc(guest.name)}'s clothes, or add something you found. It waits here until you send it.</p>`}
  <div class="bar"><button class="btn dark" data-do="make">Make a look</button><button class="btn" data-do="add">Add a piece</button></div>
  ${left.length ? `<h2 class="sec">Answered</h2>${left.map(s => `<div class="row"><span><strong>${esc(looks.get(s.target)?.name || pieces.get(s.target)?.name || "An idea")}</strong>${s.reply ? `<br>“${esc(s.reply)}”` : ""}</span><span>${{ accepted: "Accepted", rejected: "Not for them", pending: "Waiting" }[s.status]}</span></div>`).join("")}` : ""}
  <button class="btn" data-do="gohome">Go to my own closet</button></div>`;
}
const reload = async () => { guest.sent = (await ask("closet", { closet: styling })).sent; if (nav.tab === "drafts") drawDrafts(); guestNews(); };
taps.propose = (id, b) => busy(b, async () => {
  const d = drafts().find(x => idOf(x) === id); if (!d) return; const note = b.closest("article").querySelector(".note").value, send = () => ask("propose", { closet: styling, look: d.look, pieces: d.pieces, note });
  b.textContent = "Sending"; const r = await send().catch(e => { b.textContent = "Send"; throw e; });
  if (r.missing) { await each(r.missing.filter(store.photo), x => putPhoto(styling, x, store.photo(x))); if ((await send()).missing) throw new Error("A photo is missing. Open the look and check its photos."); }
  await reload(); toast(`Sent to ${guest.name}.`);
});
taps.back = (id, b) => busy(b, async () => { await ask("withdraw", { id }); await reload(); });
taps.discard = id => { const d = drafts().find(x => idOf(x) === id), old = d.look && guest.base.looks.find(l => l.id === id), kind = d.look ? "looks" : "pieces", now = data[kind].get(id); if (old) return put({ looks: [old] }).then(() => { toast("Back to how it was.", "Undo", () => put({ looks: [now] }).then(drawDrafts)); drawDrafts(); guestNews(); }); removeWithUndo(kind, now, "Discarded.", () => { drawDrafts(); guestNews(); }); };
actions.gohome = () => { location.href = "./"; };

// ---------- Things found online
/** Reads a shop page. Gives { name, brand, price, link, blob }. */
export async function product(url) { const r = await ask("product", { url }); return { ...r, link: url, blob: r.picture ? store.toBlob(r.picture) : null }; }
export const signedIn = () => !!token();
const aiNote = id => /^ai-/.test(id) ? '<span class="ai">AI picture</span>' : "";

/** Starts whatever this device needs: the guest copy, or keeping the shared copy fresh. */
export function startSharing() {
  if (styling) { store.onChange(() => guestNews()); return; }
  const look = () => check().catch(() => {}), send = () => pushNow().catch(() => {});
  store.onChange(() => { clearTimeout(timer); timer = setTimeout(send, 5000); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { look(); send(); } }); addEventListener("online", send); look(); setTimeout(send, 4000);
}
export { badge };
