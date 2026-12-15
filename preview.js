// Clearsky — "Preview your fixes". Simulates realistic results of the changeable fixes on the user's own
// levelled portrait, on-device. Regions come from the 478 landmarks. Haircuts, beards and frames are not simulated.

const SIL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_L = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_R = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const LOWER_L = [33, 7, 163, 144, 145, 153, 154, 155, 133];
const LOWER_R = [263, 249, 390, 373, 374, 380, 381, 382, 362];
const BROW_L = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_R = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const BROW_LOW_L = [46, 53, 52, 65, 55], BROW_LOW_R = [276, 283, 282, 295, 285];
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const NOSTRILS = [98, 97, 2, 326, 327, 294, 278, 344, 440, 275, 4, 45, 220, 115, 48, 64];
const TZONE = [109, 10, 338, 297, 299, 9, 168, 6, 197, 195, 5, 4, 1, 274, 275, 45, 44, 1, 69, 67];

export const FIXES = [
  { key: "redness", label: "Calm redness", fix: "Skin routine for redness" },
  { key: "texture", label: "Smooth texture", fix: "Smooth surface texture" },
  { key: "undereye", label: "Brighten under-eyes", fix: "Brighten the under-eye" },
  { key: "shine", label: "Matte T-zone", fix: "Control T-zone shine" },
  { key: "brows", label: "Clean up brows", fix: "Brow shape and position" },
];

// ---------- masks ----------
function maskCanvas(w, h, draw, blur) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.filter = `blur(${blur}px)`; x.fillStyle = "#fff"; x.strokeStyle = "#fff";
  draw(x); return x.getImageData(0, 0, w, h).data;
}
const poly = (x, P, idx, close = true) => { x.beginPath(); idx.forEach((i, k) => (k ? x.lineTo(P[i].x, P[i].y) : x.moveTo(P[i].x, P[i].y))); if (close) x.closePath(); };
const eyeW = (P) => (Math.hypot(P[33].x - P[133].x, P[33].y - P[133].y) + Math.hypot(P[263].x - P[362].x, P[263].y - P[362].y)) / 2;

function buildMasks(P, w, h) {
  const ew = eyeW(P);
  const skin = maskCanvas(w, h, (x) => {
    poly(x, P, SIL); x.fill();
    x.globalCompositeOperation = "destination-out"; x.lineWidth = ew * 0.28; x.lineJoin = "round";
    for (const r of [EYE_L, EYE_R, BROW_L, BROW_R, LIPS, NOSTRILS]) { poly(x, P, r); x.fill(); x.stroke(); }
  }, 7);
  const under = maskCanvas(w, h, (x) => {
    for (const lid of [LOWER_L, LOWER_R]) {
      x.beginPath();
      lid.forEach((i, k) => (k ? x.lineTo(P[i].x, P[i].y + ew * 0.08) : x.moveTo(P[i].x, P[i].y + ew * 0.08)));
      [...lid].reverse().forEach((i, k) => { const t = k / (lid.length - 1), sag = Math.sin(Math.PI * t) * ew * 0.42 + ew * 0.12; x.lineTo(P[i].x, P[i].y + sag); });
      x.closePath(); x.fill();
    }
  }, 9);
  const tzone = maskCanvas(w, h, (x) => { poly(x, P, TZONE); x.fill(); x.lineWidth = ew * 0.5; x.stroke(); }, 14);
  const brow = maskCanvas(w, h, (x) => {
    for (const low of [BROW_LOW_L, BROW_LOW_R]) {
      x.beginPath();
      low.forEach((i, k) => (k ? x.lineTo(P[i].x, P[i].y + ew * 0.05) : x.moveTo(P[i].x, P[i].y + ew * 0.05)));
      [...low].reverse().forEach((i) => x.lineTo(P[i].x, P[i].y + ew * 0.24));
      x.closePath(); x.fill();
    }
  }, 4);
  return { skin, under, tzone, brow };
}

// ---------- colour ----------
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fi = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
const gam = (c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(v * 255))); };
function toLab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const X = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047), Y = f(R * 0.2126 + G * 0.7152 + B * 0.0722), Z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
function toRgb(L, a, b) {
  const y = (L + 16) / 116, X = fi(a / 500 + y) * 0.95047, Y = fi(y), Z = fi(y - b / 200) * 1.08883;
  return [gam(X * 3.2406 - Y * 1.5372 - Z * 0.4986), gam(-X * 0.9689 + Y * 1.8758 + Z * 0.0415), gam(X * 0.0557 - Y * 0.204 + Z * 1.057)];
}

// ---------- render ----------
export function makePreview(r) {
  const src = r.aligned, w = src.width, h = src.height, P = r.points;
  const base = src.getContext("2d").getImageData(0, 0, w, h);
  const blurOf = (px) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.filter = `blur(${px}px)`; x.drawImage(src, 0, 0); return x.getImageData(0, 0, w, h).data; };
  const M = buildMasks(P, w, h), soft = blurOf(5), heal = blurOf(9);

  // Typical cheek colour, so redness is pulled toward the person's own even tone, not a generic one
  let aSum = 0, n = 0;
  for (let i = 0; i < w * h; i += 7) { const k = i * 4; if (M.skin[k + 3] > 200) { aSum += toLab(base.data[k], base.data[k + 1], base.data[k + 2])[1]; n++; } }
  const aMed = n ? aSum / n : 12;
  const aTarget = Math.min(aMed, 11);

  return function render(on, canvas) {
    const out = new ImageData(new Uint8ClampedArray(base.data), w, h), d = out.data;
    const anyLab = on.redness || on.undereye || on.shine;
    for (let p = 0, k = 0; p < w * h; p++, k += 4) {
      const ms = M.skin[k + 3] / 255, mb = on.brows ? M.brow[k + 3] / 255 : 0;
      if (ms < 0.01 && mb < 0.01) continue;
      let R = d[k], G = d[k + 1], B = d[k + 2];
      if (on.texture && ms > 0) { const t = ms * 0.55; R += (soft[k] - R) * t; G += (soft[k + 1] - G) * t; B += (soft[k + 2] - B) * t; }
      if (mb > 0) { const t = mb * 0.8; R += (heal[k] - R) * t; G += (heal[k + 1] - G) * t; B += (heal[k + 2] - B) * t; }
      if (anyLab && ms > 0) {
        let [L, A, Bb] = toLab(Math.round(R), Math.round(G), Math.round(B));
        if (on.redness) { const excess = Math.max(0, A - aTarget); A -= excess * 0.6 * ms; }
        if (on.undereye) { const mu = M.under[k + 3] / 255; L += mu * 6; Bb -= mu * 1.5 * (Bb < 0 ? 1 : 0); A -= mu * 1; }
        if (on.shine) { const mt = M.tzone[k + 3] / 255; if (L > 78) L = 78 + (L - 78) * (1 - 0.65 * mt); }
        [R, G, B] = toRgb(L, A, Bb);
      }
      d[k] = R; d[k + 1] = G; d[k + 2] = B;
    }
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").putImageData(out, 0, 0);
    return canvas;
  };
}

// Before/after slider + toggles + projected score
export function initPreview(el, r, h) {
  const render = makePreview(r);
  const relevant = new Set(h.fixes.map((x) => x.title));
  const skinLvl = { redness: r.skin.redness > 16.5 || r.skin.rednessRel > 3, texture: r.skin.reliableTexture && r.skin.texture > 1.8, undereye: r.skin.underEye > 6, shine: r.skin.shine > 2.5 };
  const on = Object.fromEntries(FIXES.map((x) => [x.key, relevant.has(x.fix) || !!skinLvl[x.key]]));
  if (!Object.values(on).some(Boolean)) on.texture = true;

  el.innerHTML = `
    <div class="pv-stage"><canvas class="pv-before"></canvas><canvas class="pv-after"></canvas>
      <div class="pv-handle" aria-hidden="true"><i></i></div>
      <span class="pv-tag l">Now</span><span class="pv-tag r">With fixes</span></div>
    <div class="pv-side">
      <p class="label">Fixes to preview</p>
      <div class="pv-chips">${FIXES.map((x) => `<label class="pv-chip"><input type="checkbox" data-k="${x.key}" ${on[x.key] ? "checked" : ""}/><span>${x.label}</span></label>`).join("")}</div>
      <div class="pv-score"><span>Estimated Harmony with these fixes</span><b id="pvScore"></b></div>
      <p class="pv-note">A simulation of realistic results after 8–12 weeks, applied to your own photo. Haircuts, beards and frames aren't simulated; see Recommendations for those. Drag the line to compare.</p>
    </div>`;
  const before = el.querySelector(".pv-before"), after = el.querySelector(".pv-after"), stage = el.querySelector(".pv-stage");
  before.width = r.aligned.width; before.height = r.aligned.height;
  before.getContext("2d").drawImage(r.aligned, 0, 0);
  let split = 0.5;
  const setSplit = (v) => { split = Math.max(0.03, Math.min(0.97, v)); stage.style.setProperty("--split", `${split * 100}%`); };
  setSplit(0.5);
  const update = () => {
    render(on, after);
    const gain = FIXES.filter((x) => on[x.key]).map((x) => h.fixes.find((f2) => f2.title === x.fix)).filter(Boolean);
    const lo = h.score + gain.reduce((t, g) => t + g.gain[0], 0), hi = h.score + gain.reduce((t, g) => t + g.gain[1], 0);
    el.querySelector("#pvScore").textContent = lo === hi ? `${Math.min(99, lo)}` : `${Math.min(99, lo)}–${Math.min(99, hi)}`;
  };
  el.querySelectorAll(".pv-chip input").forEach((c) => c.addEventListener("change", () => { on[c.dataset.k] = c.checked; update(); }));
  const drag = (e) => { const b = stage.getBoundingClientRect(); setSplit((e.clientX - b.left) / b.width); };
  stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); drag(e); });
  stage.addEventListener("pointermove", (e) => e.buttons && drag(e));
  update();
}
