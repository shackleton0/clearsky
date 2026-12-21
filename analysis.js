// Clearsky analysis engine.
// Takes an image + 478 MediaPipe landmarks and returns geometry, skin and scale readings.
// Everything is computed locally from pixels and landmark positions.

const ALIGN_W = 600, ALIGN_H = 760, FACE_W = 400; // normalized face: cheekbone width = 400px
const SHARP_MIN = 12; // Laplacian variance below this = too soft to read texture (calibrated on test portraits)
const IRIS_MM = 11.7; // average human horizontal iris diameter, used as a ruler

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const mean = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
const deg = (r) => (r * 180) / Math.PI;
const angleAt = (a, v, b) => {
  const v1 = { x: a.x - v.x, y: a.y - v.y }, v2 = { x: b.x - v.x, y: b.y - v.y };
  return deg(Math.acos((v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y))));
};

// ---------- Color ----------
const LIN = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
function toLab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = fLab(X), fy = fLab(Y), fz = fLab(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

// Sample a square patch: mean Lab, fine-texture (high-pass) deviation, highlight fraction
function patch(img, c, r, detectShine = false) {
  const { data, width } = img;
  const x0 = Math.round(c.x - r), y0 = Math.round(c.y - r), n = Math.round(r * 2);
  const L = new Float32Array(n * n);
  const C = new Float32Array(n * n);
  let sL = 0, sA = 0, sB = 0, hi = 0, sr = 0, sg = 0, sb = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = ((y0 + y) * width + (x0 + x)) * 4;
      const [l, a, b] = toLab(data[i], data[i + 1], data[i + 2]);
      sr += data[i]; sg += data[i + 1]; sb += data[i + 2];
      L[y * n + x] = l; C[y * n + x] = Math.hypot(a, b); sL += l; sA += a; sB += b;
    }
  }
  const N = n * n;
  // Specular highlights: locally bright, desaturated pixels (relative to this patch)
  if (detectShine) {
    const m = sL / N;
    for (let i = 0; i < N; i++) if (L[i] > m + 14 && C[i] < 12) hi++;
  }
  // High-pass: residual against a 7x7 box blur isolates texture from lighting gradients
  const k = 3; let res = 0, cnt = 0;
  for (let y = k; y < n - k; y++) {
    for (let x = k; x < n - k; x++) {
      let s = 0;
      for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) s += L[(y + dy) * n + x + dx];
      const d = L[y * n + x] - s / 49;
      res += d * d; cnt++;
    }
  }
  return { L: sL / N, a: sA / N, b: sB / N, rgb: [sr / N, sg / N, sb / N].map(Math.round), texture: Math.sqrt(res / cnt), highlight: hi / N };
}

// ---------- 3D pose correction ----------
// MediaPipe gives every landmark a depth (z) on the same scale as x. Turning or tilting the head
// changes the 2D projection (a 15° tilt moves the jaw angle by ~6° and the lower third by ~3 points),
// so geometry is measured on a copy rotated back to face the camera. A level head reads +11.5° on the
// forehead-to-chin depth axis, which is kept as the neutral pose.
const PITCH_NEUTRAL = 11.5;
function rotate3D(P, pitchDeg, yawDeg) {
  const n = P.length, c = { x: 0, y: 0, z: 0 };
  for (const p of P) { c.x += p.x / n; c.y += p.y / n; c.z += p.z / n; }
  const a = (pitchDeg * Math.PI) / 180, b = (yawDeg * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return P.map((p) => {
    let x = p.x - c.x, y = p.y - c.y, z = p.z - c.z;
    [y, z] = [y * ca - z * sa, y * sa + z * ca];
    [x, z] = [x * cb + z * sb, -x * sb + z * cb];
    return { x: x + c.x, y: y + c.y, z: z + c.z };
  });
}
const yawOf = (P) => deg(Math.atan2(P[454].z - P[234].z, P[454].x - P[234].x));
const pitchOf = (P) => deg(Math.atan2(P[152].z - P[10].z, P[152].y - P[10].y)) - PITCH_NEUTRAL;
function frontalize(raw) {
  const yaw = yawOf(raw), pitch = pitchOf(raw);
  const noYaw = rotate3D(raw, 0, yaw);
  return { pts: rotate3D(noYaw, -pitchOf(noYaw), 0), yaw: -yaw, pitch };
}

// Level and scale 2D points to the normalised frame
function align2D(P) {
  const roll = Math.atan2(P[263].y - P[33].y, P[263].x - P[33].x);
  const center = lerp(P[234], P[454], 0.5), s = FACE_W / dist(P[234], P[454]);
  const cos = Math.cos(-roll), sin = Math.sin(-roll);
  return P.map((p) => { const dx = p.x - center.x, dy = p.y - center.y; return { x: (dx * cos - dy * sin) * s + ALIGN_W / 2, y: (dx * sin + dy * cos) * s + 330 }; });
}

// Sharpness: variance of the Laplacian over the cheeks and forehead of the aligned portrait
function sharpness(pix, A) {
  const { data, width } = pix, eyeW = (dist(A[33], A[133]) + dist(A[263], A[362])) / 2;
  const boxes = [lerp(A[50], A[234], 0.35), lerp(A[280], A[454], 0.35), lerp(A[151], A[9], 0.35)];
  const g = (x, y) => { const i = (y * width + x) * 4; return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114; };
  let s = 0, s2 = 0, n = 0;
  const r = Math.round(Math.max(12, eyeW * 0.4));
  for (const c of boxes) for (let y = Math.round(c.y - r); y < c.y + r; y++) for (let x = Math.round(c.x - r); x < c.x + r; x++) {
    const v = 4 * g(x, y) - g(x - 1, y) - g(x + 1, y) - g(x, y - 1) - g(x, y + 1);
    s += v; s2 += v * v; n++;
  }
  return n ? s2 / n - (s / n) ** 2 : 0;
}

// ---------- Main ----------
export function analyzeFace(image, landmarks, opts = {}) {
  const W = image.naturalWidth || image.videoWidth || image.width;
  const H = image.naturalHeight || image.videoHeight || image.height;
  const raw = landmarks.map((p) => ({ x: p.x * W, y: p.y * H, z: (p.z || 0) * W }));

  // Align: rotate so the eye line is level and scale to a fixed face width
  const roll = Math.atan2(raw[263].y - raw[33].y, raw[263].x - raw[33].x);
  const center = lerp(raw[234], raw[454], 0.5);
  const rawFaceW = dist(raw[234], raw[454]);
  const s = FACE_W / rawFaceW;
  const cos = Math.cos(-roll), sin = Math.sin(-roll);
  const A = raw.map((p) => {
    const dx = p.x - center.x, dy = p.y - center.y;
    return { x: (dx * cos - dy * sin) * s + ALIGN_W / 2, y: (dx * sin + dy * cos) * s + 330 };
  });

  const canvas = document.createElement("canvas");
  canvas.width = ALIGN_W; canvas.height = ALIGN_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#eef4fa"; ctx.fillRect(0, 0, ALIGN_W, ALIGN_H);
  ctx.translate(ALIGN_W / 2, 330); ctx.scale(s, s); ctx.rotate(-roll);
  ctx.drawImage(image, -center.x, -center.y);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const pix = ctx.getImageData(0, 0, ALIGN_W, ALIGN_H);

  // Geometry and scale are measured on the pose-corrected (frontalised) landmarks
  const hasDepth = raw.some((p) => p.z !== 0);
  const front = hasDepth ? frontalize(raw) : { pts: raw, yaw: 0, pitch: 0 };
  const G = align2D(front.pts);
  const geo = geometry(G);
  const skin = skinReading(A, pix);
  const sharp = sharpness(pix, A);
  skin.sharpness = sharp;
  skin.reliableTexture = rawFaceW >= 260 && sharp >= SHARP_MIN;
  skin.faceW = rawFaceW; skin.sharpMin = SHARP_MIN;
  const scale = scaleReading(G);
  const colour = colourReading(A, pix, skin);

  // Capture quality / confidence
  const issues = [];
  let confidence = 100;
  const { yaw, pitch } = front;

  // Pose is corrected in 3D above. Past ~22° of tilt or ~25° of turn, parts of the jaw and cheek
  // are hidden from the camera, so those readings are held back instead of guessed.
  const tooClose = rawFaceW / W > 0.62;
  geo.uncertain = [];
  if (Math.abs(pitch) > 22) {
    geo.uncertain.push("Jaw contour", "Lower third", "Upper third", "Chin to philtrum");
    confidence -= 15;
    issues.push(`head tilted about ${Math.abs(pitch).toFixed(0)}° up or down, too far to correct, so jaw and lower-face readings were held back. Keep your chin level`);
  } else if (Math.abs(pitch) > 6) {
    confidence -= 3;
    issues.push(`head tilted ${Math.abs(pitch).toFixed(0)}° (corrected in 3D)`);
  }
  if (Math.abs(yaw) > 25) {
    geo.uncertain.push("Facial symmetry", "Jaw contour", "Width-to-height", "Eye spacing");
    confidence -= 15;
    issues.push(`face turned about ${Math.abs(yaw).toFixed(0)}° to one side, too far to correct. Face the camera`);
  } else if (Math.abs(yaw) > 6) {
    confidence -= 3;
    issues.push(`face turned ${Math.abs(yaw).toFixed(0)}° (corrected in 3D)`);
  }
  if (sharp < SHARP_MIN) { confidence -= 10; issues.push("photo is soft or blurred, so skin texture was not read. Hold still or wipe the lens"); }
  if (opts.frames > 1) issues.push(`landmarks averaged over ${opts.frames} frames`);
  if (tooClose) {
    geo.uncertain.push("Jaw contour", "Nose width", "Width-to-height");
    confidence -= 10;
    issues.push("camera very close, which distorts the nose and jaw. Hold the phone at arm's length");
  }
  geo.uncertain = [...new Set(geo.uncertain)];
  geo.jawUncertain = geo.uncertain.includes("Jaw contour");
  if (Math.abs(deg(roll)) > 10) { confidence -= 8; issues.push(`head tilted ${Math.abs(deg(roll)).toFixed(0)}° (auto-corrected)`); }
  if (skin.lightBalance > 10) { confidence -= 12; issues.push("uneven lighting across the face"); }
  if (skin.brightness < 38) { confidence -= 12; issues.push("low light"); }
  if (rawFaceW < 220) { confidence -= 15; issues.push("low resolution — move closer"); }
  confidence = Math.max(40, Math.round(confidence));

  return { geo, skin, scale, colour, aligned: canvas, points: A, confidence, issues, roll: deg(roll), pose: { pitch, yaw, tooClose }, frames: opts.frames || 1 };
}

function geometry(A) {
  const fw = FACE_W;
  const length = dist(A[10], A[152]);
  const jaw = dist(A[172], A[397]);
  const fore = dist(A[54], A[284]);
  const ratio = length / fw, jawToCheek = jaw / fw, foreToCheek = fore / fw, foreToJaw = fore / jaw;

  // Thirds. The mesh stops ~55% of the way up the forehead, so the hairline is extrapolated.
  const up = (A[9].y - A[10].y) * 1.8, mid = A[2].y - A[9].y, low = A[152].y - A[2].y;
  const tot = up + mid + low;
  const thirds = [up / tot, mid / tot, low / tot];

  // Symmetry about a fitted vertical midline
  const midIdx = [10, 151, 9, 168, 6, 197, 195, 5, 4, 1, 2, 0, 17, 152];
  const mx = mean(midIdx.map((i) => A[i].x));
  const pairs = [[33, 263], [133, 362], [159, 386], [145, 374], [70, 300], [105, 334], [61, 291], [129, 358], [234, 454], [172, 397], [136, 365], [50, 280]];
  const asym = mean(pairs.map(([l, r]) => Math.hypot((mx - A[l].x) - (A[r].x - mx), A[l].y - A[r].y) / fw));
  const symmetry = Math.max(0, Math.min(100, 100 - asym * 550));

  // Eyes
  const eyeWL = dist(A[33], A[133]), eyeWR = dist(A[263], A[362]);
  const eyeW = (eyeWL + eyeWR) / 2;
  const tiltL = deg(Math.atan2(A[133].y - A[33].y, Math.abs(A[133].x - A[33].x)));
  const tiltR = deg(Math.atan2(A[362].y - A[263].y, Math.abs(A[362].x - A[263].x)));
  const canthal = (tiltL + tiltR) / 2;
  const intercanthal = dist(A[133], A[362]);
  const eyeSpacing = intercanthal / eyeW;
  const openness = (dist(A[159], A[145]) / eyeWL + dist(A[386], A[374]) / eyeWR) / 2;
  const browHeight = ((A[159].y - A[105].y) + (A[386].y - A[334].y)) / 2 / eyeW;

  // Width-to-height (bizygomatic / brow-to-upper-lip)
  const browY = (A[105].y + A[334].y) / 2;
  const fwhr = fw / (A[0].y - browY);

  // Nose, mouth, lips, chin
  const noseW = dist(A[129], A[358]);
  const noseRatio = noseW / intercanthal;
  const mouthRatio = dist(A[61], A[291]) / noseW;
  const lipRatio = dist(A[14], A[17]) / Math.max(1, dist(A[0], A[13]));
  const chinPhiltrum = dist(A[17], A[152]) / Math.max(1, dist(A[2], A[0]));

  // Jaw contour angle (frontal projection), lower = sharper
  const jawAngle = (angleAt(A[93], A[172], A[148]) + angleAt(A[323], A[397], A[377])) / 2;

  let shape;
  if (ratio > 1.42) shape = "oblong";
  else if (foreToJaw > 1.15 && jawToCheek < 0.8) shape = "heart";
  else if (foreToCheek < 0.84 && jawToCheek < 0.8) shape = "diamond";
  else if (jawToCheek > 0.86 && ratio < 1.3) shape = "square";
  else if (ratio < 1.2) shape = "round";
  else shape = "oval";

  return { shape, ratio, jawToCheek, foreToCheek, thirds, symmetry, canthal, eyeSpacing, openness, browHeight, fwhr, noseRatio, mouthRatio, lipRatio, chinPhiltrum, jawAngle };
}

// Spots and breakouts (an estimate): small clusters of pixels clearly redder than the rest of the
// patch and not brighter than it (so shine and highlights don't count). Only trusted on a close,
// sharp photo; the caller gates it the same way as texture.
function spots(img, c, r) {
  const { data, width } = img;
  const x0 = Math.round(c.x - r), y0 = Math.round(c.y - r), n = Math.round(r * 2);
  const A = new Float32Array(n * n), L = new Float32Array(n * n);
  let sa = 0, sl = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = ((y0 + y) * width + (x0 + x)) * 4;
    const [l, a] = toLab(data[i], data[i + 1], data[i + 2]);
    A[y * n + x] = a; L[y * n + x] = l; sa += a; sl += l;
  }
  const ma = sa / (n * n), ml = sl / (n * n);
  let va = 0; for (let i = 0; i < n * n; i++) va += (A[i] - ma) ** 2;
  const sd = Math.sqrt(va / (n * n));
  const thr = ma + Math.max(6, sd * 2.2);
  const mask = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) mask[i] = A[i] > thr && L[i] < ml + 4 ? 1 : 0;
  const minA = 4, maxA = Math.max(30, (r * 0.4) ** 2 * Math.PI);
  let count = 0; const st = [];
  for (let i = 0; i < n * n; i++) {
    if (mask[i] !== 1) continue;
    let area = 0; st.push(i); mask[i] = 2;
    while (st.length) {
      const j = st.pop(); area++;
      const x = j % n, y = (j / n) | 0;
      for (const k of [x > 0 ? j - 1 : -1, x < n - 1 ? j + 1 : -1, y > 0 ? j - n : -1, y < n - 1 ? j + n : -1]) if (k >= 0 && mask[k] === 1) { mask[k] = 2; st.push(k); }
    }
    if (area >= minA && area <= maxA) count++;
  }
  return count;
}

function skinReading(A, pix) {
  const eyeW = (dist(A[33], A[133]) + dist(A[263], A[362])) / 2;
  const cheekL = patch(pix, lerp(A[50], A[234], 0.35), 24);
  const cheekR = patch(pix, lerp(A[280], A[454], 0.35), 24);
  const cheekLum = (cheekL.L + cheekR.L) / 2;
  const forehead = patch(pix, lerp(A[151], A[9], 0.35), 26, true);
  const noseTip = patch(pix, A[4], 9, true);
  const noseBridge = patch(pix, lerp(A[6], A[197], 0.5), 8, true);
  const r = Math.max(6, eyeW * 0.16);
  const ueL = patch(pix, lerp(A[145], A[50], 0.32), r);
  const ueR = patch(pix, lerp(A[374], A[280], 0.32), r);

  const underEye = Math.max(0, cheekLum - (ueL.L + ueR.L) / 2);
  const cheekA = (cheekL.a + cheekR.a) / 2;
  const redness = cheekA;
  const rednessRel = cheekA - forehead.a;
  const texture = mean([cheekL.texture, cheekR.texture, forehead.texture]);
  const shine = ((forehead.highlight * 4 + noseTip.highlight + noseBridge.highlight) / 6) * 100;
  // Breakouts: spots counted on both cheeks, the forehead and the chin.
  const chin = lerp(A[17], A[152], 0.5);
  const breakouts = spots(pix, lerp(A[50], A[234], 0.35), 30) + spots(pix, lerp(A[280], A[454], 0.35), 30)
    + spots(pix, lerp(A[151], A[9], 0.35), 30) + spots(pix, chin, Math.max(14, dist(A[17], A[152]) * 0.35));

  return {
    skinRgb: cheekL.rgb.map((v, i) => Math.round((v + cheekR.rgb[i]) / 2)),
    skinLab: [cheekLum, cheekA, (cheekL.b + cheekR.b) / 2],
    underEye, redness, rednessRel, texture, shine, breakouts,
    brightness: cheekLum,
    lightBalance: Math.abs(cheekL.L - cheekR.L),
    undertone: (cheekL.b + cheekR.b) / 2 - cheekA * 0.6, // >~6 warm-leaning, <~2 cool-leaning
  };
}

function scaleReading(A) {
  const irisL = Math.max(dist(A[469], A[471]), 1), irisR = Math.max(dist(A[474], A[476]), 1);
  const mmPerPx = IRIS_MM / ((irisL + irisR) / 2);
  const pd = dist(A[468], A[473]) * mmPerPx;
  const faceWidth = FACE_W * mmPerPx;
  const valid = pd > 50 && pd < 78 && faceWidth > 110 && faceWidth < 170;
  return { valid, pd, faceWidth, mmPerPx };
}

// ---------- Colour: skin undertone, hair, iris, lips, contrast ----------
function ringSample(pix, c, r) {
  // Sample the visible lower 3/4 of the iris, avoiding the pupil and upper lid
  const { data, width } = pix; let n = 0, s = [0, 0, 0], lab = [0, 0, 0];
  for (let ang = -30; ang <= 210; ang += 6) {
    for (const rr of [0.5, 0.65, 0.8]) {
      const x = Math.round(c.x + Math.cos((ang * Math.PI) / 180) * r * rr);
      const y = Math.round(c.y + Math.sin((ang * Math.PI) / 180) * r * rr);
      const i = (y * width + x) * 4;
      const l = toLab(data[i], data[i + 1], data[i + 2]);
      if (l[0] < 8 || l[0] > 85) continue; // skip pupil and catchlights
      s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2];
      lab[0] += l[0]; lab[1] += l[1]; lab[2] += l[2]; n++;
    }
  }
  if (!n) return null;
  return { rgb: s.map((v) => Math.round(v / n)), L: lab[0] / n, a: lab[1] / n, b: lab[2] / n };
}

function colourReading(A, pix, skin) {
  const [sL, sa, sb] = skin.skinLab;
  const hue = deg(Math.atan2(sb, sa)); // skin hue angle: higher = more yellow (warm)
  const undertone = hue > 60 ? "warm" : hue < 50 ? "cool" : "neutral";
  const depth = sL > 68 ? "fair" : sL > 55 ? "light" : sL > 42 ? "medium" : sL > 30 ? "tan" : "deep";

  // Iris
  const irisR = (dist(A[469], A[471]) + dist(A[474], A[476])) / 4;
  const irisL = ringSample(pix, A[468], irisR), irisRt = ringSample(pix, A[473], irisR);
  let eye = null;
  if (irisL && irisRt) {
    eye = { rgb: irisL.rgb.map((v, i) => Math.round((v + irisRt.rgb[i]) / 2)), L: (irisL.L + irisRt.L) / 2, a: (irisL.a + irisRt.a) / 2, b: (irisL.b + irisRt.b) / 2 };
    const h = deg(Math.atan2(eye.b, eye.a)), c = Math.hypot(eye.a, eye.b);
    eye.name = eye.L < 28 && c < 14 ? "dark brown" : c < 6 ? (eye.L > 45 ? "grey" : "dark") : h > 150 || h < -60 ? (eye.L > 40 ? "blue" : "blue-grey") : h > 95 ? "green-hazel" : eye.L > 38 ? "hazel" : "brown";
  }

  // Lips (upper lip body)
  const lip = patch(pix, lerp(A[0], A[13], 0.5), 5);

  // Hair: sample above the forehead; reject if it looks like skin or background
  const hy = A[10].y - 62;
  let hair = null;
  if (hy > 12) {
    const h = patch(pix, { x: A[10].x, y: hy }, 12);
    const bg = patch(pix, { x: 24, y: Math.max(14, hy) }, 10);
    const dSkin = Math.hypot(h.L - sL, h.a - sa, h.b - sb), dBg = Math.hypot(h.L - bg.L, h.a - bg.a, h.b - bg.b);
    if (dSkin > 12 && dBg > 10) {
      hair = h;
      const c = Math.hypot(h.a, h.b);
      hair.name = h.L < 22 ? "black" : h.L < 35 ? (c > 10 ? "dark auburn" : "dark brown") : h.L < 50 ? (h.a > 10 ? "auburn" : "brown") : h.L < 65 ? (h.b > 18 ? "light brown" : "ash brown") : c > 18 ? "golden blonde" : h.L > 75 && c < 8 ? "grey or platinum" : "blonde";
    }
  }
  const contrastVal = hair ? Math.abs(sL - hair.L) : eye ? Math.abs(sL - eye.L) * 0.8 : 25;
  const contrast = contrastVal > 38 ? "high" : contrastVal > 20 ? "medium" : "low";

  return { hue, undertone, depth, contrast, contrastVal, eye, hair, lip: { rgb: lip.rgb, L: lip.L, a: lip.a, b: lip.b }, skinRgb: skin.skinRgb };
}
