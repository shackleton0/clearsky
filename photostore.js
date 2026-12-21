// Progress photos, kept in this browser only (IndexedDB). Never uploaded or synced.
// Each good scan saves one levelled, face-centred photo for the day, so before/after
// comparisons line up without people having to take extra pictures.
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

const db = () => new Promise((res, rej) => {
  const r = indexedDB.open("clearsky", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("photos", { keyPath: "id" });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
export const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("photos", mode); const out = fn(t.objectStore("photos")); t.oncomplete = () => res(out.result ?? out); t.onerror = () => rej(t.error); }); };
export const allPhotos = async () => ((await tx("readonly", (s) => s.getAll())) || []).sort((a, b) => a.at - b.at);
export const deletePhoto = (id) => tx("readwrite", (s) => s.delete(id));

// Save today's scan photo, replacing an earlier scan photo from the same day. Returns its id.
export async function saveScanPhoto(blob, score) {
  const now = Date.now(), today = day(now);
  const old = (await allPhotos()).filter((p) => p.auto && day(p.at) === today);
  await tx("readwrite", (s) => { old.forEach((p) => s.delete(p.id)); return s.put({ id: now, at: now, blob, score: score ?? null, auto: true }); });
  return now;
}

// A clean crop of the levelled face (no wireframe): same framing every scan.
export function cropFace(r) {
  const src = r.aligned, A = r.points;
  const top = Math.max(0, A[10].y - 110), bottom = Math.min(src.height, A[152].y + 70);
  const h = bottom - top, w = Math.min(src.width, h * 0.8), left = (src.width - w) / 2;
  const s = Math.min(1, 720 / h);
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(w * s), height: Math.round(h * s) });
  c.getContext("2d").drawImage(src, left, top, w, h, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.86));
}
