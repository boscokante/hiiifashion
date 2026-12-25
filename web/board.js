// Boards: a look's pieces as a collage you arrange yourself.
import { autoBoard, restack, byWearOrder } from "./closet.js";
import * as store from "./storage.js";
import { pieces, looks, $, esc, count, day, put, toast, shut, sheet, head, chooser, taps } from "./ui.js";

// ---------- Cutouts. Photos are kept on white, so the white around a piece is cleared here to let pieces overlap.
const cuts = new Map();
/** The photo with its white surroundings cleared and trimmed: { url, ratio, solid(x, y) }. Small things such as chains also lose the white inside them. */
export function cutout(id, holes = false, load = store.photo) {
  const key = id + holes;
  if (!cuts.has(key)) cuts.set(key, make(id, holes, load).catch(() => null).then(c => { if (!c) cuts.delete(key); return c; }));
  return cuts.get(key);
}
async function make(id, holes, load) {
  const blob = await load(id); if (!blob) return null;
  const im = await createImageBitmap(blob), k = Math.min(1, 800 / Math.max(im.width, im.height)), W = Math.max(1, Math.round(im.width * k)), H = Math.max(1, Math.round(im.height * k));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, W, H); im.close?.();
  const px = g.getImageData(0, 0, W, H), d = px.data, n = W * H, white = new Uint8Array(n), out = new Uint8Array(n), todo = new Int32Array(n);
  for (let i = 0; i < n; i++) white[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 247 ? 1 : 0;
  const spread = (from, mark) => { let a = 0, b = 0; for (const i of from) if (white[i] && !out[i]) { out[i] = mark; todo[b++] = i; } while (a < b) { const i = todo[a++], x = i % W; for (const j of [x && i - 1, x < W - 1 && i + 1, i - W, i + W]) if (j !== false && j >= 0 && j < n && white[j] && !out[j]) { out[j] = mark; todo[b++] = j; } } return b; };
  const edge = []; for (let x = 0; x < W; x++) edge.push(x, n - 1 - x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
  spread(edge, 1);
  if (holes) for (let i = 0; i < n; i++) if (white[i] && !out[i]) { const size = spread([i], 2); if (size < n / 250) for (let j = 0; j < size; j++) out[todo[j]] = 3; }
  // Peel off the pale edge a photo has where the piece met the white.
  for (let pass = 0; pass < 3; pass++) {
    const peel = [];
    for (let i = 0; i < n; i++) { if (out[i] === 1 || out[i] === 2 || Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < 205) continue; const x = i % W; if ([x && i - 1, x < W - 1 && i + 1, i - W, i + W].some(j => j !== false && (out[j] === 1 || out[j] === 2))) peel.push(i); }
    for (const i of peel) out[i] = 1;
  }
  let l = W, r = -1, t = H, b = -1;
  for (let i = 0; i < n; i++) {
    const x = i % W, y = (i - x) / W;
    if (out[i] === 1 || out[i] === 2) { d[i * 4 + 3] = 0; continue; }
    // Soften the rim, where the white shows through.
    const near = [x && i - 1, x < W - 1 && i + 1, y && i - W, y < H - 1 && i + W].filter(j => j !== false && j !== 0 && (out[j] === 1 || out[j] === 2)).length;
    if (near) d[i * 4 + 3] = near > 1 ? 70 : 130;
    if (near < 3) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  }
  if (r < l) { l = t = 0; r = W - 1; b = H - 1; }
  g.putImageData(px, 0, 0);
  const w = r - l + 1, h = b - t + 1, e = document.createElement("canvas"); e.width = w; e.height = h; e.getContext("2d").drawImage(c, -l, -t);
  const png = await new Promise(ok => e.toBlob(ok, "image/png")); if (!png) return null;
  // A tiny copy says which spots are clothing, so a tap goes through the empty corners.
  const s = document.createElement("canvas"); s.width = s.height = 48; const sg = s.getContext("2d"); sg.drawImage(e, 0, 0, 48, 48); const a = sg.getImageData(0, 0, 48, 48).data;
  return { url: URL.createObjectURL(png), ratio: h / w, solid: (x, y) => x >= 0 && y >= 0 && x < 1 && y < 1 && a[(Math.floor(y * 48) * 48 + Math.floor(x * 48)) * 4 + 3] > 40 };
}

const own = { piece: id => pieces.get(id), photo: store.photo };
const cutOf = (i, from) => { const p = from.piece(i.show || i.id); return i.photo ? cutout(i.id, false, from.photo) : cutout(p?.photo, p?.category === "extras", from.photo); };
/** Loads the cutouts and gives every item on a look's board. Pieces the board doesn't have yet get a tidy spot. */
async function layout(l, swaps = {}, saved = l.board || [], from = own) {
  const all = [...saved.filter(i => i.photo ? from !== own || store.photo(i.id) : l.pieces.includes(i.id)), ...l.pieces.filter(id => !saved.some(i => i.id === id)).map(id => ({ id, isNew: true }))].map(i => ({ ...i, ...(!i.photo && { show: swaps[i.id] || i.id }) })).filter(i => i.photo || from.piece(i.show));
  await Promise.all(all.map(async i => { i.cut = await cutOf(i, from) || { url: "", ratio: 1, solid: () => true }; }));
  const spots = new Map(autoBoard(all.filter(i => !i.photo).map(i => ({ id: i.id, category: from.piece(i.show).category, ratio: i.cut.ratio }))).map(s => [s.id, s]));
  return all.map(({ isNew, ...i }) => isNew ? { ...i, ...spots.get(i.id) } : i);
}
const nameOf = i => i.photo ? "Photo of you" : pieces.get(i.show || i.id)?.name || "Piece";
const place = i => `left:${i.x / 10}%;top:${i.y / 10}%;width:${i.w / 10}%;transform:translate(-50%,-50%) rotate(${i.r || 0}deg)`;
/** Fills in the saved boards inside an element once they come into view. */
const seen = new IntersectionObserver(all => all.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); fill(e.target); } }), { rootMargin: "50%" });
export const watch = el => el.querySelectorAll("[data-board]").forEach(b => seen.observe(b));
async function fill(b) {
  const l = looks.get(b.dataset.board); if (!l) return;
  fillWith(b, await layout(l, day.swaps[l.id]), own);
}
const fillWith = (b, items, from) => { b.innerHTML = items.map(i => `<img src="${esc(i.cut.url)}" alt="${esc(i.photo ? "Photo" : from.piece(i.show)?.name || "Piece")}" style="${place(i)}">`).join(""); };
/** Draws the board of a look that isn't in this closet yet. `piece` and `photo` say where to find its parts. */
export async function draftBoard(el, l, piece, photo) { const from = { piece, photo }; fillWith(el, await layout(l, {}, l.board || [], from), from); }
/** A saved board as a picture to share. */
export async function boardPhoto(l, wide = 1080) {
  const items = await layout(l, day.swaps[l.id]), c = document.createElement("canvas"); c.width = wide; c.height = wide * 4 / 3;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  for (const i of items) { if (!i.cut.url) continue; const im = new Image(); im.src = i.cut.url; await im.decode(); const w = i.w / 1000 * wide, h = w * i.cut.ratio; g.save(); g.translate(i.x / 1000 * wide, i.y / 1000 * c.height); g.rotate((i.r || 0) * Math.PI / 180); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); }
  return new Promise(ok => c.toBlob(ok, "image/jpeg", .9));
}

// ---------- The editor
const box = $("#board");
box.addEventListener("close", () => document.body.append($("#toast")));
let items = [], on = null, past = [], look = null, after = () => {}, fingers = new Map(), move = null;
const picked = () => items.find(i => i.id === on), copy = () => ({ items: items.map(i => ({ ...i })), pieces: [...look.pieces] });
const keep = () => { past.push(copy()); if (past.length > 60) past.shift(); };

export async function editBoard(id, done = () => {}, draft) {
  look = { ...looks.get(id) }; after = done; on = null; past = []; fingers.clear(); move = null;
  if (draft) { ({ items, past } = draft); look.pieces = draft.pieces; }
  box.innerHTML = `<div class="b-top"><button class="x" data-b="close" aria-label="Close">×</button><h2>${esc(look.name)}</h2><button class="x" data-b="undo" aria-label="Undo" disabled><svg viewBox="0 0 24 24"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/></svg></button><button class="btn go" data-b="save" disabled>Save</button></div><div class="b-fit"><div class="collage" id="stage"></div></div><p class="hint" id="b-tip"></p><div class="b-tools" id="b-tools"></div>`;
  if (!box.open) { box.showModal(); document.activeElement?.blur(); }
  if (!draft) { $("#b-tip").textContent = "Cutting out your pieces"; items = []; const got = await layout(look); if (look?.id !== id || !box.open) return; items = got; }
  draw();
}
function draw() {
  $("#stage").innerHTML = items.map(i => `<div class="item" data-item-id="${esc(i.id)}" tabindex="0" role="button" aria-label="${esc(nameOf(i))}" style="${place(i)}"><img src="${esc(i.cut.url)}" alt="" draggable="false"></div>`).join("") + '<div class="ring" hidden><i data-grip></i></div>';
  tools(); ring();
}
function tools() {
  const i = picked(), b = (what, label) => `<button class="btn" data-b="${what}">${label}</button>`;
  $("#b-tip").textContent = i ? nameOf(i) : "Drag to move. Pinch to resize or turn.";
  $("#b-tools").innerHTML = i ? b("up", "Forward") + b("down", "Backward") + b("remove", "Take out") + b("small", "Smaller") + b("big", "Bigger") + b("turn", "Turn") : b("add", "Pieces") + b("me", "Selfie") + b("tidy", "Tidy up");
  undoable(); $("#board [data-b=save]").disabled = !items.length;
}
const undoable = () => { $("#board [data-b=undo]").disabled = !past.length; };
const elOf = i => [...$("#stage").children].find(e => e.dataset.itemId === i.id);
function ring() {
  const i = picked(), r = $("#stage .ring"); r.hidden = !i; if (!i) return;
  r.style.cssText = place(i) + `;aspect-ratio:1/${i.cut.ratio}`;
}
const show = i => { elOf(i).style.cssText = place(i); ring(); undoable(); };
const choose = id => { if (on !== id) { on = id; tools(); ring(); } };
const limit = i => { i.x = Math.min(1000, Math.max(0, i.x)); i.y = Math.min(1000, Math.max(0, i.y)); i.w = Math.min(2000, Math.max(50, i.w)); i.r = ((i.r + 540) % 360) - 180; };

/** Where a point falls inside an item, from 0 to 1 each way. */
function inItem(i, x, y) {
  const s = $("#stage").getBoundingClientRect(), a = -(i.r || 0) * Math.PI / 180, dx = x - s.left - i.x / 1000 * s.width, dy = y - s.top - i.y / 1000 * s.height, w = i.w / 1000 * s.width;
  return [(dx * Math.cos(a) - dy * Math.sin(a)) / w + .5, (dx * Math.sin(a) + dy * Math.cos(a)) / (w * i.cut.ratio) + .5];
}
function under(x, y) {
  const front = [...items].reverse(), touch = i => { const [u, v] = inItem(i, x, y); return u >= 0 && v >= 0 && u <= 1 && v <= 1; };
  return front.find(i => i.cut.solid(...inItem(i, x, y))) || front.filter(touch).sort((a, b) => a.w * a.w * a.cut.ratio - b.w * b.w * b.cut.ratio)[0];
}
const span = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }; };
/** Starts measuring again from where the fingers are now, such as when a second one lands. */
function begin(grip) {
  const i = picked(); if (!i || !fingers.size) return move = null;
  const p = fingers.size > 1 ? span() : { ...[...fingers.values()][0] };
  move = { kind: fingers.size > 1 ? "pinch" : grip ? "grip" : "drag", from: p, was: { ...i }, before: move?.before || copy(), changed: move?.changed || false };
}
box.addEventListener("pointerdown", e => {
  const s = e.target.closest(".b-fit"); if (!s || fingers.size > 1 || !items.length) return;
  e.preventDefault(); s.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const grip = "grip" in e.target.dataset;
  if (fingers.size === 1 && !grip) choose(under(e.clientX, e.clientY)?.id || null);
  begin(grip);
});
box.addEventListener("pointermove", e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const i = picked(); if (!i || !move) return;
  const s = $("#stage").getBoundingClientRect(), { from, was, kind } = move, p = kind === "pinch" ? span() : fingers.get(e.pointerId);
  if (!move.changed) { if (kind !== "pinch" && Math.hypot(p.x - from.x, p.y - from.y) < 4) return; move.changed = true; past.push(move.before); }
  if (kind === "grip") { const cx = s.left + was.x / 1000 * s.width, cy = s.top + was.y / 1000 * s.height; i.w = was.w * Math.hypot(p.x - cx, p.y - cy) / Math.max(12, Math.hypot(from.x - cx, from.y - cy)); }
  else {
    i.x = was.x + (p.x - from.x) / s.width * 1000; i.y = was.y + (p.y - from.y) / s.height * 1000;
    if (kind === "pinch") { i.w = was.w * p.far / from.far; i.r = was.r + p.angle - from.angle; if (Math.abs(((i.r + 540) % 360) - 180) < 6) i.r = 0; }
  }
  limit(i); show(i);
});
// Safari would zoom the page as well.
for (const t of ["gesturestart", "gesturechange", "touchmove"]) box.addEventListener(t, e => { if (e.target.closest(".b-fit") && e.cancelable) e.preventDefault(); }, { passive: false });
const lift = e => { if (!fingers.delete(e.pointerId)) return; if (fingers.size) begin(); else move = null; };
box.addEventListener("pointerup", lift); box.addEventListener("pointercancel", lift);
box.addEventListener("focusin", e => { const id = e.target.dataset?.itemId; if (id && !fingers.size) choose(id); });
box.addEventListener("keydown", e => {
  const i = picked(), step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (!i || !step) return;
  e.preventDefault(); e.stopPropagation(); keep(); i.x += step[0]; i.y += step[1]; limit(i); show(i);
});
box.addEventListener("cancel", e => { e.preventDefault(); work.close(); });

const overlap = (a, b) => { const r = i => { const t = (i.r || 0) * Math.PI / 180, w = i.w, h = i.w * i.cut.ratio, W = Math.abs(w * Math.cos(t)) + Math.abs(h * Math.sin(t)), H = Math.abs(w * Math.sin(t)) + Math.abs(h * Math.cos(t)); return [i.x - W / 2, i.x + W / 2, i.y * 4 / 3 - H / 2, i.y * 4 / 3 + H / 2]; }, [a1, a2, a3, a4] = r(a), [b1, b2, b3, b4] = r(b); return a1 < b2 && b1 < a2 && a3 < b4 && b3 < a4; };
const change = f => { const i = picked(); if (!i) return; keep(); f(i); limit(i); show(i); };
const stack = by => { keep(); items = restack(items, items.findIndex(i => i.id === on), by, overlap); draw(); };
const work = {
  up: () => stack(1), down: () => stack(-1), big: () => change(i => i.w *= 1.12), small: () => change(i => i.w /= 1.12), turn: () => change(i => i.r = Math.round((i.r + 15) / 15) * 15),
  undo: () => { const b = past.pop(); if (b) { items = b.items; look.pieces = b.pieces; on = null; draw(); } },
  remove: () => {
    const i = picked(); if (!i.photo && look.pieces.length < 3) return toast("A look needs at least two pieces.");
    keep(); items = items.filter(x => x !== i); look.pieces = look.pieces.filter(x => x !== i.id); on = null; draw();
  },
  tidy: async () => { keep(); const photos = items.filter(i => i.photo), l = look, next = await layout(look, {}, photos); if (l === look) { items = next; draw(); } },
  add: () => chooser({ title: "Pieces in this look", kind: "pieces", chosen: look.pieces, done: async ids => {
    if (ids.length < 2) return toast("Pick at least two pieces.");
    shut(); keep(); const l = look; l.pieces = ids; const next = await layout(l, {}, items); if (l === look) { items = next; draw(); }
  } }),
  me: () => {
    const all = [...new Set([...look.photos, ...[...looks.values()].sort((a, b) => b.added - a.added).flatMap(l => l.photos)])];
    if (!all.length) return toast("Add a photo of you to a look first.");
    sheet(`${head("Photo of you", "Your photos from every look.")}<div class="grid">${all.map(id => `<button class="card look" data-face="${esc(id)}"><img src="${esc(store.photoURL(id))}" alt="Photo of you" loading="lazy"></button>`).join("")}</div>`);
    taps.face = async id => { shut(); if (items.some(i => i.id === id)) return choose(id); const l = look, cut = await cutout(id); if (l !== look || !cut) return; keep(); items.push({ id, photo: true, x: 500, y: 500, w: Math.round(Math.min(900, 850 * 4 / 3 / cut.ratio)), r: 0, cut }); on = id; draw(); };
  },
  save: async () => {
    const now = looks.get(look.id); if (!now) { box.close(); return toast("That look was deleted."); }
    const board = items.map(({ id, photo, x, y, w, r }) => ({ id, ...(photo && { photo }), x, y, w, r }));
    if (await put({ looks: [{ ...now, pieces: [...look.pieces].sort(byWearOrder(pieces)), board }] })) { const id = look.id; box.close(); after(id); toast("Board saved."); }
  },
  close: () => { const id = look.id, draft = { items, past, pieces: look.pieces }, done = after; box.close(); if (past.length) toast("Changes not saved.", "Go back", () => editBoard(id, done, draft)); },
};
box.addEventListener("click", e => { const b = e.target.closest("[data-b]"); if (b && !b.disabled) work[b.dataset.b](); });
