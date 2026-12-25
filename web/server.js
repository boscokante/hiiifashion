// Talks to the sharing server. Nothing is sent until someone signs in. Change SERVER to run your own copy (see supabase/).
export const SERVER = "https://lnxllnvaldoxfsofszpo.supabase.co/functions/v1/hiiifashion";
const KEY = "hf-person";
export const token = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
export const setToken = t => t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY);
const reach = async (path, options) => {
  let r; try { r = await fetch(SERVER + path, { cache: "no-store", ...options, headers: token() ? { Authorization: `Bearer ${token()}` } : {} }); } catch { throw new Error("Couldn't reach the server. Check your connection."); }
  if (r.ok) return r;
  const e = Object.assign(new Error((await r.json().catch(() => ({}))).error || "The server had a problem. Try again."), { status: r.status });
  if (r.status === 401 && e.message === "Sign in first.") setToken("");
  throw e;
};
export const ask = async (what, more = {}) => (await reach("", { method: "POST", body: JSON.stringify({ do: what, ...more }) })).json();
const at = (closet, id) => `/photo?closet=${encodeURIComponent(closet)}&id=${encodeURIComponent(id)}`;
export const getPhoto = async (closet, id) => (await reach(at(closet, id))).blob();
export const putPhoto = (closet, id, blob) => reach(at(closet, id), { method: "PUT", body: blob });
/** Runs work on every item, a few at a time. */
export async function each(list, work, wide = 5) { const todo = [...list]; await Promise.all(Array.from({ length: wide }, async () => { while (todo.length) await work(todo.shift()); })); }
