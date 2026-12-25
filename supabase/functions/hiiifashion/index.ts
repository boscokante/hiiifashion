// Sharing for HiiiFASHION: accounts, invites, shared closets and proposed looks. Every request is checked here, and nothing else can read the tables.
import { createClient } from "npm:@supabase/supabase-js@2";
import { isID, isEmail, isPublic, kindOf, photosOf, readProduct } from "./rules.js";
// deno-lint-ignore no-explicit-any
type Any = any;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const files = db.storage.from("hiiifashion"), MAIL = Deno.env.get("RESEND_API_KEY"), FROM = Deno.env.get("HIIIFASHION_MAIL_FROM");
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS", "Access-Control-Max-Age": "86400", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const say = (body: Any, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Stop extends Error { constructor(message: string, public status = 400) { super(message); } }
/** Unwraps a database answer. */
const got = async (q: Any) => { const { data, error } = await q; if (error) { console.error(error.message); throw new Stop("The server had a problem. Try again.", 500); } return data; };
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const later = (days: number) => new Date(Date.now() + days * 864e5).toISOString(), now = () => new Date().toISOString();
const text = (v: Any, n: number) => typeof v === "string" ? v.trim().slice(0, n) : "", UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const uuid = (v: Any) => { if (typeof v !== "string" || !UUID.test(v)) throw new Stop("That isn't valid."); return v; };

async function whoIs(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (token.length < 40) return null;
  const s = await got(db.from("hf_sessions").select("hash, expires, hf_people(*)").eq("hash", await hash(token)).gt("expires", now()).maybeSingle());
  return s ? { ...s.hf_people, session: s.hash } : null;
}
async function session(person: string) { const token = secret(); await got(db.from("hf_sessions").insert({ hash: await hash(token), person, expires: later(180) })); return token; }
const member = async (closet: string, person: string) => closet === person || !!(await got(db.from("hf_members").select("person").eq("closet", closet).eq("person", person).maybeSingle()));
const mustSee = async (closet: Any, me: Any) => { if (!await member(uuid(closet), me.id)) throw new Stop("That closet isn't shared with you.", 403); return closet; };
const small = (v: Any, most: number) => { if (JSON.stringify(v ?? null).length > most) throw new Stop("That's too much to send at once."); return v; };
const list = (v: Any) => Array.isArray(v) ? v.filter(x => x && isID(x.id)) : [];
/** Which of these photos the closet doesn't have yet. */
const absent = async (closet: string, all: string[]) => { const q = db.from("hf_photos").select("id").eq("closet", closet), have = new Set((await got(all.length < 40 ? q.in("id", all) : q.limit(5000))).map((p: Any) => p.id)); return all.filter(id => !have.has(id)); };
async function wipe(closet: string, ids: string[]) { for (let i = 0; i < ids.length; i += 100) { const some = ids.slice(i, i + 100), { error } = await files.remove(some.map(id => `${closet}/${id}`)); if (error) throw new Stop("Some photos couldn't be removed. Try again.", 500); await got(db.from("hf_photos").delete().eq("closet", closet).in("id", some)); } }

const visits = new Map<string, number[]>();
function limit(key: string, most: number, minutes: number) { const t = Date.now(), all = (visits.get(key) || []).filter(x => x > t - minutes * 6e4); if (all.length >= most) throw new Stop("That's a lot at once. Wait a few minutes.", 429); visits.set(key, [...all, t]); if (visits.size > 5000) visits.clear(); }

async function fetchPublic(url: string, most: number, accept: string) {
  for (let hop = 0; hop < 5; hop++) {
    if (!isPublic(url)) throw new Stop("That link can't be opened. Use the full https address of the item.");
    const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(9000), headers: { Accept: accept, "User-Agent": "Mozilla/5.0 (compatible; HiiiFASHION link preview)", "Accept-Language": "en" } }).catch(() => { throw new Stop("That shop didn't answer. Copy the picture and paste it instead."); });
    const to = r.headers.get("location"); if (r.status >= 300 && r.status < 400 && to) { await r.body?.cancel(); url = new URL(to, url).href; continue; }
    if (!r.ok || !r.body) { await r.body?.cancel(); throw new Stop("That shop didn't let the page be read. Copy the picture and paste it instead."); }
    const parts: Uint8Array[] = []; let size = 0;
    for await (const part of r.body) { size += part.length; if (size > most) { if (accept.startsWith("image")) throw new Stop("That picture is too big."); break; } parts.push(part); }
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
    return { bytes: out, url };
  }
  throw new Stop("That link keeps redirecting.");
}

// What anyone can ask before signing in
const open: Record<string, (b: Any) => Promise<Any>> = {
  status: async () => ({ mail: !!(MAIL && FROM) }),
  code: async b => {
    if (!MAIL || !FROM) throw new Stop("Email codes aren't set up yet. Ask the person who invited you for a new link.");
    const email = text(b.email, 200).toLowerCase(); if (!isEmail(email)) throw new Stop("Check the email address.");
    const p = await got(db.from("hf_people").select("id").eq("email", email).maybeSingle());
    if (p) {
      const recent = await got(db.from("hf_codes").select("id").eq("person", p.id).gt("created", later(-1 / 24)));
      if (recent.length < 5) {
        const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1e8, code = String(n).padStart(8, "0");
        await got(db.from("hf_codes").insert({ person: p.id, hash: await hash(p.id + code), expires: later(10 / 1440) }));
        const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${MAIL}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM, to: [email], subject: `${code} is your HiiiFASHION code`, text: `Your HiiiFASHION sign-in code is ${code}. It works for 10 minutes.\n\nIf you didn't ask for this, you can ignore it.` }) });
        if (!r.ok) { console.error("mail", r.status); throw new Stop("The email couldn't be sent. Try again later.", 502); }
      }
    }
    return { sent: true }; // Says the same thing either way, so nobody can test who has an account.
  },
  enter: async b => {
    const wrong = new Stop("That code didn't work. Check it, or ask for a new one.", 401), p = await got(db.from("hf_people").select("*").eq("email", text(b.email, 200).toLowerCase()).maybeSingle()); if (!p) throw wrong;
    const c = await got(db.from("hf_codes").select("*").eq("person", p.id).gt("expires", now()).order("created", { ascending: false }).limit(1).maybeSingle()); if (!c || c.tries >= 5) throw wrong;
    // Counted before checking, and only if nobody else counted first, so guesses can't race.
    if (!(await got(db.from("hf_codes").update({ tries: c.tries + 1 }).eq("id", c.id).eq("tries", c.tries).select("id"))).length || c.hash !== await hash(p.id + text(b.code, 20).replace(/\D/g, ""))) throw wrong;
    await got(db.from("hf_codes").delete().eq("person", p.id));
    // The first proof of the address ends every sign-in made from an invite link alone.
    if (!p.verified) await got(db.from("hf_sessions").delete().eq("person", p.id));
    await got(db.from("hf_people").update({ verified: true, joined: p.joined || now() }).eq("id", p.id));
    return { token: await session(p.id) };
  },
};
async function join(b: Any, me: Any) {
  const key = await hash(text(b.link, 200)), l = await got(db.from("hf_links").select("*, hf_people(*)").eq("hash", key).maybeSingle());
  if (!l || l.expires < now()) throw new Stop("That invite link has run out. Ask for a new one.", 410);
  if (l.used) { if (me && l.closet && await member(l.closet, me.id)) return { closet: l.closet }; throw new Stop("That invite link was already used. Ask for a new one.", 410); }
  const p = l.hf_people, trusted = !p.joined || (!p.verified && p.invited_by === l.closet);
  if (!me && !trusted) return { signIn: p.email }; // This person has an account, so a link alone can't open it.
  if (!(await got(db.from("hf_links").update({ used: now() }).eq("hash", key).is("used", null).select("hash"))).length) throw new Stop("That invite link was already used. Ask for a new one.", 410);
  const id = me?.id || p.id;
  if (!me) await got(db.from("hf_people").update({ joined: p.joined || now() }).eq("id", id));
  if (l.closet && l.closet !== id) await got(db.from("hf_members").upsert({ closet: l.closet, person: id }));
  return { closet: l.closet, ...(!me && { token: await session(id) }) };
}

// What a signed-in person can ask
const mine: Record<string, (b: Any, me: Any) => Promise<Any>> = {
  me: async (_b, me) => {
    const [closet, people, styling, links] = await Promise.all([
      got(db.from("hf_closets").select("selfies, updated").eq("id", me.id).maybeSingle()), got(db.from("hf_members").select("person, hf_people(name, email)").eq("closet", me.id)),
      got(db.from("hf_members").select("closet, hf_closets(updated, hf_people!hf_closets_id_fkey(name))").eq("person", me.id)), got(db.from("hf_links").select("person, hf_people(name, email)").eq("closet", me.id).is("used", null).gt("expires", now())),
    ]);
    const who = (x: Any) => ({ id: x.person, name: x.hf_people.name, email: x.hf_people.email }), waiting = new Map(links.map((x: Any) => [x.person, who(x)]));
    return { id: me.id, name: me.name, email: me.email, sharing: closet, people: people.map(who), waiting: [...waiting.values()].filter((x: Any) => !people.some((p: Any) => p.person === x.id)), styling: styling.map((x: Any) => ({ id: x.closet, name: x.hf_closets?.hf_people?.name || "A friend" })) };
  },
  name: async (b, me) => { const name = text(b.name, 40); if (!name) throw new Stop("Add your name."); await got(db.from("hf_people").update({ name }).eq("id", me.id)); return { name }; },
  leave: async (_b, me) => { await got(db.from("hf_sessions").delete().eq("hash", me.session)); return {}; },
  share: async (b, me) => {
    const data = small({ pieces: list(b.data?.pieces), looks: list(b.data?.looks) }, 2e6), used = photosOf(data); if (used.length > 1500) throw new Stop("That closet has too many photos to share.");
    await got(db.from("hf_closets").upsert({ id: me.id, data, selfies: !!b.selfies, updated: now() }));
    const waiting = await got(db.from("hf_proposals").select("look, pieces").eq("closet", me.id)), keep = new Set([...used, ...waiting.flatMap((p: Any) => photosOf({ pieces: p.pieces, looks: [p.look] }))]);
    const old = await got(db.from("hf_photos").select("id, person, created").eq("closet", me.id).limit(5000));
    // Photos you stop sharing go right away. A friend's fresh upload gets a day, because its look may still be on the way.
    await wipe(me.id, old.filter((p: Any) => !keep.has(p.id) && (p.person === me.id || p.created < later(-1))).map((p: Any) => p.id));
    return { missing: await absent(me.id, used) };
  },
  unshare: async (_b, me) => { await wipe(me.id, (await got(db.from("hf_photos").select("id").eq("closet", me.id).limit(5000))).map((p: Any) => p.id)); await got(db.from("hf_closets").delete().eq("id", me.id)); return {}; },
  invite: async (b, me) => {
    const email = text(b.email, 200).toLowerCase(), name = text(b.name, 40); if (!isEmail(email)) throw new Stop("Check the email address."); if (email === me.email) throw new Stop("That's your own email."); limit("invite" + me.id, 20, 60);
    if (!await got(db.from("hf_closets").select("id").eq("id", me.id).maybeSingle())) throw new Stop("Share your closet first.");
    let p = await got(db.from("hf_people").select("*").eq("email", email).maybeSingle());
    if (!p) p = await got(db.from("hf_people").insert({ email, name: name || email.split("@")[0], invited_by: me.id }).select().single());
    const link = secret(); await got(db.from("hf_links").delete().eq("closet", me.id).eq("person", p.id).is("used", null));
    await got(db.from("hf_links").insert({ hash: await hash(link), person: p.id, closet: me.id, expires: later(14) }));
    return { link };
  },
  remove: async (b, me) => { const person = uuid(b.person); await got(db.from("hf_members").delete().eq("closet", me.id).eq("person", person)); await got(db.from("hf_links").delete().eq("closet", me.id).eq("person", person)); await got(db.from("hf_proposals").delete().eq("closet", me.id).eq("person", person).eq("status", "pending")); return {}; },
  stop: async (b, me) => { await got(db.from("hf_members").delete().eq("closet", uuid(b.closet)).eq("person", me.id)); return {}; },
  closet: async (b, me) => {
    const id = await mustSee(b.closet, me), [c, sent] = await Promise.all([got(db.from("hf_closets").select("data, selfies, hf_people!hf_closets_id_fkey(name)").eq("id", id).maybeSingle()), got(db.from("hf_proposals").select("id, target, status, note, reply, created").eq("closet", id).eq("person", me.id).order("created", { ascending: false }).limit(300))]);
    if (!c) throw new Stop("That closet isn't shared any more.", 403);
    return { name: c.hf_people.name, selfies: c.selfies, data: c.data, sent };
  },
  propose: async (b, me) => {
    const closet = await mustSee(b.closet, me); if (closet === me.id) throw new Stop("That's your own closet.");
    const look = b.look && isID(b.look.id) ? small(b.look, 5e4) : null, pieces = small(list(b.pieces), 1e5), target = look?.id || pieces[0]?.id; if (!target || pieces.length > 40) throw new Stop("There's nothing to send.");
    const lost = await absent(closet, photosOf({ pieces, looks: look ? [look] : [] })); if (lost.length) return { missing: lost };
    const waiting = await got(db.from("hf_proposals").select("id, target").eq("closet", closet).eq("person", me.id).eq("status", "pending")); if (waiting.length >= 60) throw new Stop("You have 60 waiting already. Give them a chance to answer.");
    // Sending the same look again replaces the one still waiting, and an answered one makes way too.
    await got(db.from("hf_proposals").delete().eq("closet", closet).eq("person", me.id).eq("target", target));
    await got(db.from("hf_proposals").insert({ closet, person: me.id, target, look, pieces, note: text(b.note, 500) })); return { sent: true };
  },
  withdraw: async (b, me) => { await got(db.from("hf_proposals").delete().eq("id", uuid(b.id)).eq("person", me.id).eq("status", "pending")); return {}; },
  inbox: async (_b, me) => ({ all: (await got(db.from("hf_proposals").select("id, look, pieces, note, created, hf_people(name)").eq("closet", me.id).eq("status", "pending").order("created").limit(100))).map(({ hf_people, ...p }: Any) => ({ ...p, from: hf_people.name })) }),
  decide: async (b, me) => { const done = await got(db.from("hf_proposals").update({ status: b.accept ? "accepted" : "rejected", reply: text(b.reply, 500), decided: now() }).eq("id", uuid(b.id)).eq("closet", me.id).eq("status", "pending").select("id")); if (!done.length) throw new Stop("That one was already answered or taken back.", 409); return {}; },
  product: async (b, me) => {
    limit("product" + me.id, 40, 60);
    const page = await fetchPublic(text(b.url, 2000), 3e6, "text/html,application/xhtml+xml"), p = readProduct(new TextDecoder().decode(page.bytes), page.url); let picture = "";
    if (p.image) try { const { bytes } = await fetchPublic(p.image, 8e6, "image/jpeg,image/png,image/webp"), kind = kindOf(bytes); if (kind) { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); picture = `data:${kind};base64,${btoa(s)}`; } } catch { /* the name and price still help */ }
    if (!p.name && !picture) throw new Stop("Nothing useful was on that page. Copy the picture and paste it instead.");
    return { name: p.name, brand: p.brand, price: p.price, picture };
  },
};

async function photo(req: Request, url: URL, me: Any) {
  const closet = await mustSee(url.searchParams.get("closet"), me), id = url.searchParams.get("id"); if (!isID(id)) throw new Stop("That isn't valid.");
  if (req.method === "GET") { if ((await absent(closet, [id!])).length) throw new Stop("That photo is gone.", 404); const { data, error } = await files.download(`${closet}/${id}`); if (error) throw new Stop("That photo is gone.", 404); return new Response(data, { headers: { ...CORS, "Content-Type": "image/jpeg", "Content-Disposition": "attachment" } }); }
  // Read it all even when it's too big: answering early would leave the sender hanging.
  const bytes = new Uint8Array(await req.arrayBuffer()), kind = kindOf(bytes); if (!kind || bytes.length > 3e6) throw new Stop("That photo can't be used.", 413);
  if (closet !== me.id) limit("photo" + me.id, 300, 60);
  if (!(await absent(closet, [id!])).length) return say({}); // A saved photo never changes, so nobody can replace someone else's.
  const { error } = await files.upload(`${closet}/${id}`, bytes, { contentType: kind, cacheControl: "0", upsert: false }); if (error && !/exist/i.test(error.message)) throw new Stop("That photo couldn't be saved.", 500);
  await got(db.from("hf_photos").upsert({ closet, id, person: me.id, size: bytes.length }, { ignoreDuplicates: true })); return say({});
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const url = new URL(req.url), me = await whoIs(req);
    if (url.pathname.endsWith("/photo")) { if (!me) throw new Stop("Sign in first.", 401); return await photo(req, url, me); }
    if (req.method !== "POST") throw new Stop("Not found.", 404);
    const b = await req.json().catch(() => null), what = String(b?.do);
    if (Object.hasOwn(open, what)) { limit("open" + (req.headers.get("x-forwarded-for")?.split(",")[0] || ""), 60, 10); return say(await open[what](b)); }
    if (what === "join") return say(await join(b, me));
    if (!Object.hasOwn(mine, what)) throw new Stop("Not found.", 404);
    if (!me) throw new Stop("Sign in first.", 401);
    return say(await mine[what](b, me));
  } catch (e) { if (!(e instanceof Stop)) console.error(e); return say({ error: e instanceof Stop ? e.message : "The server had a problem. Try again." }, e instanceof Stop ? e.status : 500); }
});
