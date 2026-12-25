// The rules for proposed looks, with no screen or storage code.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), core = l => [l.name, [...l.pieces].sort(), l.photos, l.weather, l.occasion, l.board || null];
/** The copy of a closet that other people see: no prices, notes, purchase dates, wears or plans. */
export function shared({ pieces, looks }, { selfies = true } = {}) {
  const used = new Set(looks.flatMap(l => l.pieces));
  return {
    pieces: pieces.filter(p => !p.retired || used.has(p.id)).map(({ price, notes, bought, link, ...p }) => p),
    looks: looks.map(({ lovedBy, ...l }) => selfies ? l : { ...l, photos: [], ...(l.board && { board: l.board.filter(i => !i.photo) }) }),
  };
}
/** What a stylist made or changed: [{ look, pieces }]. New pieces travel with the looks that use them, and the rest go one by one. */
export function changes({ pieces, looks }, base) {
  const known = new Set(base.pieces.map(p => p.id)), fresh = new Map(pieces.filter(p => !known.has(p.id)).map(p => [p.id, p])), old = new Map(base.looks.map(l => [l.id, l])), used = new Set();
  const out = looks.filter(l => !old.has(l.id) || !same(core(l), core(old.get(l.id)))).sort((a, b) => b.updated - a.updated).map(look => { const mine = look.pieces.filter(id => fresh.has(id)); mine.forEach(id => used.add(id)); return { look, pieces: mine.map(id => fresh.get(id)) }; });
  return [...out, ...[...fresh.values()].filter(p => !used.has(p.id)).map(p => ({ look: null, pieces: [p] }))];
}
/** What accepting saves. New pieces wait as "to buy". */
export function accept({ look, pieces = [], from }, data, now = Date.now()) {
  const made = pieces.filter(p => !data.pieces.has(p.id)).map((p, i) => ({ ...p, wanted: true, inWash: false, retired: false, added: now - i })), have = id => data.pieces.has(id) || made.some(p => p.id === id);
  if (!look) return { pieces: made, looks: [] };
  const old = data.looks.get(look.id), { name, weather, occasion, photos, board } = look, l = { ...(old || { id: look.id, favorite: true, lovedBy: [], added: now }), name, weather, occasion, photos, pieces: look.pieces.filter(have) };
  if (board) l.board = board.filter(i => i.photo || have(i.id)); else delete l.board;
  if (from && !l.lovedBy.includes(from)) l.lovedBy = [...l.lovedBy, from];
  return { pieces: made, looks: [l] };
}
