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
