// Closet rules with no screen or storage code, so the app, the AI chat and the command line all share them.
export const KINDS = ["pieces", "looks", "wears", "plans", "lists", "gone"];
export const CATEGORIES = { tops: "Tops", dresses: "Dresses", layers: "Layers", bottoms: "Bottoms", shoes: "Shoes", extras: "Extras" };
export const WEATHER = { warm: "Warm", mild: "Mild", cold: "Cold" };
export const OCCASIONS = { casual: "Casual", dressedUp: "Dressed up" };
export const LISTS = { packing: "Trip", capsule: "Collection", wishlist: "Wish list" };
/** Bags for a trip and roughly how many liters each one holds. */
export const BAGS = { personal: ["Backpack", 20], carryon: ["Carry-on", 40], both: ["Carry-on and backpack", 60], checked: ["Checked bag", 90] };
const LITERS = { tops: 1.5, dresses: 2.5, layers: 5, bottoms: 2.5, shoes: 6, extras: .5 };
export const WEAR_ORDER = ["extras", "layers", "tops", "dresses", "bottoms", "shoes"];
const DAY = 86400000;

export const newID = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** Noon on that day, so a time zone change never moves it to another date. */
export const dayTime = key => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12).getTime(); };
export const isDay = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && dayKey(dayTime(v)) === v;

export const available = p => !!p && !p.inWash && !p.retired && !p.wanted;
export const wearing = (look, swaps = {}) => look.pieces.map(id => swaps[id] || id);
export const missing = (look, pieces, swaps) => wearing(look, swaps).filter(id => !available(pieces.get(id)));
export const byWearOrder = pieces => (a, b) => WEAR_ORDER.indexOf(pieces.get(a)?.category) - WEAR_ORDER.indexOf(pieces.get(b)?.category);

/** Looks for a filter: least recently worn first, then the ones someone else loves too. */
export function pickLooks({ looks, pieces, wears }, filter, swaps = {}) {
  const last = {};
  for (const w of wears.values()) last[w.lookID] = Math.max(last[w.lookID] || 0, w.date);
  const fits = [...looks.values()].filter(l => (!filter.favorites || l.favorite) && (!filter.weather || l.weather === filter.weather) && (!filter.occasion || l.occasion === filter.occasion));
  const sorted = fits.sort((a, b) => (last[a.id] || 0) - (last[b.id] || 0) || !!b.lovedBy.length - !!a.lovedBy.length || a.added - b.added);
  const isReady = l => !missing(l, pieces, swaps[l.id]).length;
  return { ready: sorted.filter(isReady), waiting: sorted.filter(l => !isReady(l)) };
}

/** Clean pieces in the same category, best matches for the rest of the look first. */
export function alternatives({ looks, pieces }, look, original, swaps = {}) {
  const current = swaps[original] || original, on = new Set(wearing(look, swaps)), category = (pieces.get(original) || pieces.get(current))?.category;
  const score = id => [...looks.values()].filter(l => l.pieces.includes(id))
    .reduce((n, l) => n + (l.favorite ? 2 : 1) * l.pieces.filter(x => x !== current && on.has(x)).length, 0);
  return [...pieces.values()].filter(p => p.category === category && available(p) && !on.has(p.id))
    .map(p => [p, score(p.id)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

// ---------- Boards: each look's pieces as a collage. x and y are the middle of an item and w its width, in thousandths of a 3 by 4 board. Later items are in front.
/** Lays pieces out: tops beside bottoms, dresses and shoes, small things down the side. Takes [{ id, category, ratio }], where ratio is height over width. */
export function autoBoard(all) {
  const side = c => ["bottoms", "dresses", "shoes"].includes(c) ? 1 : c === "extras" ? 2 : 0, wide = [3, 3, 1.5], tall = { bottoms: [5, .72], dresses: [6, .76], shoes: [2, .28], extras: [1, .24] };
  const cols = [0, 1, 2].map(i => all.filter(p => side(p.category) === i)), used = wide.reduce((n, w, i) => n + (cols[i].length ? w : 0), 0), out = [];
  let left = 0;
  cols.forEach((col, i) => {
    if (!col.length) return;
    const cw = wide[i] / used, sum = col.reduce((n, p) => n + (tall[p.category] || [3])[0], 0), high = col.map(p => { const [k, most] = tall[p.category] || [3, .52]; return Math.min(most, k / sum); });
    let top = (1 - high.reduce((a, b) => a + b, 0)) / 2;
    col.forEach((p, j) => { out.push({ id: p.id, x: Math.round((left + cw / 2) * 1000), y: Math.round((top + high[j] / 2) * 1000), w: Math.round(Math.min(cw * .96, high[j] * .96 * 4 / 3 / (p.ratio || 1)) * 1000), r: 0 }); top += high[j]; });
    left += cw;
  });
  return out;
}
/** Moves one item in front of or behind the next item it touches. `touches(a, b)` says whether two items overlap. */
export function restack(items, at, by, touches = () => true) {
  let to = at + by;
  while (items[to] && !touches(items[at], items[to])) to += by;
  if (!items[to]) to = by > 0 ? items.length - 1 : 0;
  const next = [...items]; next.splice(to, 0, next.splice(at, 1)[0]);
  return next;
}

// ---------- Trips
/** Every piece on a list, including the pieces of its looks, minus what stays home. */
export const inside = (l, { pieces, looks }) => [...new Set([...l.pieces, ...l.looks.flatMap(id => looks.get(id)?.pieces || [])])].filter(id => pieces.has(id) && !l.skip?.includes(id));
/** A rough guess at the space a trip needs, and what could stay home. One layer, one bottom and one pair of shoes are worn on the way. */
export function packing(l, data) {
  const all = inside(l, data).map(id => data.pieces.get(id)), size = p => LITERS[p.category], uses = id => l.looks.filter(x => data.looks.get(x)?.pieces.includes(id));
  const worn = ["layers", "bottoms", "shoes"].map(c => all.find(p => p.category === c)).filter(Boolean), liters = Math.round(all.filter(p => !worn.includes(p)).reduce((n, p) => n + size(p), 0));
  const ideas = all.filter(p => ["layers", "dresses", "bottoms", "shoes"].includes(p.category) && !l.pieces.includes(p.id) && uses(p.id).length === 1).map(p => {
    const look = data.looks.get(uses(p.id)[0]), instead = all.filter(q => q !== p && q.category === p.category && !look.pieces.includes(q.id)).sort((a, b) => uses(b.id).length - uses(a.id).length)[0];
    return instead && { piece: p.id, look: look.id, instead: instead.id, saves: size(p) };
  }).filter(Boolean).sort((a, b) => b.saves - a.saves || uses(b.instead).length - uses(a.instead).length);
  const room = BAGS[l.bag || "carryon"][1];
  return { liters, room, fits: liters <= room, worn: worn.map(p => p.id), ideas, smallest: Object.keys(BAGS).find(k => BAGS[k][1] >= liters) || "" };
}

/** Wears, last worn and cost per wear for every piece, plus totals. */
export function stats({ pieces, wears }, now = Date.now()) {
  const rows = new Map([...pieces.values()].map(p => [p.id, { piece: p, wears: 0, last: 0 }]));
  for (const w of wears.values()) for (const id of new Set(w.pieces)) { const r = rows.get(id); if (r) { r.wears++; r.last = Math.max(r.last, w.date); } }
  const all = [...rows.values()]; for (const r of all) r.perWear = r.piece.price > 0 ? r.piece.price / Math.max(1, r.wears) : null;
  const mine = all.filter(r => !r.piece.retired && !r.piece.wanted);
  const recent = mine.filter(r => r.last > now - 90 * DAY);
  return {
    rows, count: mine.length, value: mine.reduce((n, r) => n + (r.piece.price || 0), 0), priced: mine.filter(r => r.piece.price > 0).length, recent: recent.length,
    most: mine.filter(r => r.wears).sort((a, b) => b.wears - a.wears), resting: mine.filter(r => r.last <= now - 90 * DAY).sort((a, b) => a.last - b.last),
    best: mine.filter(r => r.perWear !== null && r.wears).sort((a, b) => a.perWear - b.perWear),
    categories: Object.keys(CATEGORIES).map(c => [c, mine.filter(r => r.piece.category === c).length]),
  };
}

export function toCSV(data) {
  const { rows } = stats(data), cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Name", "Category", "Brand", "Color", "Size", "Price", "Bought", "Wears", "Cost per wear", "Last worn", "Status", "Tags", "Link", "Notes"];
  return [head, ...[...rows.values()].map(({ piece: p, wears, last, perWear }) => [p.name, CATEGORIES[p.category], p.brand, p.color, p.size, p.price || "", p.bought, wears, perWear === null ? "" : perWear.toFixed(2), last ? dayKey(last) : "", p.retired ? "Retired" : p.wanted ? "To buy" : p.inWash ? "In the wash" : "Ready", p.tags.join("; "), p.link, p.notes])]
    .map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

// ---------- Checking records that come from a file, a sync or the AI
const ID = /^[\w.-]{1,80}$/, PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const isID = v => typeof v === "string" && ID.test(v) && !/^\.+$/.test(v);
const str = (v, n = 80) => typeof v === "string" ? v.trim().slice(0, n) : "", num = v => Number.isFinite(v) ? v : 0, day = v => isDay(v) ? v : "";
const ids = v => [...new Set((Array.isArray(v) ? v : []).filter(isID))], texts = (v, n) => [...new Set((Array.isArray(v) ? v : []).map(x => str(x, n)).filter(Boolean))].slice(0, 30);
const within = (v, a, b) => Math.round(Math.min(b, Math.max(a, num(v))));
const board = v => { const seen = new Set(); return (Array.isArray(v) ? v : []).filter(i => i && isID(i.id) && !seen.has(i.id) && seen.add(i.id)).slice(0, 60).map(i => ({ id: i.id, ...(i.photo && { photo: true }), x: within(i.x, 0, 1000), y: within(i.y, 0, 1000), w: within(i.w, 50, 2000), r: within(i.r, -180, 180) })); };
const pick = (all, v, or) => Object.hasOwn(all, v) ? v : or;
export const isLink = v => { try { return ["http:", "https:"].includes(new URL(v).protocol); } catch { return false; } };
const shape = {
  pieces: p => ({ name: str(p.name) || "Unnamed piece", category: pick(CATEGORIES, p.category, "extras"), photo: isID(p.photo) ? p.photo : "", inWash: !!p.inWash, retired: !!p.retired, brand: str(p.brand), color: str(p.color), size: str(p.size, 40), price: Math.max(0, num(p.price)), bought: day(p.bought), link: isLink(p.link) ? str(p.link, 1000) : "", tags: texts(p.tags, 40), notes: str(p.notes, 1000), added: num(p.added), ...(p.wanted && { wanted: true }) }),
  looks: l => ({ name: str(l.name) || "Unnamed look", photos: ids(l.photos), pieces: ids(l.pieces), weather: pick(WEATHER, l.weather, "mild"), occasion: pick(OCCASIONS, l.occasion, "casual"), favorite: !!l.favorite, lovedBy: texts(l.lovedBy, 40), added: num(l.added), ...(l.board?.length && { board: board(l.board) }) }),
  wears: w => Number.isFinite(w.date) && { date: w.date, lookID: isID(w.lookID) ? w.lookID : "", name: str(w.name), pieces: ids(w.pieces), verdict: ["again", "change"].includes(w.verdict) ? w.verdict : "", note: str(w.note, 500) },
  plans: p => isDay(p.id) && isID(p.lookID) && { lookID: p.lookID, note: str(p.note, 500) },
  lists: l => ({ name: str(l.name) || "Unnamed list", kind: pick(LISTS, l.kind, "packing"), start: day(l.start), end: day(l.end), pieces: ids(l.pieces), looks: ids(l.looks), packed: ids(l.packed), items: texts(l.items, 120), notes: str(l.notes, 1000), added: num(l.added), ...(Object.hasOwn(BAGS, l.bag) && { bag: l.bag }), ...(l.skip?.length && { skip: ids(l.skip) }) }),
  gone: () => ({}),
};
/** Keeps only what the app understands. Returns null when a record can't be used. */
export function clean(kind, r) {
  if (!r || typeof r !== "object" || !(kind === "gone" ? /^(pieces|looks|wears|plans|lists):[\w.-]{1,80}$/.test(r.id) : isID(r.id))) return null;
  const good = shape[kind](r);
  return good ? { id: r.id, ...good, updated: num(r.updated) } : null;
}
export const cleanAll = d => Object.fromEntries(KINDS.map(k => [k, (Array.isArray(d?.[k]) ? d[k] : []).map(r => clean(k, r)).filter(Boolean)]));

/** Joins two copies of a closet. The newest change to each record wins, including deletions. */
export function merge(a, b) {
  const out = {}, gone = new Map();
  for (const g of [...a.gone, ...b.gone]) if (!(gone.get(g.id)?.updated >= g.updated)) gone.set(g.id, g);
  for (const k of KINDS) if (k !== "gone") {
    const all = new Map();
    for (const r of [...a[k], ...b[k]]) if (!(all.get(r.id)?.updated >= r.updated)) all.set(r.id, r);
    for (const r of all.values()) { const g = gone.get(`${k}:${r.id}`); if (g) g.updated >= r.updated ? all.delete(r.id) : gone.delete(g.id); }
    out[k] = [...all.values()];
  }
  return { ...out, gone: [...gone.values()] };
}
export const usedPhotos = d => new Set([...d.pieces.map(p => p.photo), ...d.looks.flatMap(l => [...l.photos, ...(l.board || []).filter(i => i.photo).map(i => i.id)])].filter(Boolean));

export function fromBase64(body) {
  const raw = atob(body), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
/** Checks a backup file. Throws if it isn't one of ours. */
export function readBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error("That file isn't a HiiiFASHION closet."); }
  if (d?.app !== "hiiifashion" || !Array.isArray(d.pieces) || !Array.isArray(d.looks)) throw new Error("That file isn't a HiiiFASHION closet.");
  if (d.version > 2) throw new Error("That closet was saved by a newer version. Update the app first.");
  const photos = Object.entries(d.photos || {}).filter(([k, v]) => isID(k) && typeof v === "string" && PHOTO.test(v)), has = new Set(photos.map(p => p[0])), c = cleanAll(d);
  c.pieces.forEach((p, i) => { if (!has.has(p.photo)) p.photo = ""; p.added ||= i; });
  c.looks.forEach((l, i) => { l.photos = l.photos.filter(x => has.has(x)); l.added ||= i; });
  return { ...c, photos };
}
