// Finds the garment in a photo and puts it on white. Runs on the device, away from the screen thread.
import * as ort from "./vendor/ort.mjs";
import { SIZE, isClean, toInput, toMask } from "./mask.js";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: new URL("./vendor/ort.wasm", import.meta.url).href };
let session;
async function start() {
  const r = await fetch(new URL("./models/silueta.onnx", import.meta.url));
  if (!r.ok) throw new Error("The background remover couldn't be downloaded.");
  return ort.InferenceSession.create(await r.arrayBuffer(), { executionProviders: ["wasm"] });
}
const canvas = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext("2d", { willReadFrequently: true })]; };

async function cut(blob) {
  const im = await createImageBitmap(blob), { width: w, height: h } = im;
  const [, small] = canvas(SIZE, SIZE); small.imageSmoothingQuality = "high"; small.drawImage(im, 0, 0, SIZE, SIZE);
  const px = small.getImageData(0, 0, SIZE, SIZE).data;
  if (isClean(px)) return blob;
  session ||= start().catch(e => { session = null; throw e; });
  const s = await session, x = toInput(px);
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, SIZE, SIZE]) }), found = toMask(out[s.outputNames[0]].data);
  if (!found) return null;
  const [maskC, maskG] = canvas(SIZE, SIZE), mask = maskG.createImageData(SIZE, SIZE);
  found.alpha.forEach((a, i) => mask.data[i * 4 + 3] = a);
  maskG.putImageData(mask, 0, 0);
  const [cutC, cutG] = canvas(w, h); cutG.imageSmoothingQuality = "high";
  cutG.drawImage(maskC, 0, 0, w, h); cutG.globalCompositeOperation = "source-in"; cutG.drawImage(im, 0, 0);
  const bx = found.x * w, by = found.y * h, bw = found.w * w, bh = found.h * h, pad = Math.max(bw, bh) * .04;
  const [endC, endG] = canvas(Math.round(bw + pad * 2), Math.round(bh + pad * 2));
  endG.fillStyle = "#fff"; endG.fillRect(0, 0, endC.width, endC.height); endG.drawImage(cutC, pad - bx, pad - by);
  im.close?.();
  return endC.convertToBlob({ type: "image/jpeg", quality: .88 });
}
self.onmessage = async ({ data: { blob } }) => {
  try { const out = await cut(blob); self.postMessage(out === blob ? { clean: true } : { blob: out }); } catch (e) { self.postMessage({ error: e?.message || "The background couldn't be removed." }); }
};
