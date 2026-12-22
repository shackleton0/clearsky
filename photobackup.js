// Keeps progress photos safe:
// 1. Asks the browser to keep this site's storage (Safari can otherwise clear it after a week away).
// 2. With backup switched on (signed-in only), mirrors photos to a private folder on the account,
//    and brings them back on a new phone or after the browser cleared them.
import { allPhotos, tx } from "./photostore.js";
import { currentUser, photoBackup } from "./auth.js";

const KEY = "clearsky.backup.v1";
export const backupOn = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export const setBackup = (on) => { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* private mode */ } };

export async function keepStorage() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* not supported */ }
}

const nameOf = (p) => `${p.id}_${p.score ?? "x"}.jpg`;
const parse = (n) => { const m = /^(\d+)_(\d+|x)\.jpg$/.exec(n); return m ? { id: +m[1], score: m[2] === "x" ? null : +m[2] } : null; };

// Two-way sync. Returns { up, down } counts, or null if backup is off or not signed in.
export async function syncPhotos() {
  if (!backupOn() || !currentUser()) return null;
  const b = await photoBackup(); if (!b) return null;
  const remote = new Set(await b.list()), local = await allPhotos();
  const localIds = new Set(local.map((p) => p.id));
  let up = 0, down = 0;
  for (const p of local) if (![...remote].some((n) => n.startsWith(`${p.id}_`))) { await b.put(nameOf(p), p.blob); up++; }
  for (const n of remote) {
    const meta = parse(n); if (!meta || localIds.has(meta.id)) continue;
    const blob = await b.get(n);
    await tx("readwrite", (s) => s.put({ id: meta.id, at: meta.id, blob, score: meta.score, auto: true }));
    down++;
  }
  return { up, down };
}

export async function removeBackup(id) {
  if (!backupOn() || !currentUser()) return;
  try { const b = await photoBackup(); const n = (await b.list()).find((x) => x.startsWith(`${id}_`)); if (n) await b.remove(n); } catch { /* offline */ }
}
