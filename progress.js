// Clearsky — progress timeline. Scans are saved only in this browser (IndexedDB), never uploaded.
// Each saved frame is the levelled, same-scale portrait from the analysis, so frames line up for a timelapse.

const DB = "clearsky", STORE = "scans";
const W = 600, H = 760; // aligned portrait size from analysis.js

// ---------- storage ----------
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
    const out = fn(s);
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
};
export const listScans = async () => (await tx("readonly", (s) => s.getAll())).sort((a, b) => a.date - b.date);
const putScan = (scan) => tx("readwrite", (s) => s.put(scan));
const delScan = (id) => tx("readwrite", (s) => s.delete(id));
const clearScans = () => tx("readwrite", (s) => s.clear());

const toBlob = (canvas, q = 0.86) => new Promise((r) => canvas.toBlob(r, "image/jpeg", q));

export async function saveScan(r, h) {
  const img = await toBlob(r.aligned);
  const t = document.createElement("canvas");
  t.width = 150; t.height = 190;
  t.getContext("2d").drawImage(r.aligned, 0, 0, 150, 190);
  const thumb = await toBlob(t, 0.8);
  const g = r.geo;
  await putScan({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    date: Date.now(), img, thumb,
    score: h.score, band: h.band, provisional: h.unscored.length > 0, confidence: r.confidence,
    metrics: { symmetry: g.symmetry, canthal: g.canthal, jaw: g.jawAngle, redness: r.skin.redness, texture: r.skin.texture, underEye: r.skin.underEye },
  });
}

// ---------- view ----------
const $ = (id) => document.getElementById(id);
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const daysBetween = (a, b) => Math.max(0, Math.round((b - a) / 864e5));

let scans = [], frames = [], urls = [];
let mode = "play", playing = false, pos = 0, speed = 1, split = 0.5, raf = 0, last = 0;
const HOLD = 0.9, FADE = 0.6; // seconds per frame at 1×

async function loadFrames() {
  urls.forEach(URL.revokeObjectURL); urls = [];
  frames = await Promise.all(scans.map((s) => new Promise((res) => {
    const u = URL.createObjectURL(s.img); urls.push(u);
    const im = new Image(); im.onload = () => res(im); im.src = u;
  })));
}

export async function refreshProgress({ scroll = false } = {}) {
  const sec = $("timeline");
  scans = await listScans();
  document.querySelectorAll('.nav nav a[href="#timeline"]').forEach((a) => (a.hidden = !scans.length));
  if (!scans.length) { sec.hidden = true; stop(); return; }
  sec.hidden = false;
  await loadFrames();
  pos = Math.min(pos, scans.length - 1);
  renderStats(); renderChart(); renderStrip();
  $("tlScrub").max = String(Math.max(0, scans.length - 1));
  $("tlScrub").step = "0.01";
  draw();
  if (scroll) sec.scrollIntoView({ behavior: "smooth" });
}

function renderStats() {
  const a = scans[0], b = scans.at(-1);
  const d = b.score - a.score;
  $("tlStats").innerHTML = `
    <div><dt>Scans</dt><dd>${scans.length}</dd></div>
    <div><dt>Days tracked</dt><dd>${daysBetween(a.date, b.date)}</dd></div>
    <div><dt>Harmony change</dt><dd class="${d > 0 ? "up" : d < 0 ? "down" : ""}">${scans.length > 1 ? `${d > 0 ? "+" : ""}${d}` : "—"}</dd></div>`;
}

// Single-series line: Harmony over time. Hover a point for its date and score.
function renderChart() {
  const el = $("tlChart");
  const w = 440, h = 170, l = 34, r = 14, t = 14, b = 26;
  const xs = scans.map((s) => s.date), ys = scans.map((s) => s.score);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const lo = Math.max(0, Math.floor((Math.min(...ys) - 6) / 10) * 10), hi = Math.min(100, Math.ceil((Math.max(...ys) + 4) / 10) * 10);
  const X = (v) => (x1 === x0 ? l + (w - l - r) / 2 : l + ((v - x0) / (x1 - x0)) * (w - l - r));
  const Y = (v) => t + (1 - (v - lo) / (hi - lo || 1)) * (h - t - b);
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const path = scans.map((s, i) => `${i ? "L" : "M"}${X(s.date).toFixed(1)} ${Y(s.score).toFixed(1)}`).join("");
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Harmony score over time">
    ${ticks.map((v) => `<line x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="${l - 8}" y="${Y(v) + 4}" class="ax" text-anchor="end">${v}</text>`).join("")}
    <text x="${l}" y="${h - 6}" class="ax">${fmtDate(x0)}</text>
    ${scans.length > 1 ? `<text x="${w - r}" y="${h - 6}" class="ax" text-anchor="end">${fmtDate(x1)}</text>` : ""}
    <path d="${path}" class="ln"/>
    ${scans.map((s, i) => `<g class="pt" data-i="${i}"><circle cx="${X(s.date)}" cy="${Y(s.score)}" r="12" class="hit"/><circle cx="${X(s.date)}" cy="${Y(s.score)}" r="4.5" class="dot${s.provisional ? " prov" : ""}"/></g>`).join("")}
  </svg><div class="tl-tip" id="tlTip" hidden></div>`;
  const tip = $("tlTip");
  el.querySelectorAll(".pt").forEach((g) => {
    const i = +g.dataset.i, s = scans[i];
    g.addEventListener("pointerenter", () => {
      const c = g.querySelector(".dot"), box = el.getBoundingClientRect(), cb = c.getBoundingClientRect();
      tip.innerHTML = `<b>${s.score}</b> Harmony${s.provisional ? " · provisional" : ""}<br><span>${fmtDate(s.date)}</span>`;
      tip.hidden = false;
      tip.style.left = `${cb.left - box.left + cb.width / 2}px`; tip.style.top = `${cb.top - box.top}px`;
    });
    g.addEventListener("pointerleave", () => (tip.hidden = true));
    g.addEventListener("click", () => { pause(); pos = i; draw(); });
  });
}

function renderStrip() {
  $("tlStrip").innerHTML = scans.map((s, i) => `
    <li data-i="${i}" class="${Math.round(pos) === i ? "on" : ""}">
      <button class="tl-thumb" aria-label="Show scan from ${fmtDate(s.date)}"><img alt="" src="${URL.createObjectURL(s.thumb)}"/></button>
      <span class="tl-d">${fmtDate(s.date)}</span>
      <span class="tl-s">${s.score}${s.provisional ? "*" : ""}</span>
      <button class="tl-del" aria-label="Delete scan from ${fmtDate(s.date)}">×</button>
    </li>`).join("");
  $("tlStrip").querySelectorAll("li").forEach((li) => {
    const i = +li.dataset.i;
    li.querySelector(".tl-thumb").addEventListener("click", () => { pause(); pos = i; draw(); });
    li.querySelector(".tl-del").addEventListener("click", async () => {
      if (!confirmDelete(`Delete the scan from ${fmtDate(scans[i].date)}? This can't be undone.`)) return;
      await delScan(scans[i].id); refreshProgress();
    });
  });
}
const confirmDelete = (msg) => window.confirm(msg);

// ---------- canvas: timelapse (crossfade) and before/after compare ----------
function draw() {
  const c = $("tlCanvas"), ctx = c.getContext("2d");
  if (!frames.length) return;
  ctx.clearRect(0, 0, W, H);
  if (mode === "compare" && frames.length > 1) {
    const a = frames[0], b = frames.at(-1), sx = Math.round(W * split);
    ctx.drawImage(a, 0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(sx, 0, W - sx, H); ctx.clip(); ctx.drawImage(b, 0, 0, W, H); ctx.restore();
    ctx.fillStyle = "#fff"; ctx.fillRect(sx - 1.5, 0, 3, H);
    ctx.beginPath(); ctx.arc(sx, H / 2, 18, 0, 7); ctx.fill();
    ctx.fillStyle = "#4f7fae"; ctx.font = "600 16px 'Hanken Grotesk', sans-serif"; ctx.textAlign = "center"; ctx.fillText("‹ ›", sx, H / 2 + 5);
    label(ctx, `Before · ${fmtDate(scans[0].date)}`, 18, "left");
    label(ctx, `After · ${fmtDate(scans.at(-1).date)}`, W - 18, "right");
    setOverlay(scans.at(-1), scans[0]);
  } else {
    pos = Math.max(0, Math.min(frames.length - 1, pos));
    const i = Math.floor(pos), f = pos - i;
    const fadeStart = HOLD / (HOLD + FADE), k = frames.length > 1 && f > fadeStart ? (f - fadeStart) / (1 - fadeStart) : 0;
    const ease = k * k * (3 - 2 * k);
    ctx.globalAlpha = 1; ctx.drawImage(frames[i], 0, 0, W, H);
    if (ease > 0 && frames[i + 1]) { ctx.globalAlpha = ease; ctx.drawImage(frames[i + 1], 0, 0, W, H); ctx.globalAlpha = 1; }
    const cur = scans[ease > 0.5 && scans[i + 1] ? i + 1 : i];
    setOverlay(cur);
    $("tlScrub").value = String(pos);
    document.querySelectorAll("#tlStrip li").forEach((li) => li.classList.toggle("on", +li.dataset.i === Math.round(pos)));
  }
}
function label(ctx, txt, x, align) {
  ctx.font = "500 15px 'Hanken Grotesk', sans-serif"; ctx.textAlign = align;
  const wdt = ctx.measureText(txt).width + 24, bx = align === "left" ? x : x - wdt;
  ctx.fillStyle = "rgba(255,255,255,.88)"; roundRect(ctx, bx, 18, wdt, 32, 16); ctx.fill();
  ctx.fillStyle = "#0c1a2c"; ctx.fillText(txt, align === "left" ? x + 12 : x - 12, 39);
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function setOverlay(s, from) {
  $("tlDate").textContent = from ? `${daysBetween(from.date, s.date)} days apart` : fmtDate(s.date);
  $("tlScore").innerHTML = from ? `${from.score} → <b>${s.score}</b>` : `<b>${s.score}</b>${s.provisional ? "<small> provisional</small>" : ""}`;
}

function tick(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
  pos += (dt * speed) / (HOLD + FADE);
  if (pos >= frames.length - 1) { pos = frames.length - 1; draw(); setTimeout(() => { if (playing) { pos = 0; last = performance.now(); raf = requestAnimationFrame(tick); } }, 900); return; }
  draw(); raf = requestAnimationFrame(tick);
}
function play() { if (frames.length < 2) return; mode = "play"; setMode(); playing = true; $("tlPlay").textContent = "Pause"; if (pos >= frames.length - 1) pos = 0; last = performance.now(); raf = requestAnimationFrame(tick); }
function pause() { playing = false; cancelAnimationFrame(raf); $("tlPlay").textContent = "Play timelapse"; }
function stop() { pause(); }
function setMode() {
  document.querySelectorAll(".tl-mode button").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  $("tlPlayer").classList.toggle("compare", mode === "compare");
}

// Record the timelapse to a video file, in the browser
async function exportVideo() {
  if (frames.length < 2 || !window.MediaRecorder) return alertMsg("Video export needs at least two scans and a browser that can record video.");
  const c = $("tlCanvas"), stream = c.captureStream(30);
  const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 4e6 } : {});
  const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const btn = $("tlExport"); btn.disabled = true; btn.textContent = "Recording…";
  pause(); mode = "play"; setMode(); pos = 0; draw();
  rec.start();
  await new Promise((done) => {
    let p = 0, t0 = performance.now();
    const step = (now) => {
      p = Math.max(0, (now - t0) / 1000) / (HOLD + FADE);
      pos = Math.min(frames.length - 1, p); draw();
      if (p < frames.length - 1 + 0.8) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  rec.stop();
  await new Promise((r) => (rec.onstop = r));
  const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `clearsky-timelapse.${(rec.mimeType || "").includes("mp4") ? "mp4" : "webm"}`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  btn.disabled = false; btn.textContent = "Download video";
}
const alertMsg = (m) => window.alert(m);

export function initProgress() {
  $("tlPlay").addEventListener("click", () => (playing ? pause() : play()));
  $("tlScrub").addEventListener("input", (e) => { pause(); mode = "play"; setMode(); pos = +e.target.value; draw(); });
  $("tlSpeed").addEventListener("change", (e) => (speed = +e.target.value));
  document.querySelectorAll(".tl-mode button").forEach((b) => b.addEventListener("click", () => { pause(); mode = b.dataset.mode; setMode(); draw(); }));
  const c = $("tlCanvas");
  const drag = (e) => { if (mode !== "compare") return; const r = c.getBoundingClientRect(); split = Math.max(0.04, Math.min(0.96, (e.clientX - r.left) / r.width)); draw(); };
  c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); drag(e); });
  c.addEventListener("pointermove", (e) => e.buttons && drag(e));
  $("tlExport").addEventListener("click", exportVideo);
  $("tlClear").addEventListener("click", async () => {
    if (!confirmDelete("Delete every saved scan from this browser? This can't be undone.")) return;
    await clearScans(); refreshProgress();
  });
  refreshProgress();
}
