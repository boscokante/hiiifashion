#!/usr/bin/env node
// Changes a synced closet folder (closet.json and photos/) from the command line, with the same commands the AI chat uses.
// Made for coding agents such as Claude Code. Needs Node 20 or later. Photos need a Mac, for its built-in sips tool.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KINDS, cleanAll, newID, readBackup, usedPhotos, merge } from "../web/closet.js";
import { TOOLS, run, apply } from "../web/commands.js";
import { fileText } from "../web/sync.js";
import { SIZE, isClean, toInput, toMask } from "../web/mask.js";

const HELP = `Usage: node tools/closet.mjs FOLDER COMMAND ['{"json":"input"}'] [--photo FILE]... [--keep-background]
       node tools/closet.mjs FOLDER import FILE.hiiifashion.json
       node tools/closet.mjs FOLDER export FILE.hiiifashion.json

Refer to photos by number: the first --photo is 1. Commit and push FOLDER afterwards so the app picks it up.

${TOOLS.filter(t => t.name !== "show").map(t => `${t.name}: ${t.description}\n    ${Object.entries(t.input_schema.properties).map(([k, v]) => k + (t.input_schema.required.includes(k) ? "*" : "") + (v.enum ? `=${v.enum.join("|")}` : "")).join(", ") || "no input"}`).join("\n")}`;

const args = process.argv.slice(2), files = []; let keep = false;
for (let i = 0; i < args.length;) if (args[i] === "--photo") files.push(args.splice(i, 2)[1]); else if (args[i] === "--keep-background") { keep = true; args.splice(i, 1); } else i++;
const [dir, name, arg] = args;
if (!dir || !name) { console.log(HELP); process.exit(dir === "help" || !dir ? 0 : 1); }

const book = join(dir, "closet.json"), shots = join(dir, "photos");
const open = () => { if (!existsSync(book)) return cleanAll({}); const d = JSON.parse(readFileSync(book, "utf8")); if (d.app !== "hiiifashion" || d.version > 2) throw new Error("That closet.json can't be read by this version."); return cleanAll(d); };
const save = lists => { mkdirSync(dir, { recursive: true }); writeFileSync(book + ".new", fileText(lists)); renameSync(book + ".new", book); };

try {
  const lists = open();
  if (name === "import") {
    const { photos, ...d } = readBackup(readFileSync(arg, "utf8"));
    mkdirSync(shots, { recursive: true });
    for (const [id, url] of photos) writeFileSync(join(shots, id), Buffer.from(url.split(",")[1], "base64"));
    const all = merge(lists, d); save(all); console.log(`Closet has ${all.pieces.length} pieces and ${all.looks.length} looks.`);
  } else if (name === "export") {
    const photos = Object.fromEntries([...usedPhotos(lists)].filter(id => existsSync(join(shots, id))).map(id => [id, "data:image/jpeg;base64," + readFileSync(join(shots, id)).toString("base64")]));
    writeFileSync(arg, JSON.stringify({ app: "hiiifashion", version: 2, ...lists, photos })); console.log(`Saved ${arg}.`);
  } else {
    const data = Object.fromEntries(KINDS.map(k => [k, new Map(lists[k].map(r => [r.id, r]))])), input = arg ? JSON.parse(arg) : {}, now = Date.now();
    if (name === "swap_piece" || name === "show") throw new Error("That one works only inside the app.");
    const ids = Object.fromEntries(files.map((_, i) => [i + 1, `${name === "save_look" ? "l" : "p"}-${newID()}`]));
    const out = run(name, input, { data, photos: ids, now });
    if ("photo" in input) { mkdirSync(shots, { recursive: true }); writeFileSync(join(shots, ids[input.photo]), await prepare(files[input.photo - 1], name === "save_piece" && !keep)); }
    if (out.turn) { const f = join(shots, out.turn.to); if (out.turn.from !== out.turn.to) copyFileSync(join(shots, out.turn.from), f); execFileSync("sips", ["-r", { left: "270", right: "90", upside_down: "180" }[out.turn.by], "-s", "format", "jpeg", "-s", "formatOptions", "93", f], { stdio: ["ignore", "ignore", "pipe"] }); }
    if (out.put || out.remove) { apply(data, out, now); save(Object.fromEntries(KINDS.map(k => [k, [...data[k].values()]]))); }
    console.log(out.result);
  }
} catch (e) { console.error(e.message); process.exit(1); }

// ---------- Photos, by way of BMP files that sips can read and write
/** A photo as a JPEG at most 1400 pixels long, on white with its background gone if asked. */
async function prepare(file, cut) {
  const tmp = mkdtempSync(join(tmpdir(), "closet-")), sips = (...a) => execFileSync("sips", a, { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const jpg = join(tmp, "a.jpg"), big = join(tmp, "a.bmp"), small = join(tmp, "s.bmp"), done = join(tmp, "d.jpg");
    sips("-s", "format", "jpeg", "-s", "formatOptions", "95", file, "--out", jpg);
    const [w, h] = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", jpg]).toString().match(/\d+(?=\s*$)/gm).slice(-2).map(Number);
    if (Math.max(w, h) > 1400) sips("-Z", "1400", jpg);
    if (!cut) { sips("-s", "format", "jpeg", "-s", "formatOptions", "85", jpg, "--out", done); return readFileSync(done); }
    sips("-s", "format", "bmp", jpg, "--out", big); sips("-s", "format", "bmp", "-z", String(SIZE), String(SIZE), jpg, "--out", small);
    const little = readBMP(small).px;
    if (isClean(little)) { sips("-s", "format", "jpeg", "-s", "formatOptions", "88", jpg, "--out", done); return readFileSync(done); }
    const ort = await import("../web/vendor/ort.mjs"); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = readFileSync(new URL("../web/vendor/ort.wasm", import.meta.url));
    const s = await ort.InferenceSession.create(readFileSync(new URL("../web/models/silueta.onnx", import.meta.url)), { executionProviders: ["wasm"] });
    const r = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", toInput(little), [1, 3, SIZE, SIZE]) }), m = toMask(r[s.outputNames[0]].data);
    if (!m) { console.error("No piece stood out, so the whole photo was kept."); sips("-s", "format", "jpeg", "-s", "formatOptions", "85", jpg, "--out", done); return readFileSync(done); }
    writeFileSync(big, compose(readBMP(big), m)); sips("-s", "format", "jpeg", "-s", "formatOptions", "88", big, "--out", done);
    return readFileSync(done);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
function readBMP(file) {
  const b = readFileSync(file), at = b.readUInt32LE(10), w = b.readInt32LE(18), raw = b.readInt32LE(22), h = Math.abs(raw), n = b.readUInt16LE(28) / 8, row = Math.ceil(w * n / 4) * 4, px = new Uint8Array(w * h * 4);
  if (n < 3) throw new Error("That photo couldn't be read.");
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at + (raw > 0 ? h - 1 - y : y) * row + x * n, o = (y * w + x) * 4; px[o] = b[i + 2]; px[o + 1] = b[i + 1]; px[o + 2] = b[i]; px[o + 3] = 255; }
  return { px, w, h };
}
/** Lays the garment on white, trimmed to its edges. */
function compose({ px, w, h }, m) {
  const pad = Math.max(m.w * w, m.h * h) * .04, W = Math.round(m.w * w + pad * 2), H = Math.round(m.h * h + pad * 2), dx = m.x * w - pad, dy = m.y * h - pad, row = Math.ceil(W * 3 / 4) * 4, b = Buffer.alloc(54 + row * H, 255);
  b.fill(0, 0, 54); b.write("BM"); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(W, 18); b.writeInt32LE(H, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28);
  const at = (x, y) => m.alpha[Math.min(SIZE - 1, y) * SIZE + Math.min(SIZE - 1, x)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.round(x + dx), sy = Math.round(y + dy); if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
    const mx = Math.max(0, (sx + .5) / w * SIZE - .5), my = Math.max(0, (sy + .5) / h * SIZE - .5), ix = Math.floor(mx), iy = Math.floor(my), fx = mx - ix, fy = my - iy;
    const a = ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy) / 255, i = (sy * w + sx) * 4, o = 54 + (H - 1 - y) * row + x * 3;
    for (let c = 0; c < 3; c++) b[o + c] = Math.round(px[i + 2 - c] * a + 255 * (1 - a));
  }
  return b;
}
