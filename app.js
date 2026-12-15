// Clearsky — controller. Model runs in-browser via WebAssembly; nothing is uploaded.
import { FaceLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { analyzeFace } from "./analysis.js";
import { buildReport, measurementTable, skinTable } from "./engine.js";
import { harmony, renderHarmony } from "./harmony.js";
import { initProgress, refreshProgress, saveScan } from "./progress.js";
import { initPreview } from "./preview.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage"), video = $("video"), photo = $("photo");
const statusEl = $("status"), progressBar = $("progress").firstElementChild;
const camBtn = $("camBtn"), captureBtn = $("captureBtn"), fileInput = $("fileInput");

let landmarker = null, stream = null, stylePref = "neutral", last = null;

const setStatus = (msg, err = false) => { statusEl.textContent = msg; statusEl.classList.toggle("error", err); };
const setProgress = (p) => (progressBar.style.width = `${p}%`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Model ----------
(async function loadModel() {
  setProgress(15);
  try {
    const fileset = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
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

captureBtn.addEventListener("click", () => {
  if (!video.videoWidth) return;
  // Capture only what is visible in the frame (the video is shown with object-fit: cover),
  // so people standing outside the frame are never in the photo.
  const vw = video.videoWidth, vh = video.videoHeight;
  const sr = stage.getBoundingClientRect();
  const k = Math.max(sr.width / vw, sr.height / vh);
  const cw = Math.round(sr.width / k), ch = Math.round(sr.height / k);
  const sx = Math.round((vw - cw) / 2), sy = Math.round((vh - ch) / 2);
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  c.getContext("2d").drawImage(video, sx, sy, cw, ch, 0, 0, cw, ch); // raw frame; display stays mirrored via CSS
  // Where the oval sits, in the captured image's own (unmirrored) coordinates
  const or = stage.querySelector(".cam-oval").getBoundingClientRect();
  const ocx = (or.left + or.width / 2 - sr.left) / sr.width;
  const oval = {
    cx: stage.classList.contains("mirror") ? 1 - ocx : ocx,
    cy: (or.top + or.height / 2 - sr.top) / sr.height,
    rx: or.width / 2 / sr.width, ry: or.height / 2 / sr.height,
  };
  stopCamera();
  photo.onload = () => { show("photo"); run(photo, oval); };
  photo.src = c.toDataURL("image/jpeg", 0.95);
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

function show(kind) {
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

// ---------- Progress timeline ----------
const saveBtn = $("saveBtn");
saveBtn.addEventListener("click", async () => {
  if (!last || saveBtn.disabled) return;
  saveBtn.disabled = true; saveBtn.textContent = "Saving…";
  try {
    await saveScan(last, harmony(last, stylePref));
    saveBtn.textContent = "Saved to timeline ✓";
    await refreshProgress({ scroll: true });
  } catch (e) {
    console.error(e); saveBtn.disabled = false; saveBtn.textContent = "Save to timeline";
    setStatus("This browser could not save the scan. Private browsing can block saving.", true);
  }
});
try { initProgress(); } catch (e) { console.error(e); }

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

async function run(img, oval = null) {
  if (!landmarker) return setStatus("The model is still loading. One moment.", true);
  stage.classList.add("scanning");
  const steps = ["Resolving 478 landmarks…", "Levelling and normalising the portrait…", "Reading skin in CIELAB space…", "Sampling hair, iris and lip colour…", "Calibrating scale to the iris…", "Ranking 42 styles against your face…"];

  setStatus(steps[0]); setProgress(12);
  await wait(500);
  let res;
  try { res = landmarker.detect(img); } catch (e) { console.error(e); }
  const faces = res?.faceLandmarks || [];
  const pick = faces.length ? pickFace(faces, oval) : null;
  const lm = pick ? faces[pick.i] : null;
  stage.dataset.faceIndex = pick ? pick.i : "";
  const multiNote = faces.length > 1 ? (oval ? (pick.inside ? `${faces.length} faces in shot. Analysing the one in the oval.` : `${faces.length} faces in shot and none fully in the oval. Analysing the closest one.`) : `${faces.length} faces in this photo. Analysing the largest.`) : "";
  if (!lm) {
    stage.classList.remove("scanning"); setProgress(0);
    return setStatus("No face was found. Try a brighter, front-facing portrait with your full face visible.", true);
  }

  for (let i = 1; i < steps.length; i++) { setStatus(steps[i]); setProgress(12 + i * 16); await wait(420); }

  let r;
  try { r = analyzeFace(img, lm); } catch (e) {
    console.error(e);
    stage.classList.remove("scanning"); setProgress(0);
    return setStatus("The portrait could not be analysed. Please try another image.", true);
  }
  last = r;
  stage.classList.remove("scanning");
  setProgress(100);
  renderReport(r);
  setStatus(multiNote ? `Your report is ready. ${multiNote}` : "Your report is ready.");
  await wait(300);
  $("report").scrollIntoView({ behavior: "smooth" });
  setTimeout(() => setProgress(0), 1200);
}

// ---------- Rendering ----------
function renderReport(r) {
  $("report").hidden = false;
  saveBtn.disabled = false; saveBtn.textContent = "Save to timeline";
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

  $("measureTable").innerHTML = measurementTable(g, sc).map((m) => {
    const pos = (v) => Math.max(0, Math.min(100, ((v - m.min) / (m.max - m.min)) * 100));
    return `<div class="row">
      <div class="name">${m.label}<small>${m.note}</small></div>
      <div class="val">${m.fmt}<small>${m.unit}</small></div>
      <div class="range"><span class="band" style="left:${pos(m.range[0])}%;width:${pos(m.range[1]) - pos(m.range[0])}%"></span><span class="dot" data-left="${pos(m.value)}"></span></div>
      <div class="status-tag ${m.status}">${m.status}</div>
    </div>`;
  }).join("");

  $("skinGrid").innerHTML = skinTable(r.skin).map((s) => `
    <article>
      <div class="top"><h4>${s.label}</h4><span class="word">${s.words[s.level]}</span></div>
      <div class="meter">${[0, 1, 2].map((i) => `<i class="${i <= s.level ? "on" : ""}"></i>`).join("")}</div>
      <small>${s.note} · ${s.value} ${s.unit}</small>
    </article>`).join("");

  renderRecommendations(r);
  requestAnimationFrame(() => setTimeout(() => document.querySelectorAll(".range .dot").forEach((d) => (d.style.left = d.dataset.left + "%")), 400));
}

function renderRecommendations(r) {
  const hm = harmony(r, stylePref);
  renderHarmony($("harmony"), hm);
  try { initPreview($("preview"), r, hm); } catch (e) { console.error(e); }
  const rep = buildReport(r, stylePref);
  $("shapeName").textContent = rep.shape.name;
  $("shapePath").setAttribute("d", rep.shape.path);
  $("summary").textContent = rep.summary;

  $("priorities").innerHTML = rep.priorities.map((p) => `<li><div><h4>${p.title}</h4><p>${p.text}</p></div></li>`).join("");

  const li = (i) => `<li><span class="item-text">${i.text}</span><span class="why">${i.why}</span></li>`;
  $("amList").innerHTML = rep.regimen.am.map(li).join("");
  $("pmList").innerHTML = rep.regimen.pm.map(li).join("");

  $("swatches").innerHTML = rep.colour.swatches.map((s) => `<div class="swatch"><div class="drop" style="--c:${s.hex}"></div><strong>${s.label}</strong><small>${s.note}</small></div>`).join("");
  $("palette").innerHTML = rep.colour.palette.map((c) => `<span class="pal"><i style="--c:${c.hex}"></i>${c.name}</span>`).join("");
  $("colourLines").innerHTML = rep.colour.lines.map(li).join("");

  $("recs").innerHTML = rep.sections.filter((s) => s.items.length).map((s) => `
    <div class="rec-group">
      <h4>${s.title}</h4>
      <p class="label">${s.lead}</p>
      <ul>${s.items.map(li).join("")}</ul>
    </div>`).join("");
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
const onScroll = () => navEl.classList.toggle("scrolled", scrollY > 12);
addEventListener("scroll", onScroll, { passive: true }); onScroll();
const navLinks = [...document.querySelectorAll(".nav nav a")];
const spy = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
  });
}, { rootMargin: "-45% 0px -50% 0px" });
navLinks.forEach((a) => { const t = document.querySelector(a.getAttribute("href")); if (t) spy.observe(t); });
