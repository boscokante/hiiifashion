// Getting photos ready: shrinking, straightening and removing backgrounds.
import { edges } from "./mask.js";

/** Shrinks and straightens a photo onto white. Redrawing it also drops hidden location data. */
export async function shrink(file, side = 1400, quality = .85) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url;
    try { await im.decode(); } catch { throw new Error("That photo couldn't be opened. Try a JPEG or PNG."); }
    const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", quality));
    if (!blob) throw new Error("That photo couldn't be prepared.");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

/** Trims the white space around a person, so every selfie shows them at the same size. */
export async function trim(blob) {
  const im = await createImageBitmap(blob), c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }); c.width = im.width; c.height = im.height; g.drawImage(im, 0, 0);
  const box = edges(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (!box) { im.close?.(); return blob; }
  const [x, y, w, h] = box; c.width = w; c.height = h; g.drawImage(im, -x, -y); im.close?.();
  return await new Promise(r => c.toBlob(r, "image/jpeg", .93)) || blob;
}

/** Turns a photo: left, right or upside_down. */
export async function turn(blob, by) {
  const im = await createImageBitmap(blob), side = by !== "upside_down", c = document.createElement("canvas");
  c.width = side ? im.height : im.width; c.height = side ? im.width : im.height;
  const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.rotate({ left: -.5, right: .5, upside_down: 1 }[by] * Math.PI); g.drawImage(im, -im.width / 2, -im.height / 2); im.close?.();
  const out = await new Promise(r => c.toBlob(r, "image/jpeg", .93));
  if (!out) throw new Error("That photo couldn't be turned.");
  return out;
}

let worker, rest, line = Promise.resolve();
const stop = error => { worker?.terminate(); worker = null; error && waiting?.no(error); };
let waiting;
/** Removes the background. Gives null when no garment stands out, and the same photo back when it is already on white. One photo at a time, to spare the phone's memory. */
export function cutOut(blob) {
  const job = line.then(() => new Promise((ok, no) => {
    clearTimeout(rest);
    worker ||= new Worker(new URL("./cutout-worker.js", import.meta.url), { type: "module" });
    waiting = { no };
    worker.onmessage = e => e.data.error ? no(new Error(e.data.error)) : ok(e.data.clean ? blob : e.data.blob);
    worker.onerror = () => stop(new Error("The background couldn't be removed on this device."));
    worker.postMessage({ blob });
  })).finally(() => { waiting = null; clearTimeout(rest); rest = setTimeout(stop, 60000); });
  line = job.catch(() => {});
  return job;
}

/** Draws a look as one tall picture to share. */
export async function poster(name, blobs) {
  const W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  const cols = blobs.length > 1 ? 2 : 1, rows = Math.ceil(blobs.length / cols), top = 60, foot = 170, cw = (W - 80) / cols, ch = (H - top - foot) / rows;
  for (const [i, b] of blobs.entries()) {
    const url = URL.createObjectURL(b), im = new Image(); im.src = url;
    try { await im.decode(); const k = Math.min((cw - 24) / im.naturalWidth, (ch - 24) / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.drawImage(im, 40 + (i % cols) * cw + (cw - w) / 2, top + Math.floor(i / cols) * ch + (ch - h) / 2, w, h); } catch {} finally { URL.revokeObjectURL(url); }
  }
  g.fillStyle = "#0b0b0b"; g.textAlign = "center"; g.font = "700 54px system-ui,sans-serif"; g.fillText(name, W / 2, H - 80, W - 100);
  return new Promise(r => c.toBlob(r, "image/jpeg", .9));
}
