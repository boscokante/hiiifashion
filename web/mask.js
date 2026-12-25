// The number work behind background removal, shared by the app and the command line.
export const SIZE = 320;
const N = SIZE * SIZE, MEAN = [.485, .456, .406], STD = [.229, .224, .225];
/** Turns a 320 by 320 RGBA picture into what the model reads. */
export function toInput(px) {
  const x = new Float32Array(3 * N); let top = 1;
  for (let i = 0; i < px.length; i++) if (i % 4 < 3 && px[i] > top) top = px[i];
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) x[c * N + i] = (px[i * 4 + c] / top - MEAN[c]) / STD[c];
  return x;
}
/** True when the edges are already plain white, so running the model again could only do harm. */
export function isClean(px) {
  let white = 0;
  const look = i => { if (px[i * 4] > 247 && px[i * 4 + 1] > 247 && px[i * 4 + 2] > 247) white++; };
  for (let i = 0; i < SIZE; i++) { look(i); look(N - 1 - i); look(i * SIZE); look(i * SIZE + SIZE - 1); }
  return white >= SIZE * 4 * .9;
}
/** Turns the model's answer into see-through values and the garment's edges (0 to 1). Null when nothing stands out. */
export function toMask(m) {
  let lo = Infinity, hi = -Infinity, x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1, on = 0;
  for (let i = 0; i < N; i++) { if (m[i] < lo) lo = m[i]; if (m[i] > hi) hi = m[i]; }
  const alpha = new Uint8ClampedArray(N);
  for (let i = 0; i < N; i++) {
    const a = Math.min(1, Math.max(0, ((m[i] - lo) / (hi - lo || 1) - .1) / .8)); alpha[i] = a * 255;
    if (a > .2) { on++; const c = i % SIZE, r = (i - c) / SIZE; if (c < x0) x0 = c; if (c > x1) x1 = c; if (r < y0) y0 = r; if (r > y1) y1 = r; }
  }
  return on < N * .01 || on > N * .97 ? null : { alpha, x: x0 / SIZE, y: y0 / SIZE, w: (x1 - x0 + 1) / SIZE, h: (y1 - y0 + 1) / SIZE };
}

/** The box around what isn't background in a picture on white: [left, top, width, height]. Null when the edges aren't white, or there is nothing to trim. */
export function edges(px, w, h) {
  const dark = (x, y) => { const i = (y * w + x) * 4; return Math.min(px[i], px[i + 1], px[i + 2]) < 240; }, rows = new Uint32Array(h), cols = new Uint32Array(w); let rim = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dark(x, y)) { rows[y]++; cols[x]++; if (!x || !y || x === w - 1 || y === h - 1) rim++; }
  if (rim > (w + h) * .1) return null;
  const on = n => n > 3, l = cols.findIndex(on), t = rows.findIndex(on), r = cols.findLastIndex(on), b = rows.findLastIndex(on), W = r - l + 1, H = b - t + 1;
  return l < 0 || t < 0 || W < w * .1 || H < h * .2 || (W === w && H === h) ? null : [l, t, W, H];
}
