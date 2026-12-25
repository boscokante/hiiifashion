// Makes an AI picture of a person in a look, with their own OpenAI key. Photos go straight to OpenAI and nowhere else.
import * as store from "./storage.js";
import { shrink, trim } from "./photos.js";
import { pieces, looks, $, dlg, esc, count, recall, toast, sheet, head, pic, onNow } from "./ui.js";
export const MODEL = "gpt-image-2.6-sunburst";
const RATE = { image: 8, text: 5, out: 30 }; // Dollars per million tokens, from OpenAI's price list in December 2026.
export const cost = u => u ? ((u.input_tokens_details?.image_tokens || 0) * RATE.image + (u.input_tokens_details?.text_tokens || 0) * RATE.text + (u.output_tokens || 0) * RATE.out) / 1e6 : 0;
export const prompt = names => `The first picture is a real person. Make one realistic full-length photo of this same person wearing the clothes in the other pictures. Keep their face, hair, skin tone, body shape and pose exactly as they are. Do not make them slimmer, younger or different in any way.
They wear all of these, and nothing from their old outfit shows unless it is listed: ${names.map((n, i) => `picture ${i + 2}, ${n}`).join("; ")}.
Copy each piece exactly: same color, fabric, cut, print, lettering and size. Let clothes fit loosely where the picture shows a loose cut. Layers go over tops. Show shoes fully. Wear jewelry, glasses, hats, belts and bags the usual way.
Plain white background, soft even light, head to toe in the frame with a little space around. No text, no extra people, no extra items.`;
const WHY = { 401: "OpenAI didn't accept that key. Check it in Settings.", 403: "Your OpenAI account needs to verify its organization before it can make pictures.", 429: "OpenAI says you're out of credit or going too fast. Check your OpenAI billing." };
/** Sends the photos and gives back { blob, spent }. */
export async function draw(key, person, items, quality = "medium", signal) {
  const form = new FormData(); form.append("model", MODEL); form.append("prompt", prompt(items.map(i => i.name))); form.append("size", "1024x1536"); form.append("quality", quality); form.append("output_format", "jpeg");
  form.append("image[]", person, "person.jpg"); items.forEach((i, n) => form.append("image[]", i.blob, `piece-${n + 1}.jpg`));
  let r; try { r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal }); } catch (e) { throw e.name === "AbortError" ? e : new Error("Couldn't reach OpenAI. Keep the app open while it works."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.code === "moderation_blocked" ? "OpenAI declined to make this picture. Try another photo of you." : WHY[r.status] || d.error?.message || `OpenAI had a problem (${r.status}).`);
  const body = d.data?.[0]?.b64_json; if (!body) throw new Error("OpenAI didn't send a picture back. Try again.");
  return { blob: store.toBlob(`data:image/jpeg;base64,${body}`), spent: cost(d.usage) };
}
let run = null;
export function makeSelfie(l, keep, back) {
  const { key } = recall("hf-openai", {}), items = onNow(l).map(id => pieces.get(id)).filter(p => p && store.photo(p.photo)).slice(0, 15);
  if (!key) { sheet(`${head("Make an AI picture", "This needs your own OpenAI key. You pay OpenAI for each picture.")}<button class="btn go" data-do="settings">Add a key</button>`); return; }
  const faces = [...new Set([...l.photos, ...[...looks.values()].sort((a, b) => b.added - a.added).flatMap(x => x.photos)])].filter(id => !/^ai-/.test(id) && store.photo(id)).slice(0, 24); let face = faces[0] || "";
  sheet(`${head("Make an AI picture", `${l.name}, with ${count(items.length, "piece")}`)}<h3>Start from this photo</h3>${faces.length ? `<div class="side faces">${faces.map(id => `<button class="card look" data-from="${esc(id)}" aria-pressed="${id === face}"><img src="${esc(store.photoURL(id))}" alt="A photo to start from"></button>`).join("")}</div>` : "<p>Add a selfie or a real photo to a look first. Head to toe works best.</p>"}
  <div class="mini-row">${items.map(p => pic(p)).join("")}</div><label class="check"><input type="checkbox" id="g-ok">This is me, or someone 18 or older who said yes</label>
  <button class="btn go" id="g-go" ${faces.length && items.length ? "" : "disabled"}>Make it</button><p id="g-msg" role="status"></p><img class="shot tall" id="g-out" alt="AI picture of this look" hidden><div class="bar" id="g-end" hidden><button class="btn go" id="g-use">Use it</button><button class="btn" id="g-again">Try again</button></div><p class="hint">The photo and clothes go to OpenAI. The face and small details can come out a little different.</p>`);
  dlg.querySelectorAll("[data-from]").forEach(b => b.onclick = () => { face = b.dataset.from; dlg.querySelectorAll("[data-from]").forEach(x => x.setAttribute("aria-pressed", x === b)); });
  const go = async () => {
    if (!$("#g-ok").checked) return toast("Check the box first."); const b = $("#g-go"), msg = $("#g-msg"); b.disabled = $("#g-again").disabled = true; run?.abort(); run = new AbortController();
    const t = Date.now(), tick = setInterval(() => { if (!msg.isConnected) { clearInterval(tick); run?.abort(); } else msg.textContent = `Making your picture. ${Math.round((Date.now() - t) / 1000)} seconds. It can take 2 minutes, so keep the app open.`; }, 1000);
    try {
      const person = await shrink(store.photo(face), 1400, .9), sent = []; for (const p of items) sent.push({ name: [p.color, p.name].filter(Boolean).join(" "), blob: await shrink(store.photo(p.photo), 768, .88) });
      const { blob, spent } = await draw(key, person, sent, "medium", run.signal); if (!msg.isConnected) return;
      const out = $("#g-out"); out.src = URL.createObjectURL(blob); out.hidden = false; b.hidden = true; $("#g-end").hidden = false; $("#g-use").onclick = async e => { e.target.disabled = true; if (await keep(await shrink(await trim(blob), 1400, .92))) toast("Added as the first photo of this look."); };
      clearInterval(tick); msg.textContent = spent ? `Done. OpenAI charged about ${spent < 1 ? `${Math.max(1, Math.round(spent * 100))}¢` : `$${spent.toFixed(2)}`}.` : "Done."; out.scrollIntoView({ block: "nearest" });
    } catch (e) { if (e.name !== "AbortError") msg.textContent = e.message; }
    clearInterval(tick); if (b.isConnected) b.disabled = $("#g-again").disabled = false;
  };
  $("#g-go").onclick = go; $("#g-again").onclick = go;
}
