// Clearsky — controller. Model runs in-browser via WebAssembly; nothing is uploaded.
import { FaceLandmarker, FilesetResolver, ImageSegmenter } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { analyzeFace } from "./analysis.js";
import { buildReport, measurementTable, skinTable } from "./engine.js";
import { renderPlan, renderShop } from "./plan.js";
import { initAiHair } from "./aihair.js";
import { renderEssentials } from "./essentials.js";
import { renderCheckin, skinQuality, lastScanHint } from "./checkin.js";
import { initAuth, mountNavAccount, onAuth, setReminder, reminderOn } from "./auth.js";
import { gate, scramble, premium } from "./lock.js";
import { drawOverlay, addChips, clearOverlay, addHairTint } from "./stageoverlay.js";
import { SPARSE, CONT } from "./meshdata.js";
import { renderBarber } from "./barber.js";
import { saveSnapshot } from "./snapshot.js";
import { renderSummary } from "./resultsui.js";
import { shareResults } from "./share.js";
import { CONFIG } from "./config.js";
import { analyzeHair, maskImage, SEG_MODEL, LENGTHS, TEXTURES } from "./hair.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage"), video = $("video"), photo = $("photo");
const statusEl = $("status"), progressBar = $("progress").firstElementChild;
const camBtn = $("camBtn"), captureBtn = $("captureBtn"), fileInput = $("fileInput");

let landmarker = null, stream = null, stylePref = "neutral", last = null;
let fileset = null, segmenter = null, segLoading = null, scanMode = "light";

const setStatus = (msg, err = false) => {
  statusEl.textContent = msg; statusEl.classList.toggle("error", err);
  const st = stage.querySelector(".sh-step"); if (st && stage.classList.contains("scanning")) st.textContent = msg;
};
const setProgress = (p) => {
  progressBar.style.width = `${p}%`;
  const pct = stage.querySelector(".sh-pct"), bar = stage.querySelector(".sh-bar i");
  if (pct) pct.textContent = `${Math.round(p)}%`; if (bar) bar.style.width = `${p}%`;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Account: re-draw the report when someone signs in, out, or redeems a code ----------
mountNavAccount();
onAuth(() => { if (last) renderReport(last); });
initAuth();

// ---------- Rescan: show how the last check-in was taken, so this one can match it ----------
{
  const h = lastScanHint(), steps = document.querySelector("#studio .studio-steps");
  if (h && steps) {
    const el = document.createElement("div"); el.className = "rescan-hint";
    el.innerHTML = `<b>Match your last scan</b><span></span><small></small>`;
    el.querySelector("span").textContent = h.text; el.querySelector("small").textContent = h.tip;
    steps.after(el);
  }
}

// ---------- Model ----------
(async function loadModel() {
  setProgress(15);
  try {
    fileset = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
    landmarker = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" },
      runningMode: "IMAGE",
      numFaces: 4, // find everyone, then pick the face in the oval
    });
    setProgress(0);
    setStatus("Ready when you are.");
  } catch (e) {
    console.error(e);
    setProgress(0);
    setStatus("The analysis model could not load. Please check your connection and refresh.", true);
  }
})();

// ---------- Scan mode: light (face) or in-depth (face + hair) ----------
function loadSegmenter() {
  if (segmenter) return Promise.resolve(segmenter);
  if (!segLoading) segLoading = (async () => {
    while (!fileset) await wait(150);
    segmenter = await ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: SEG_MODEL },
      runningMode: "IMAGE", outputCategoryMask: true, outputConfidenceMasks: false,
    });
    return segmenter;
  })().catch((e) => { console.error(e); segLoading = null; return null; });
  return segLoading;
}
document.querySelectorAll(".scanmode button").forEach((b) => b.addEventListener("click", () => {
  scanMode = b.dataset.mode;
  document.querySelectorAll(".scanmode button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
  if (scanMode === "deep") loadSegmenter(); // start downloading the hair model early
}));

async function segmentHair(img) {
  const seg = await loadSegmenter();
  if (!seg) return null;
  let out = null;
  seg.segment(img, (res) => {
    const m = res.categoryMask;
    if (m) { out = { data: new Uint8Array(m.getAsUint8Array()), width: m.width, height: m.height }; m.close?.(); }
  });
  return out;
}

// ---------- Camera ----------
camBtn.addEventListener("click", async () => {
  if (stream) return stopCamera();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    video.srcObject = stream;
    await video.play();
    stage.classList.add("mirror", "live");
    show("video");
    lightBtn.hidden = false; shutterBtn.hidden = false;
    camBtn.textContent = "Close camera";
    captureBtn.hidden = false;
    setStatus("Align your face within the frame, then capture.");
  } catch (e) {
    console.error(e);
    setStatus("Camera access was declined. You may upload a portrait instead.", true);
  }
});

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  stage.classList.remove("live");
  setLight(false);
  lightBtn.hidden = true; shutterBtn.hidden = true;
  camBtn.textContent = "Open camera";
  captureBtn.hidden = true;
}

// Ring light: turns the screen around the camera view bright white to light the face
const lightBtn = $("lightBtn"), shutterBtn = $("shutterBtn");
function setLight(on) {
  document.body.classList.toggle("ringlight", on);
  lightBtn.setAttribute("aria-pressed", on);
  if (on) stage.scrollIntoView({ behavior: "smooth", block: "center" });
}
lightBtn.addEventListener("click", () => setLight(!document.body.classList.contains("ringlight")));
shutterBtn.addEventListener("click", () => captureBtn.click());
addEventListener("keydown", (e) => { if (e.key === "Escape") setLight(false); });

// Capture a short burst of frames. Landmarks are combined across frames (median, outliers dropped),
// which cuts the frame-to-frame jitter of single detections, and the sharpest frame supplies the pixels.
const BURST = 5, BURST_GAP = 90;
function sharpnessOf(c) {
  const w = 160, h = Math.round((c.height / c.width) * 160), t = document.createElement("canvas");
  t.width = w; t.height = h; const x = t.getContext("2d"); x.drawImage(c, 0, 0, w, h);
  const d = x.getImageData(w * 0.25, h * 0.2, w * 0.5, h * 0.5), W2 = d.width, H2 = d.height, g = (i) => d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < H2 - 1; y++) for (let xx = 1; xx < W2 - 1; xx++) {
    const i = (y * W2 + xx) * 4, v = 4 * g(i) - g(i - 4) - g(i + 4) - g(i - W2 * 4) - g(i + W2 * 4);
    s += v; s2 += v * v; n++;
  }
  return s2 / n - (s / n) ** 2;
}
function combineLandmarks(sets) {
  if (sets.length === 1) return sets[0];
  const centre = (f) => ({ x: (f[234].x + f[454].x) / 2, y: (f[10].y + f[152].y) / 2, w: Math.abs(f[454].x - f[234].x) });
  const med = (arr) => { const a = [...arr].sort((p, q) => p - q); return a[a.length >> 1]; };
  const cs = sets.map(centre), mx = med(cs.map((c) => c.x)), my = med(cs.map((c) => c.y)), mw = med(cs.map((c) => c.w));
  // drop frames where the head moved more than 4% of face width from the median position
  const keep = sets.filter((_, i) => Math.hypot(cs[i].x - mx, cs[i].y - my) < mw * 0.04);
  const use = keep.length >= 2 ? keep : sets;
  return use[0].map((_, j) => ({ x: med(use.map((f) => f[j].x)), y: med(use.map((f) => f[j].y)), z: med(use.map((f) => f[j].z || 0)) }));
}

captureBtn.addEventListener("click", async () => {
  if (!video.videoWidth || captureBtn.disabled) return;
  // Capture only what is visible in the frame (the video is shown with object-fit: cover),
  // so people standing outside the frame are never in the photo.
  const vw = video.videoWidth, vh = video.videoHeight;
  const sr = stage.getBoundingClientRect();
  const k = Math.max(sr.width / vw, sr.height / vh);
  const cw = Math.round(sr.width / k), ch = Math.round(sr.height / k);
  const sx = Math.round((vw - cw) / 2), sy = Math.round((vh - ch) / 2);
  // Where the oval sits, in the captured image's own (unmirrored) coordinates
  const or = stage.querySelector(".cam-oval").getBoundingClientRect();
  const ocx = (or.left + or.width / 2 - sr.left) / sr.width;
  const oval = {
    cx: stage.classList.contains("mirror") ? 1 - ocx : ocx,
    cy: (or.top + or.height / 2 - sr.top) / sr.height,
    rx: or.width / 2 / sr.width, ry: or.height / 2 / sr.height,
  };
  captureBtn.disabled = true; shutterBtn.disabled = true;
  setStatus("Hold still…");
  const frames = [];
  for (let i = 0; i < BURST; i++) {
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    c.getContext("2d").drawImage(video, sx, sy, cw, ch, 0, 0, cw, ch); // raw frame; display stays mirrored via CSS
    frames.push(c);
    if (i < BURST - 1) await wait(BURST_GAP);
  }
  captureBtn.disabled = false; shutterBtn.disabled = false;
  stopCamera();
  // Landmarks from every frame that shows the face in the oval
  let preset = null;
  if (landmarker) {
    const sets = []; let facesSeen = 0;
    for (const c of frames) {
      let res; try { res = landmarker.detect(c); } catch (e) { console.error(e); }
      const faces = res?.faceLandmarks || [];
      if (!faces.length) continue;
      facesSeen = Math.max(facesSeen, faces.length);
      sets.push(faces[pickFace(faces, oval).i]);
    }
    if (sets.length) preset = { lm: combineLandmarks(sets), frames: sets.length, faces: facesSeen };
  }
  const best = frames.reduce((a, c) => (sharpnessOf(c) > sharpnessOf(a) ? c : a), frames[0]);
  photo.onload = () => { show("photo"); run(photo, oval, preset); };
  photo.src = best.toDataURL("image/jpeg", 0.95);
});

fileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  stopCamera();
  stage.classList.remove("mirror");
  const url = URL.createObjectURL(file);
  photo.onload = () => { show("photo"); run(photo); URL.revokeObjectURL(url); };
  photo.src = url;
  fileInput.value = "";
});

document.getElementById("seLens")?.addEventListener("click", () => document.getElementById("camBtn")?.click());

function show(kind) {
  clearOverlay(stage);
  $("stageEmpty").style.display = "none";
  video.style.display = kind === "video" ? "block" : "none";
  photo.style.display = kind === "photo" ? "block" : "none";
}

// ---------- Preference ----------
document.querySelectorAll(".segmented button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".segmented button").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-checked", x === b);
    });
    stylePref = b.dataset.style;
    moveThumb();
    if (last) renderRecommendations(last);
  })
);
// Answers from the "Get started" questions (start.html), kept in this browser only
const intake = (() => { try { return JSON.parse(localStorage.getItem("clearsky.intake.v1")) || null; } catch { return null; } })();
const thumb = document.querySelector(".seg-thumb");
function moveThumb() {
  const idx = [...document.querySelectorAll(".segmented button")].findIndex((x) => x.classList.contains("active"));
  thumb.style.transform = `translateX(${idx * 100}%)`;
}
moveThumb();

// Specular highlight follows the pointer across every glass surface
window.addEventListener("pointermove", (e) => {
  document.querySelectorAll(".glass").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) return;
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
}, { passive: true });

$("printBtn").addEventListener("click", () => window.print());

// The progress timeline was removed: delete any scans an earlier version saved in this browser.
try { indexedDB.deleteDatabase("clearsky"); } catch (e) { /* not available */ }

// ---------- Pipeline ----------
// With several faces in shot: from the camera, take the face inside the oval (nearest its centre);
// from an upload, take the largest face.
function pickFace(faces, oval) {
  const info = faces.map((f, i) => {
    const cx = (f[234].x + f[454].x) / 2, cy = (f[10].y + f[152].y) / 2;
    const size = Math.hypot(f[454].x - f[234].x, f[454].y - f[234].y);
    const d = oval ? Math.hypot((cx - oval.cx) / oval.rx, (cy - oval.cy) / oval.ry) : 0;
    return { i, size, d, inside: oval ? d <= 1 : true };
  });
  if (!oval) return info.sort((a, b) => b.size - a.size)[0];
  const inside = info.filter((f) => f.inside).sort((a, b) => a.d - b.d);
  return inside[0] || info.sort((a, b) => a.d - b.d)[0];
}

async function run(img, oval = null, preset = null) {
  if (!landmarker) return setStatus("The model is still loading. One moment.", true);
  stage.classList.add("scanning");
  const deep = scanMode === "deep";
  const steps = ["Resolving 478 landmarks…", "Levelling and normalising the portrait…", ...(deep ? ["Mapping your hair, pixel by pixel…", "Reading hair length, texture and hairline…"] : []), "Reading skin in CIELAB space…", "Sampling hair, iris and lip colour…", "Calibrating scale to the iris…", "Ranking every cut against your face…"];

  setStatus(steps[0]); setProgress(12);
  await wait(500);
  let lm = null, multiNote = "";
  if (preset) {
    lm = preset.lm;
    multiNote = preset.faces > 1 ? `${preset.faces} faces in shot. Analysing the one in the oval.` : "";
  } else {
    let res;
    try { res = landmarker.detect(img); } catch (e) { console.error(e); }
    const faces = res?.faceLandmarks || [];
    const pick = faces.length ? pickFace(faces, oval) : null;
    lm = pick ? faces[pick.i] : null;
    stage.dataset.faceIndex = pick ? pick.i : "";
    multiNote = faces.length > 1 ? (oval ? (pick.inside ? `${faces.length} faces in shot. Analysing the one in the oval.` : `${faces.length} faces in shot and none fully in the oval. Analysing the closest one.`) : `${faces.length} faces in this photo. Analysing the largest.`) : "";
  }
  if (!lm) {
    stage.classList.remove("scanning"); setProgress(0);
    return setStatus("No face was found. Try a brighter, front-facing portrait with your full face visible.", true);
  }

  try { drawOverlay(stage, img, lm); } catch (e) { console.error(e); }
  let hair = null, hairMask = null;
  if (deep) {
    setStatus("Loading the hair model…");
    try { hairMask = await segmentHair(img); if (hairMask) hair = analyzeHair(img, lm, hairMask); } catch (e) { console.error(e); }
    // Tint only this person's hair (other people's hair in the photo is ignored)
    if (hairMask) { try { addHairTint(stage, maskImage(hair?.mask || hairMask)); } catch (e) { console.error(e); } }
  }
  for (let i = 1; i < steps.length; i++) { setStatus(steps[i]); setProgress(12 + i * (84 / steps.length)); await wait(420); }

  let r;
  try {
    r = analyzeFace(img, lm, { frames: preset?.frames || 1 }); r.source = { img, lm };
    if (hair && !hair.none) {
      r.hair = hair;
      if (hair.thirds) { r.geo.thirds = hair.thirds; r.geo.hairlineMeasured = true; }
    } else if (deep) r.hair = hair || { none: true, failed: !hairMask };
  } catch (e) {
    console.error(e);
    stage.classList.remove("scanning"); setProgress(0);
    return setStatus("The portrait could not be analysed. Please try another image.", true);
  }
  r.intake = intake;
  r.skinUnread = !skinQuality(r).ok; // skin-based advice is held back unless the photo is good enough
  last = r;
  stage.classList.remove("scanning");
  stage.classList.add("done"); setTimeout(() => stage.classList.remove("done"), 2200);
  try { addChips(stage, r); } catch (e) { console.error(e); }
  setProgress(100);
  renderReport(r);
  window.dispatchEvent(new CustomEvent("clearsky:report"));
  moveReminder();
  setStatus(multiNote ? `Your report is ready. ${multiNote}` : "Your report is ready.");
  await wait(300);
  // Results take the screen: the scan controls fold away, with "Scan again" on the report.
  $("studio").classList.add("is-done");
  $("report").scrollIntoView({ block: "start" });
  setTimeout(() => setProgress(0), 1200);
}

// After a check-in is logged, the reminder email moves to a week from that day (9 am local).
function moveReminder() {
  try {
    if (!reminderOn()) return;
    const e = JSON.parse(localStorage.getItem("clearsky.checkins.v1") || "{}").entries || [], last = e[e.length - 1];
    if (!last || Date.now() - last.t > 6e4 * 5) return; // only if this scan was just logged
    const d = new Date(last.t); d.setHours(9, 0, 0, 0);
    setReminder(true, d.getTime() + 7 * 864e5);
  } catch { /* storage blocked */ }
}
addEventListener("clearsky:logged", moveReminder);

// ---------- Rendering ----------
function renderReport(r) {
  $("report").hidden = false;
  const now = new Date();
  const no = String(Math.floor(1000 + Math.random() * 9000));
  $("reportMeta").textContent = `No. ${no} — ${now.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`;
  $("confidence").innerHTML = `Capture confidence <b>${r.confidence}%</b>`;

  drawPortrait(r);

  const issues = $("issues");
  issues.hidden = !r.issues.length;
  if (r.issues.length) issues.textContent = `Capture notes: ${r.issues.join("; ")}. Re-scan in better conditions for a more precise reading.`;

  const g = r.geo, sc = r.scale;
  const figs = [
    ["Symmetry", g.symmetry.toFixed(1), "/100"],
    ["Canthal tilt", `${g.canthal >= 0 ? "+" : "−"}${Math.abs(g.canthal).toFixed(1)}`, "°"],
    sc.valid ? ["Pupillary distance", sc.pd.toFixed(1), "mm"] : ["Eye spacing", g.eyeSpacing.toFixed(2), ""],
    sc.valid ? ["Face width", sc.faceWidth.toFixed(0), "mm"] : ["Width-to-height", g.fwhr.toFixed(2), ""],
  ];
  $("keyfigs").innerHTML = figs.map(([k, v, u]) => `<div><dt>${k}</dt><dd>${v}<small>${u}</small></dd></div>`).join("");

  const KEYS = ["Facial symmetry", "Canthal tilt", "Jaw contour", "Width-to-height"];
  const rows = measurementTable(g, sc);
  const pos = (m, v) => Math.max(0, Math.min(100, ((v - m.min) / (m.max - m.min)) * 100));
  const word = { within: "Typical", above: "Above typical", below: "Below typical", check: "Check" };
  $("measureKeys").innerHTML = rows.filter((m) => KEYS.includes(m.label)).map((m) => `
    <div class="mkey">
      <p class="mkey-label">${m.label}</p>
      <p class="mkey-val">${m.fmt}<small>${m.unit}</small></p>
      <div class="range"><span class="band" style="left:${pos(m, m.range[0])}%;width:${pos(m, m.range[1]) - pos(m, m.range[0])}%"></span><span class="dot" data-left="${pos(m, m.value)}"></span></div>
      <p class="mkey-note ${m.status.toLowerCase()}">${word[m.status.toLowerCase()] || m.status}</p>
    </div>`).join("");
  $("measureTable").innerHTML = gate(rows.filter((m) => !KEYS.includes(m.label)), 3, (m, lk) => {
    const T = (t) => (lk ? scramble(t) : t);
    return `<div class="row">
      <div class="name">${T(m.label)}<small>${T(m.note)}</small></div>
      <div class="val">${T(m.fmt)}<small>${m.unit}</small></div>
      <div class="range"><span class="band" style="left:${lk ? 30 : pos(m, m.range[0])}%;width:${lk ? 30 : pos(m, m.range[1]) - pos(m, m.range[0])}%"></span><span class="dot" data-left="${lk ? 50 : pos(m, m.value)}"></span></div>
      <div class="status-tag ${lk ? "" : m.status}">${lk ? "•••" : m.status}</div>
    </div>`;
  });

  $("skinGrid").innerHTML = r.skinUnread ? `<p class="muted">Not read from this photo. Skin readings need a close, sharp, evenly lit photo; see Check-in above for what to change.</p>` : skinTable(r.skin).map((s) => `
    <article>
      <div class="top"><h4>${s.label}</h4><span class="word">${s.words[s.level]}</span></div>
      <div class="meter">${[0, 1, 2].map((i) => `<i class="${i <= s.level ? "on" : ""}"></i>`).join("")}</div>
      <small>${s.note} · ${s.value} ${s.unit}</small>
    </article>`).join("");

  try { renderCheckin($("checkin"), r); } catch (e) { console.error(e); }
  renderHair(r);
  renderRecommendations(r);
  requestAnimationFrame(() => setTimeout(() => document.querySelectorAll(".range .dot").forEach((d) => (d.style.left = d.dataset.left + "%")), 400));
}

function renderHair(r) {
  const el = $("hairBlock");
  const h = r.hair;
  el.hidden = !h;
  if (!h) return;
  const body = $("hairRead");
  if (h.none) {
    body.innerHTML = `<p class="muted">${h.failed ? "The hair model couldn't load, so this report uses the light scan." : "We couldn't find enough hair in this photo to read it. Haircuts are ranked on your face alone."}</p>`;
    return;
  }
  const chip = (list, cur, kind) => list.map((t, i) => `<button type="button" class="hr-chip${i === cur ? " on" : ""}" data-${kind}="${i}">${t}</button>`).join("");
  body.innerHTML = `
    <div class="hr-grid">
      <div class="hr-tile"><p class="mkey-label">Length</p><p class="hr-val">${h.length}</p><p class="mkey-note">${h.tied ? "Looks tied back. Set your real length below." : "Measured from where it falls at the sides"}</p></div>
      <div class="hr-tile"><p class="mkey-label">Texture</p><p class="hr-val">${h.texture}</p><p class="mkey-note">From strand direction. Correct it below if it's off.</p></div>
      <div class="hr-tile"><p class="mkey-label">Forehead</p><p class="hr-val">${h.foreheadPct ? h.foreheadPct.toFixed(0) + "%" : "—"}</p><p class="mkey-note">${h.foreheadPct ? "of face height, from your real hairline" : "Hairline hidden"}</p></div>
      <div class="hr-tile"><p class="mkey-label">Temples</p><p class="hr-val">${h.receding ? "Receding" : "Full"}</p><p class="mkey-note">${h.receding ? "Cuts with some fringe are ranked higher" : "Hair coverage at the corners is even"}</p></div>
    </div>
    <div class="hr-fix">
      <p class="label">Your real length</p><div class="hr-chips">${chip(LENGTHS, h.len, "len")}</div>
      <p class="label">Your texture</p><div class="hr-chips">${chip(TEXTURES, h.textureIdx, "tex")}</div>
    </div>`;
  body.querySelectorAll("[data-len]").forEach((b) => b.addEventListener("click", () => { h.len = +b.dataset.len; h.length = LENGTHS[h.len]; h.tied = false; renderHair(r); renderRecommendations(r); }));
  body.querySelectorAll("[data-tex]").forEach((b) => b.addEventListener("click", () => { h.textureIdx = +b.dataset.tex; h.texture = TEXTURES[h.textureIdx]; renderHair(r); renderRecommendations(r); }));
}

function renumber() {
  const R = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  [...document.querySelectorAll("#report .block")].filter((b) => !b.hidden).forEach((b, i) => { const n = b.querySelector(".numeral-sm"); if (n) n.textContent = R[i]; });
}

function renderRecommendations(r) {
  const rep = buildReport(r, stylePref);
  renumber();
  try { renderPlan($("plan"), rep.regimen); renderShop($("shop"), rep.regimen); } catch (e) { console.error(e); }
  try { renderEssentials(document.querySelector(".principles"), r, rep); } catch (e) { console.error(e); }
  const aiBlock = $("aiHair").closest(".block");
  aiBlock.hidden = !CONFIG.hairAiEndpoint; // the AI preview only shows once it's actually set up
  try { if (r.source && CONFIG.hairAiEndpoint) initAiHair($("aiHair"), r.source.img, rep, r.source.lm, r, stylePref); } catch (e) { console.error(e); }
  try { renderBarber($("barber"), rep, r); } catch (e) { console.error(e); }
  saveSnapshot(r, rep);
  try { renderSummary(r, rep); } catch (e) { console.error(e); }
  const shareBtn = $("shareBtn"); if (shareBtn) shareBtn.onclick = () => shareResults(rep, shareBtn).catch(console.error);
  $("shapeName").textContent = rep.shape.name;
  $("shapePath").setAttribute("d", rep.shape.path);
  $("summary").textContent = rep.summary;

  $("priorities").innerHTML = rep.priorities.map((p) => `<li><div><h4>${p.title}</h4><p>${p.text}</p></div></li>`).join("");

  const li = (i, lk) => lk ? `<li><span class="item-text">${scramble(i.text)}</span><span class="why">${scramble(i.why)}</span></li>` : `<li><span class="item-text">${i.text}</span><span class="why">${i.why}</span></li>`;

  $("swatches").innerHTML = rep.colour.swatches.map((s) => `<div class="swatch"><div class="drop" style="--c:${s.hex}"></div><strong>${s.label}</strong><small>${s.note}</small></div>`).join("");
  $("palette").innerHTML = gate(rep.colour.palette, 3, (c, lk) => `<span class="pal"><i style="--c:${lk ? "#c9d3de" : c.hex}"></i>${lk ? scramble(c.name) : c.name}</span>`);
  $("colourLines").innerHTML = gate(rep.colour.lines, 1, li);

  const group = (s) => `
    <div class="rec-group">
      <h4>${s.title}</h4>
      <p class="label">${s.lead}</p>
      <ul>${s.title === "Lifestyle" ? s.items.map((i) => li(i)).join("") : gate(s.title === "Hair" ? padHair(s.items, rep) : s.items, 1, li)}</ul>
    </div>`;
  const secs = rep.sections.filter((s) => s.items.length);
  const frames = secs.find((s) => s.title === "Frames");
  const main = secs.filter((s) => s.title === "Hair");
  const more = secs.filter((s) => s.title !== "Hair" && s.title !== "Frames");
  // Glasses are only suggested to Premium users who ask for them; most people don't wear any.
  const glasses = frames ? group({ ...frames, title: "Glasses", lead: "If you wear them: frames sized to your face" })
    : "";
  $("recs").innerHTML = main.map(group).join("") + glasses + (more.length ? `
    <details class="more-drop">
      <summary><span>More recommendations</span><small>${more.map((s) => s.title).join(", ")}</small><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></summary>
      ${more.map(group).join("")}
    </details>` : "");
}

// Show a few more locked rows than the short list, so the hidden ranking feels as deep as it is.
function padHair(items, rep) {
  const extra = rep.hairOrder.filter((n) => !items.some((i) => i.text.includes(n))).slice(0, 3).map((n) => ({ text: n, why: "Ranked against your jaw, face length and forehead proportions." }));
  return [...items, ...extra];
}

function drawPortrait(r) {
  const c = $("portrait");
  const src = r.aligned, A = r.points;
  // Crop around the face (normalised space: face width 400px centred at x=300)
  const top = Math.max(0, A[10].y - 110), bottom = Math.min(src.height, A[152].y + 70);
  const h = bottom - top, w = Math.min(src.width, h * 0.8), left = (src.width - w) / 2;
  c.width = w * 2; c.height = h * 2;
  const ctx = c.getContext("2d");
  ctx.scale(2, 2);
  ctx.drawImage(src, left, top, w, h, 0, 0, w, h);
  // Soft porcelain wash for a consistent tone
  

  const P = (i) => ({ x: A[i].x - left, y: A[i].y - top });
  // Light wireframe and feature contours
  const edges = (pairs, style, wdt) => {
    ctx.strokeStyle = style; ctx.lineWidth = wdt; ctx.beginPath();
    for (let k = 0; k < pairs.length; k += 2) { const a = P(pairs[k]), b = P(pairs[k + 1]); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
  };
  if (A.length >= 468) { edges(SPARSE, "rgba(255,255,255,0.45)", 0.6); edges(CONT, "rgba(255,255,255,0.7)", 0.8); }
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 0.7;
  ctx.setLineDash([2, 4]);
  const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  // Thirds
  [10, 9, 2, 152].forEach((i) => line({ x: P(234).x - 10, y: P(i).y }, { x: P(454).x + 10, y: P(i).y }));
  // Midline + widths
  line(P(10), P(152));
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(201, 221, 240, 0.95)";
  line(P(234), P(454)); line(P(172), P(397));
  line(P(33), P(133)); line(P(362), P(263));
  // Landmark points
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  [10, 9, 2, 152, 234, 454, 172, 397, 33, 133, 362, 263, 61, 291, 129, 358, 105, 334, 468, 473].forEach((i) => {
    const p = P(i); ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill();
  });
}

// ---------- Nav: compact on scroll + active section ----------
const navEl = document.getElementById("nav");
const onScroll = () => navEl?.classList.toggle("scrolled", scrollY > 12);
addEventListener("scroll", onScroll, { passive: true }); onScroll();
const navLinks = [...document.querySelectorAll(".nav nav a")];
const spy = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
  });
}, { rootMargin: "-45% 0px -50% 0px" });
navLinks.forEach((a) => { const t = document.querySelector(a.getAttribute("href")); if (t) spy.observe(t); });

// Preselect the haircut list from the start questions
if (intake?.cuts) document.querySelector(`.segmented button[data-style="${intake.cuts}"]`)?.click();
