// Closet rules with no screen or storage code, so they can be tested on their own.
export const CATEGORIES = { tops: "Tops", layers: "Layers", bottoms: "Bottoms", shoes: "Shoes", extras: "Extras" };
export const WEATHER = { warm: "Warm", mild: "Mild", cold: "Cold" };
export const OCCASIONS = { casual: "Casual", dressedUp: "Dressed up" };
export const WEAR_ORDER = ["extras", "layers", "tops", "bottoms", "shoes"];

export const available = p => !!p && !p.inWash && !p.retired;
export const wearing = (look, swaps = {}) => look.pieces.map(id => swaps[id] || id);
export const missing = (look, pieces, swaps) => wearing(look, swaps).filter(id => !available(pieces.get(id)));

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

const ID = /^[\w.-]{1,80}$/, PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** Checks a backup file and keeps only what the app understands. Throws if it isn't one of ours. */
export function readBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error("That file isn't a HiiiFashion closet."); }
  if (d?.app !== "hiiifashion" || !Array.isArray(d.pieces) || !Array.isArray(d.looks)) throw new Error("That file isn't a HiiiFashion closet.");
  if (d.version > 1) throw new Error("That closet was saved by a newer version. Update the app first.");
  const str = (v, n = 80) => typeof v === "string" ? v.slice(0, n) : "", ids = v => (Array.isArray(v) ? v : []).filter(x => typeof x === "string" && ID.test(x));
  const good = list => (Array.isArray(list) ? list : []).filter(x => x && typeof x.id === "string" && ID.test(x.id));
  const photos = Object.entries(d.photos || {}).filter(([k, v]) => ID.test(k) && typeof v === "string" && PHOTO.test(v));
  const has = new Set(photos.map(p => p[0])), num = v => Number.isFinite(v) ? v : 0;
  return {
    photos,
    pieces: good(d.pieces).map((p, i) => ({ id: p.id, name: str(p.name) || "Unnamed piece", category: Object.hasOwn(CATEGORIES, p.category) ? p.category : "extras", photo: has.has(p.photo) ? p.photo : "", inWash: !!p.inWash, retired: !!p.retired, added: num(p.added) || i })),
    looks: good(d.looks).map((l, i) => ({ id: l.id, name: str(l.name) || "Unnamed look", photos: ids(l.photos).filter(x => has.has(x)), pieces: [...new Set(ids(l.pieces))], weather: Object.hasOwn(WEATHER, l.weather) ? l.weather : "mild", occasion: Object.hasOwn(OCCASIONS, l.occasion) ? l.occasion : "casual", favorite: !!l.favorite, lovedBy: (Array.isArray(l.lovedBy) ? l.lovedBy : []).map(x => str(x, 40)).filter(Boolean), added: num(l.added) || i })),
    wears: good(d.wears).filter(w => Number.isFinite(w.date)).map(w => ({ id: w.id, date: w.date, lookID: str(w.lookID), name: str(w.name), pieces: ids(w.pieces), verdict: ["again", "change"].includes(w.verdict) ? w.verdict : "", note: str(w.note, 500) })),
  };
}
