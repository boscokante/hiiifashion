// Checks with no server code in them, so they can be tested anywhere.
export const isID = v => typeof v === "string" && /^[\w.-]{1,80}$/.test(v) && !/^\.+$/.test(v);
export const isEmail = v => typeof v === "string" && v.length < 200 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v);
/** Only ordinary public shops: https, a real host name, the usual port. */
export function isPublic(v) {
  let u; try { u = new URL(v); } catch { return false; }
  return u.protocol === "https:" && !u.port && !u.username && !u.password && /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(u.hostname) && !/(^|\.)(local|internal|localhost|test|home|lan|arpa|onion|supabase\.co|supabase\.in)$/i.test(u.hostname);
}
export const kindOf = b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? "image/png" : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? "image/webp" : "";
/** Every photo a set of records uses.
 * @param {any} records */
export const photosOf = ({ pieces = [], looks = [] }) => [...new Set([...pieces.map(p => p?.photo), ...looks.flatMap(l => [...(l?.photos || []), ...(l?.board || []).filter(i => i?.photo).map(i => i.id)])])].filter(isID);

const plain = s => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&(amp|quot|#39|#x27|lt|gt|nbsp);/gi, (_, c) => ({ amp: "&", quot: '"', "#39": "'", "#x27": "'", lt: "<", gt: ">", nbsp: " " }[c.toLowerCase()])).replace(/\s+/g, " ").trim();
/** Reads a shop page's name, brand, price and picture from the labels it gives search engines. */
export function readProduct(html, url) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]{1,3000}>/gi)) {
    const at = n => tag.match(new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i")), k = at("property") || at("name") || at("itemprop"), v = at("content");
    if (k && v) meta[(k[2] ?? k[3]).toLowerCase()] ??= plain(v[2] ?? v[3]);
  }
  let found = null;
  const look = (x, deep = 0) => { if (found || !x || typeof x !== "object" || deep > 6) return; if ([].concat(x["@type"] || []).some(t => /^Product(Group)?$/.test(t))) return void (found = x); for (const v of Object.values(x)) look(v, deep + 1); };
  for (const [, body] of html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) try { look(JSON.parse(body)); } catch { /* broken labels are common */ }
  const p = found || {}, first = v => Array.isArray(v) ? v[0] : v, offer = first(p.offers) || first(first(p.hasVariant)?.offers) || {}, pic = first(p.image) || first(first(p.hasVariant)?.image), brand = first(p.brand);
  const price = Number(String(offer.price ?? offer.lowPrice ?? meta["product:price:amount"] ?? meta["og:price:amount"] ?? "").replace(/,/g, ""));
  const picture = (typeof pic === "string" ? pic : pic?.url || pic?.contentUrl) || meta["og:image:secure_url"] || meta["og:image"] || meta["twitter:image"] || "";
  let image = ""; try { image = picture && new URL(plain(first(picture)), url).href.replace(/^http:/, "https:"); } catch { /* no picture */ }
  return { name: (plain(p.name) || meta["og:title"] || plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])).slice(0, 80), brand: (plain(typeof brand === "string" ? brand : brand?.name) || meta["product:brand"] || "").slice(0, 80), price: price > 0 && price < 1e6 ? price : 0, image: isPublic(image) ? image : "" };
}
