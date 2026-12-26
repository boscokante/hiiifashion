// Everything the AI can do to a closet. The chat in the app and tools/closet.mjs both run these.
import { CATEGORIES, WEATHER, OCCASIONS, LISTS, BAGS, KINDS, clean, newID, dayKey, dayTime, isDay, isLink, wearing, missing, byWearOrder, stats } from "./closet.js";

const text = d => ({ type: "string", description: d }), list = d => ({ type: "array", items: { type: "string" }, description: d }), bool = d => ({ type: "boolean", description: d }), one = (all, d) => ({ type: "string", enum: Object.keys(all), description: d });
const tool = (name, description, properties = {}, required = []) => ({ name, description, input_schema: { type: "object", properties, required, additionalProperties: false } });
export const TOOLS = [
  tool("list_closet", "Get the current closet again: pieces, looks, plans, lists and recent wears with their ids. Use it when the list you already have may be out of date."),
  tool("save_piece", "Add a piece of clothing, or change one when id is given. When changing, send only the fields that change. A new piece needs a name and category.", {
    id: text("Id of the piece to change. Leave out to add a new one."), name: text("Short everyday name, such as Green cardigan"), category: one(CATEGORIES, "tops covers shirts, blouses and sweaters; dresses covers dresses, jumpsuits and overalls; bottoms covers pants, shorts and skirts; extras covers hats, jewelry, bags, belts, glasses, tights and socks"),
    photo: { type: "integer", description: "Number of an attached photo that shows this piece. The background is removed automatically." },
    turn: { type: "string", enum: ["left", "right", "upside_down"], description: "Turn the piece's photo when it lies sideways or upside down, so tops hang from the shoulders and pants from the waist. left turns it 90 degrees counterclockwise, right 90 degrees clockwise. Works on the attached photo or the one already saved." },
    brand: text("Brand"), color: text("Main color"), size: text("Size"), price: { type: "number", description: "What it cost, as a plain number" }, bought: text("Purchase date, YYYY-MM-DD"), link: text("Product web address"), tags: list("Short tags. Replaces the old tags."), notes: text("Notes"),
  }),
  tool("mark_pieces", "Mark pieces as in the wash or clean, or as retired or back in use.", { ids: list("Piece ids"), in_wash: bool("true for in the wash, false for clean"), retired: bool("true to stop suggesting it, false to bring it back") }, ["ids"]),
  tool("save_look", "Save an outfit, or change one when id is given. When changing, send only the fields that change. A new look needs a name and at least two pieces.", {
    id: text("Id of the look to change. Leave out for a new look."), name: text("Short name"), pieces: list("Piece ids in the outfit"), weather: one(WEATHER, "Weather it suits"), occasion: one(OCCASIONS, "Occasion"), favorite: bool("Show it in favorites"),
    photo: { type: "integer", description: "Number of an attached photo of the person wearing it" },
  }),
  tool("delete_look", "Delete a look. The clothes stay in the closet.", { id: text("Look id") }, ["id"]),
  tool("swap_piece", "Swap one piece of a look for today only. The saved look stays as it is.", { look: text("Look id"), from: text("Id of the piece in the saved look"), to: text("Id of the piece to wear instead. Use the same id as from to undo.") }, ["look", "from", "to"]),
  tool("log_wear", "Record that a look was worn. Only when the person says they wore it or are wearing it.", { look: text("Look id"), date: text("YYYY-MM-DD. Leave out for today."), note: text("Note"), verdict: { type: "string", enum: ["again", "change"], description: "again to wear it again, change to change something" } }, ["look"]),
  tool("plan_look", "Put a look on the calendar for a day. One look per day. Leave out look to clear the day.", { date: text("YYYY-MM-DD"), look: text("Look id"), note: text("What the day is for") }, ["date"]),
  tool("save_list", "Make a trip to pack for (kind packing), a collection of looks (kind capsule) or a wish list, or change one when id is given. When changing, send only the fields that change.", {
    id: text("List id. Leave out for a new list."), name: text("Name"), kind: one(LISTS, "Kind of list"), start: text("First day of a trip, YYYY-MM-DD"), end: text("Last day of a trip, YYYY-MM-DD"), pieces: list("Piece ids"), looks: list("Look ids. Their pieces are packed too."), items: list("Things that aren't in the closet, such as a toothbrush, or things to buy"), notes: text("Notes"), bag: one(BAGS, "Luggage for a trip. both means a carry-on and a backpack."), skip: list("Ids of pieces from the trip's looks that stay home to save space"),
  }),
  tool("delete_list", "Delete a list.", { id: text("List id") }, ["id"]),
  tool("show", "Show looks and pieces with their photos under your reply. Use it whenever you suggest something to wear.", { looks: list("Look ids"), pieces: list("Piece ids") }),
];

const plain = v => String(v).replace(/[\n|]+/g, " ");
/** The closet as text for the AI. */
export function describe(data, swaps = {}, now = Date.now()) {
  const { rows } = stats(data, now), names = l => l.map(id => plain(data.pieces.get(id)?.name || id)).join(", ");
  const piece = ({ piece: p, wears, last }) => [p.id, plain(p.name), p.category, [p.brand, p.color, p.size, p.price && `$${p.price}`, ...p.tags].filter(Boolean).map(plain).join(", "), p.retired ? "GONE" : p.wanted ? "NOT BOUGHT YET" : p.inWash ? "IN THE WASH" : "ready", wears ? `worn ${wears}x, last ${dayKey(last)}` : "no wears logged", plain(p.notes)].filter(Boolean).join(" | ");
  const look = l => [l.id, plain(l.name), `pieces: ${l.pieces.join(", ")}`, l.weather, l.occasion, l.favorite && "favorite", l.lovedBy.length && `loved by ${plain(l.lovedBy.join(", "))}`, l.photos.length && "has photo", Object.keys(swaps[l.id] || {}).length && `today with ${names(wearing(l, swaps[l.id]))}`, missing(l, data.pieces, swaps[l.id]).length && `NOT READY: ${names(missing(l, data.pieces, swaps[l.id]))}`].filter(Boolean).join(" | ");
  const today = dayKey(now), part = (title, lines) => `${title} (${lines.length})\n${lines.join("\n") || "none"}`;
  return [
    part("PIECES: id | name | category | details | status | wears", [...rows.values()].map(piece)), part("LOOKS", [...data.looks.values()].map(look)),
    part("PLANNED", [...data.plans.values()].filter(p => p.id >= today).sort((a, b) => a.id < b.id ? -1 : 1).map(p => `${p.id} | ${p.lookID} | ${plain(p.note)}`)),
    part("LISTS", [...data.lists.values()].map(l => [l.id, plain(l.name), l.kind, l.start && `${l.start} to ${l.end || l.start}`, `pieces: ${l.pieces.join(", ")}`, `looks: ${l.looks.join(", ")}`, l.items.length && `other: ${plain(l.items.join(", "))}`, l.bag && `bag: ${l.bag}`, l.skip?.length && `staying home: ${l.skip.join(", ")}`].filter(Boolean).join(" | "))),
    part("RECENT WEARS", [...data.wears.values()].sort((a, b) => b.date - a.date).slice(0, 20).map(w => [dayKey(w.date), w.lookID, plain(w.name), w.verdict, plain(w.note)].filter(Boolean).join(" | "))),
  ].join("\n\n");
}

/**
 * Runs one command. Changes nothing itself: returns { result, put, remove, swaps, show, turn } for the caller to save.
 * photos maps an attached photo's number to its stored photo id.
 */
export function run(name, input, { data, swaps = {}, photos = {}, now = Date.now() }) {
  const spec = TOOLS.find(t => t.name === name);
  if (!spec) throw new Error(`There is no ${name} command.`);
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("The input must be an object.");
  for (const [k, v] of Object.entries(input)) {
    const p = spec.input_schema.properties[k], fits = p && { string: typeof v === "string", number: typeof v === "number" && v >= 0, integer: Number.isInteger(v), boolean: typeof v === "boolean", array: Array.isArray(v) && v.every(x => typeof x === "string") }[p.type];
    if (!fits || (p.enum && !p.enum.includes(v))) throw new Error(`${k} isn't valid${p?.enum ? `. Use ${p.enum.join(", ")}` : ""}.`);
  }
  for (const k of spec.input_schema.required) if (!(k in input)) throw new Error(`${k} is needed.`);
  const get = (kind, id) => data[kind].get(id) || (() => { throw new Error(`Nothing in ${kind} has the id "${id}". Use list_closet to see the ids.`); })();
  const check = (kind, all = []) => { all.forEach(id => get(kind, id)); return [...new Set(all)]; };
  const day = (v, label) => { if (v && !isDay(v)) throw new Error(`${label} must be a real date as YYYY-MM-DD.`); return v; };
  const photo = () => { if (!("photo" in input)) return; if (!photos[input.photo]) throw new Error(`There is no attached photo ${input.photo}.`); return photos[input.photo]; };
  const { id, ...rest } = input, put = (kind, r, result) => ({ result, put: { [kind]: [].concat(r).map(x => clean(kind, x)) } });
  switch (name) {
    case "list_closet": return { result: describe(data, swaps, now) };
    case "show": check("looks", input.looks); check("pieces", input.pieces); return { result: "Shown.", show: { looks: input.looks || [], pieces: input.pieces || [] } };
    case "save_piece": {
      if ("name" in input && !input.name.trim()) throw new Error("name can't be empty.");
      if (!id && !(input.name && input.category)) throw new Error("A new piece needs a name and category.");
      if (input.link && !isLink(input.link)) throw new Error("link must be a full web address.");
      day(input.bought, "bought");
      const p = { ...(id ? get("pieces", id) : { id: newID(), added: now, tags: [], inWash: false, retired: false }), ...rest, ...("photo" in input && { photo: photo() }) };
      let turn;
      if (input.turn) {
        if (!p.photo) throw new Error("That piece has no photo to turn.");
        turn = { from: p.photo, by: input.turn };
        // A saved photo never changes, so other devices notice the new one.
        if (!("photo" in input)) p.photo = `p-${newID()}`;
        turn.to = p.photo;
      }
      return { ...put("pieces", p, `${id ? "Changed" : "Added"} ${p.name}. Its id is ${p.id}.`), ...(turn && { turn }) };
    }
    case "mark_pieces": {
      if (!("in_wash" in input) && !("retired" in input)) throw new Error("Say in_wash or retired.");
      const all = check("pieces", input.ids).map(x => ({ ...data.pieces.get(x), ...("in_wash" in input && { inWash: input.in_wash }), ...("retired" in input && { retired: input.retired }) }));
      return put("pieces", all, `Updated ${all.map(p => p.name).join(", ")}.`);
    }
    case "save_look": {
      if ("name" in input && !input.name.trim()) throw new Error("name can't be empty.");
      if (input.pieces) { check("pieces", input.pieces); if (new Set(input.pieces).size < 2) throw new Error("A look needs at least two pieces."); }
      if (!id && !(input.name && input.pieces)) throw new Error("A new look needs a name and pieces.");
      const old = id ? get("looks", id) : { id: newID(), added: now, photos: [], favorite: true, weather: "mild", occasion: "casual", lovedBy: [] }, l = { ...old, ...rest };
      if (input.pieces) l.pieces = [...new Set(input.pieces)].sort(byWearOrder(data.pieces));
      if ("photo" in input) l.photos = [photo(), ...old.photos];
      return put("looks", l, `${id ? "Changed" : "Saved"} ${l.name}. Its id is ${l.id}.`);
    }
    case "delete_look": return { result: `Deleted ${get("looks", id).name}.`, remove: [["looks", id]] };
    case "swap_piece": {
      const l = get("looks", input.look), mine = { ...swaps[l.id] };
      if (!l.pieces.includes(input.from)) throw new Error(`${input.from} isn't in that look.`);
      get("pieces", input.to);
      if (input.to !== input.from && wearing(l, mine).includes(input.to)) throw new Error("That piece is already in the look.");
      if (input.to === input.from) delete mine[input.from]; else mine[input.from] = input.to;
      const next = { ...swaps }; if (Object.keys(mine).length) next[l.id] = mine; else delete next[l.id];
      return { result: "Swapped for today.", swaps: next };
    }
    case "log_wear": {
      const l = get("looks", input.look); day(input.date, "date");
      const at = input.date && input.date !== dayKey(now) ? dayTime(input.date) : now;
      if (at > now) throw new Error("That day hasn't happened yet. Use plan_look.");
      return put("wears", { id: newID(), date: at, lookID: l.id, name: l.name, pieces: wearing(l, dayKey(at) === dayKey(now) ? swaps[l.id] : {}), verdict: input.verdict || "", note: input.note || "" }, `Logged ${l.name} for ${dayKey(at)}.`);
    }
    case "plan_look": {
      if (!day(input.date, "date")) throw new Error("date is needed.");
      if (!input.look) return data.plans.has(input.date) ? { result: `Cleared ${input.date}.`, remove: [["plans", input.date]] } : { result: "Nothing was planned that day." };
      return put("plans", { id: input.date, lookID: get("looks", input.look).id, note: input.note || "" }, `Planned ${data.looks.get(input.look).name} for ${input.date}.`);
    }
    case "save_list": {
      if ("name" in input && !input.name.trim()) throw new Error("name can't be empty.");
      if (!id && !input.name) throw new Error("A new list needs a name.");
      check("pieces", input.pieces); check("pieces", input.skip); check("looks", input.looks); day(input.start, "start"); day(input.end, "end");
      const l = { ...(id ? get("lists", id) : { id: newID(), added: now, kind: "packing" }), ...rest };
      return put("lists", l, `Saved ${l.name}. Its id is ${l.id}.`);
    }
    case "delete_list": return { result: `Deleted ${get("lists", id).name}.`, remove: [["lists", id]] };
  }
}

/** Applies what run() returned to in-memory records, stamping the time so a sync knows which change is newest. */
export function apply(data, { put = {}, remove = [] }, now = Date.now()) {
  for (const k of KINDS) for (const r of put[k] || []) { data[k].set(r.id, { ...r, updated: now }); data.gone.delete(`${k}:${r.id}`); }
  for (const [k, id] of remove) { data[k].delete(id); data.gone.set(`${k}:${id}`, { id: `${k}:${id}`, updated: now }); }
}
