// Clearsky — haircut try-on. Draws a haircut onto the user's own photo, on-device.
// The hair is built from the 478 landmarks: its shape is placed relative to the hairline, temples,
// ears and jaw, then filled with thousands of strands that follow the cut's direction, in the user's
// own hair colour. Existing hair can be painted out using the background beside the head.

const TW = 640, TH = 800, FW = 250; // working canvas; face width scaled to 250px
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Shape vocabulary, in face-width units measured from the hairline centre (y down)
// vol: crown height · side: half-width at temple · len: where the sides end · fringe · fade · flow origin
export const STYLES = [
  { id: "buzz", name: "Buzz cut", vol: 0.3, side: 0.53, len: "ear", fringe: "none", fade: 0.2, tex: "stubble", flow: "crown", strand: 0.03 },
  { id: "crew", name: "Short crew cut", vol: 0.35, side: 0.55, len: "ear", fringe: "up", fade: 0.55, tex: "short", flow: "front", strand: 0.07 },
  { id: "midfade", name: "Mid fade with a textured top", vol: 0.41, side: 0.555, len: "ear", fringe: "crop-light", fade: 0.8, tex: "textured", flow: "crown", strand: 0.1 },
  { id: "quiff", name: "Textured quiff with a low taper", vol: 0.44, side: 0.56, len: "ear", fringe: "quiff", fade: 0.45, tex: "textured", flow: "front", strand: 0.16 },
  { id: "crop", name: "Forward textured crop (French crop)", vol: 0.37, side: 0.56, len: "ear", fringe: "crop", fade: 0.65, tex: "textured", flow: "crown", strand: 0.1 },
  { id: "sidepart", name: "Classic side part, scissor-cut", vol: 0.39, side: 0.58, len: "ear", fringe: "part", fade: 0.25, tex: "smooth", flow: "part", strand: 0.18 },
  { id: "curtainm", name: "Curtain fringe at medium length", vol: 0.38, side: 0.63, len: "jaw", fringe: "curtain", fade: 0, tex: "smooth", flow: "crown", strand: 0.32 },
  { id: "pixie", name: "Pixie cut with volume on top", vol: 0.41, side: 0.57, len: "earmid", fringe: "swept", fade: 0.15, tex: "textured", flow: "part", strand: 0.16 },
  { id: "bob", name: "Chin-length bob", vol: 0.37, side: 0.68, len: "jaw", fringe: "none-part", fade: 0, tex: "smooth", flow: "crown", strand: 0.5 },
  { id: "curtainf", name: "Curtain fringe with face-framing layers", vol: 0.37, side: 0.64, len: "collar", fringe: "curtain", fade: 0, tex: "smooth", flow: "crown", strand: 0.6 },
  { id: "blunt", name: "Full blunt fringe", vol: 0.37, side: 0.64, len: "collar", fringe: "blunt", fade: 0, tex: "smooth", flow: "crown", strand: 0.6 },
  { id: "long", name: "Long layers falling past the collarbone", vol: 0.37, side: 0.62, len: "long", fringe: "none-part", fade: 0, tex: "wavy", flow: "crown", strand: 0.75 },
];
export const COLOURS = [
  { id: "own", name: "Your colour" },
  { id: "black", name: "Black", rgb: [28, 24, 22] },
  { id: "dark", name: "Dark brown", rgb: [58, 40, 30] },
  { id: "brown", name: "Brown", rgb: [96, 66, 44] },
  { id: "light", name: "Light brown", rgb: [140, 102, 70] },
  { id: "blonde", name: "Blonde", rgb: [196, 160, 112] },
  { id: "platinum", name: "Platinum", rgb: [222, 210, 190] },
];

// Seeded random, so the same cut draws the same way every time
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- geometry from landmarks ----------
function frame(img, lm) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const P = lm.map((p) => ({ x: p.x * W, y: p.y * H }));
  const roll = Math.atan2(P[263].y - P[33].y, P[263].x - P[33].x);
  const c = { x: (P[234].x + P[454].x) / 2, y: (P[234].y + P[454].y) / 2 };
  const s = FW / dist(P[234], P[454]), cos = Math.cos(-roll), sin = Math.sin(-roll);
  const T = P.map((p) => { const dx = p.x - c.x, dy = p.y - c.y; return { x: (dx * cos - dy * sin) * s + TW / 2, y: (dx * sin + dy * cos) * s + 430 }; });
  // background colour on each side: the photo's outer 5% strips over its top 60%
  const probe = document.createElement("canvas"); probe.width = 60; probe.height = 60;
  const pc = probe.getContext("2d", { willReadFrequently: true });
  pc.drawImage(img, 0, 0, W, H * 0.6, 0, 0, 60, 60);
  const pd = pc.getImageData(0, 0, 60, 60).data;
  const strip = (x0) => { let r = 0, g = 0, b = 0, n = 0; for (let y = 0; y < 60; y++) for (let xx = x0; xx < x0 + 3; xx++) { const i = (y * 60 + xx) * 4; r += pd[i]; g += pd[i + 1]; b += pd[i + 2]; n++; } return [r / n, g / n, b / n]; };
  const bg = roll < 0 ? [strip(0), strip(57)] : [strip(0), strip(57)];
  const base = document.createElement("canvas"); base.width = TW; base.height = TH;
  const x = base.getContext("2d", { willReadFrequently: true });
  const ug = x.createLinearGradient(0, 0, TW, 0);
  ug.addColorStop(0, `rgb(${bg[0].map(Math.round).join(",")})`); ug.addColorStop(1, `rgb(${bg[1].map(Math.round).join(",")})`);
  x.fillStyle = ug; x.fillRect(0, 0, TW, TH);
  x.translate(TW / 2, 430); x.scale(s, s); x.rotate(-roll); x.drawImage(img, -c.x, -c.y); x.setTransform(1, 0, 0, 1, 0, 0);
  return { base, T, bg };
}

function anchors(T) {
  const cx = (T[234].x + T[454].x) / 2;
  const hairY = T[10].y - (T[9].y - T[10].y) * 0.8; // the mesh stops partway up the forehead
  return {
    cx, hairY, u: FW,
    eyeY: (T[33].y + T[263].y) / 2, browY: (T[105].y + T[334].y) / 2,
    templeY: (T[162].y + T[389].y) / 2, earY: (T[234].y + T[454].y) / 2,
    jawY: (T[172].y + T[397].y) / 2, chinY: T[152].y,
    headW: Math.hypot(T[356].x - T[127].x, T[356].y - T[127].y) / 2 / FW,
    earL: T[234], earR: T[454], templeL: T[162], templeR: T[389],
    faceL: [127, 234, 93, 132, 58, 172, 136, 150].map((i) => T[i]),
    faceR: [356, 454, 323, 361, 288, 397, 365, 379].map((i) => T[i]),
    silhouette: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109].map((i) => T[i]),
  };
}

// ---------- hair shape ----------
// Smooth closed curve through points (Catmull-Rom → Bézier)
function spline(p, pts, start = true) {
  if (start) p.moveTo(pts[0].x, pts[0].y); else p.lineTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    p.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
  }
}
function hairPath(st, a) {
  const { cx, hairY, u } = a, P = (x, y) => ({ x: cx + x * u, y });
  const lenY = { ear: a.templeY + (a.earY - a.templeY) * 0.35, earmid: a.earY, jaw: a.jawY + 0.1 * u, collar: a.chinY + 0.6 * u, long: a.chinY + 1.2 * u }[st.len];
  const short = st.len === "ear" || st.len === "earmid";
  // the head is about as wide as the temples; hair adds its thickness on top
  const thick = st.side - 0.5, hw = Math.max(0.46, a.headW) + thick;
  const top = hairY - st.vol * u, lift = st.fringe === "quiff" ? 0.08 * u : st.fringe === "up" ? 0.035 * u : 0;
  const crownY = top - lift;
  // dome: an ellipse over the skull from the temple to the crown, with any front lift added
  const ry = a.templeY - top, right = [];
  for (let k = 1; k <= 6; k++) {
    const th = (Math.PI / 2) * (1 - k / 7); // from near the top to the side
    const bump = lift * Math.sin(th) ** 4;
    right.push(P(hw * Math.cos(th), a.templeY - ry * Math.sin(th) - bump));
  }
  right.push(P(hw, a.templeY));
  const sideDown = short
    ? [P(hw * 0.97, lenY)]
    : st.len === "jaw" ? [P(hw * 1.01, a.earY), P(hw * 1.03, lenY)]
    : [P(hw * 1.0, a.earY), P(hw * 0.98 + 0.02, a.chinY), P(hw * 1.04, lenY)];
  const leftUp = [...sideDown.map((q) => ({ x: 2 * cx - q.x, y: q.y })).reverse(), ...right.slice().reverse().map((q) => ({ x: 2 * cx - q.x, y: q.y }))];
  const arc = [...leftUp, P(0, crownY), ...right, ...sideDown];
  const p = new Path2D();
  spline(p, arc);
  // inner edge, back up from the right bottom: the face edge, the fringe, then down the left
  const inset = -0.012 * u; // tuck the hair just over the face edge so no gap shows
  if (short) {
    p.lineTo(a.templeR.x - 0.01 * u, lenY);
    p.lineTo(a.templeR.x - 0.015 * u, a.templeY);
    p.quadraticCurveTo(a.templeR.x - 0.03 * u, hairY + 0.06 * u, cx + 0.4 * u, hairY + 0.03 * u);
  } else {
    if (lenY > a.chinY) p.lineTo(a.faceR.at(-1).x + inset + 0.07 * u, lenY);
    a.faceR.filter((q) => q.y < lenY - 2).sort((m, n) => n.y - m.y).forEach((q) => p.lineTo(q.x + inset, q.y));
  }
  fringe(p, st, a, (v) => cx + v * u, (v) => hairY + v * u);
  if (short) {
    p.quadraticCurveTo(a.templeL.x + 0.03 * u, hairY + 0.06 * u, a.templeL.x + 0.015 * u, a.templeY);
    p.lineTo(a.templeL.x + 0.01 * u, lenY);
  } else {
    a.faceL.filter((q) => q.y < lenY - 2).sort((m, n) => m.y - n.y).forEach((q) => p.lineTo(q.x - inset, q.y));
    if (lenY > a.chinY) p.lineTo(a.faceL.at(-1).x - inset - 0.07 * u, lenY);
  }
  p.closePath();
  return { p, lenY, short, crownY, hw };
}

function fringe(p, st, a, X, Y) {
  const browGap = (a.browY - a.hairY) / a.u - 0.06;
  switch (st.fringe) {
    case "crop": p.quadraticCurveTo(X(0.25), Y(0.2), X(0), Y(0.17)); p.quadraticCurveTo(X(-0.25), Y(0.2), X(-0.43), Y(0.04)); break;
    case "crop-light": p.quadraticCurveTo(X(0.22), Y(0.1), X(0), Y(0.08)); p.quadraticCurveTo(X(-0.22), Y(0.1), X(-0.43), Y(0.02)); break;
    case "blunt": p.lineTo(X(0.44), Y(browGap)); p.lineTo(X(-0.44), Y(browGap)); break;
    case "curtain": p.quadraticCurveTo(X(0.36), Y(browGap * 0.9), X(0.05), Y(0.02)); p.lineTo(X(-0.05), Y(0.02)); p.quadraticCurveTo(X(-0.36), Y(browGap * 0.9), X(-0.5), Y((a.eyeY - a.hairY) / a.u)); break;
    case "swept": p.quadraticCurveTo(X(0.3), Y(0.02), X(0.1), Y(0.06)); p.quadraticCurveTo(X(-0.15), Y(browGap * 0.75), X(-0.46), Y(browGap * 0.6)); break;
    case "part": p.quadraticCurveTo(X(0.2), Y(-0.04), X(0), Y(-0.02)); p.quadraticCurveTo(X(-0.25), Y(0.0), X(-0.43), Y(0.04)); break;
    case "quiff": p.quadraticCurveTo(X(0.2), Y(-0.05), X(0), Y(-0.04)); p.quadraticCurveTo(X(-0.2), Y(-0.05), X(-0.43), Y(0.04)); break;
    case "up": p.quadraticCurveTo(X(0.2), Y(-0.015), X(0), Y(-0.01)); p.quadraticCurveTo(X(-0.2), Y(-0.015), X(-0.43), Y(0.04)); break;
    default: p.quadraticCurveTo(X(0.22), Y(-0.03), X(0), Y(0.0)); p.quadraticCurveTo(X(-0.22), Y(-0.03), X(-0.43), Y(0.04)); // natural hairline
  }
}

// ---------- painting out the current hair ----------
function faceRegion(ctx, a) {
  // the face below the temples from the silhouette, then a full forehead up to the hairline
  // silhouette order runs 389 → down the right side → chin → up the left side → 162
  const lower = a.silhouette.slice(6, 33);
  const L = a.templeL, R = a.templeR, u = a.u;
  ctx.beginPath();
  lower.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.bezierCurveTo(L.x + 0.01 * u, a.hairY + 0.02 * u, a.cx - 0.3 * u, a.hairY - 0.03 * u, a.cx, a.hairY - 0.03 * u);
  ctx.bezierCurveTo(a.cx + 0.3 * u, a.hairY - 0.03 * u, R.x - 0.01 * u, a.hairY + 0.02 * u, R.x, R.y);
  ctx.closePath();
}
function eraseHair(base, a, lenY) {
  const ctx = base.getContext("2d", { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, TW, TH), d = img.data;
  const m = document.createElement("canvas"); m.width = TW; m.height = TH;
  const mx = m.getContext("2d");
  mx.filter = "blur(5px)"; mx.fillStyle = "#fff";
  mx.beginPath(); mx.ellipse(a.cx, a.hairY + 0.1 * a.u, 0.92 * a.u, 1.0 * a.u, 0, 0, Math.PI * 2); mx.fill();
  mx.globalCompositeOperation = "destination-out";
  faceRegion(mx, a); mx.fill();
  mx.lineWidth = 0.08 * a.u; mx.lineJoin = "round"; mx.stroke(); // grow the protected face a little past the blur
  // keep the ears and everything from the jaw down
  for (const e of [a.earL, a.earR]) { mx.beginPath(); mx.ellipse(e.x + Math.sign(e.x - a.cx) * 0.06 * a.u, e.y - 0.02 * a.u, 0.11 * a.u, 0.2 * a.u, 0, 0, Math.PI * 2); mx.fill(); }
  mx.fillRect(0, a.jawY - 0.05 * a.u, TW, TH);
  const md = mx.getImageData(0, 0, TW, TH).data;
  // per row, blend between background colours sampled beside the head on each side
  const [Lc, Rc] = a.bg, xl = a.cx - 1.05 * a.u, xr = a.cx + 1.05 * a.u;
  let seed = 9; const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 3;
  for (let y = 0; y < Math.min(TH, a.jawY + 10); y++) {
    for (let x = 0; x < TW; x++) {
      const i = (y * TW + x) * 4, k = md[i + 3] / 255; if (k < 0.01) continue;
      const t = Math.max(0, Math.min(1, (x - xl) / (xr - xl)));
      const nz = noise();
      d[i] = d[i] * (1 - k) + (Lc[0] + (Rc[0] - Lc[0]) * t + nz) * k;
      d[i + 1] = d[i + 1] * (1 - k) + (Lc[1] + (Rc[1] - Lc[1]) * t + nz) * k;
      d[i + 2] = d[i + 2] * (1 - k) + (Lc[2] + (Rc[2] - Lc[2]) * t + nz) * k;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ---------- strands ----------
function paintHair(out, st, a, colour, seed) {
  const { p, lenY, short, crownY, hw } = hairPath(st, a);
  const L = document.createElement("canvas"); L.width = TW; L.height = TH;
  const x = L.getContext("2d");
  const [r, g, b] = colour, shade = (k, al) => `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},${al})`;
  const top = crownY;

  // base mass with soft shading: darker at the roots and sides, a highlight band near the crown
  x.save(); x.clip(p);
  const gr = x.createLinearGradient(0, top, 0, lenY);
  gr.addColorStop(0, shade(0.8, 1)); gr.addColorStop(0.3, shade(0.9, 1)); gr.addColorStop(0.6, shade(0.72, 1)); gr.addColorStop(1, shade(0.6, 1));
  x.fillStyle = gr; x.fillRect(0, 0, TW, TH);
  const side = x.createRadialGradient(a.cx, a.hairY, a.u * 0.2, a.cx, a.hairY, a.u * 0.75);
  side.addColorStop(0, "rgba(0,0,0,0)"); side.addColorStop(1, "rgba(0,0,0,0.28)");
  x.fillStyle = side; x.fillRect(0, 0, TW, TH);

  // strands follow the cut's direction
  const rnd = rng(seed), bounds = { x0: a.cx - 0.8 * a.u, x1: a.cx + 0.8 * a.u, y0: top - 4, y1: lenY };
  const origin = st.flow === "front" ? { x: a.cx, y: a.hairY + 0.2 * a.u } : st.flow === "part" ? { x: a.cx + 0.22 * a.u, y: a.hairY - st.vol * 0.75 * a.u } : { x: a.cx, y: a.hairY - st.vol * 0.55 * a.u };
  const dir = (px, py) => {
    let dx = px - origin.x, dy = py - origin.y;
    if (st.flow === "front") { dy = Math.min(dy, -Math.abs(dx) * 0.2 - 4); }
    if (py > a.templeY) { const k = Math.min(1, (py - a.templeY) / (0.4 * a.u)); dx *= 1 - k * 0.85; dy = dy * (1 - k) + Math.abs(dy + 1) * k + 20 * k; }
    const n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n];
  };
  const count = st.tex === "stubble" ? 0 : Math.round(3500 + st.strand * 6000);
  const segLen = Math.max(4, st.strand * a.u * 0.28);
  for (let i = 0; i < count; i++) {
    const px = bounds.x0 + rnd() * (bounds.x1 - bounds.x0), py = bounds.y0 + rnd() * (bounds.y1 - bounds.y0);
    if (!x.isPointInPath(p, px, py)) continue;
    const tone = rnd() < 0.3 ? 0.5 + rnd() * 0.3 : 0.9 + rnd() * 0.55;
    x.strokeStyle = shade(tone, 0.12 + rnd() * 0.28); x.lineWidth = 0.35 + rnd() * 0.7;
    x.beginPath(); x.moveTo(px, py);
    let qx = px, qy = py, [vx, vy] = dir(px, py);
    const wave = st.tex === "wavy" ? 0.5 : st.tex === "textured" ? 0.35 : 0.12;
    for (let s = 0; s < 4; s++) {
      const [nx, ny] = dir(qx, qy), j = (rnd() - 0.5) * wave;
      vx = vx * 0.5 + nx * 0.5 - ny * j; vy = vy * 0.5 + ny * 0.5 + nx * j;
      const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n;
      qx += vx * segLen; qy += vy * segLen; x.lineTo(qx, qy);
    }
    x.stroke();
  }
  // short hair and buzz cuts: fine stubble grain
  if (short) {
    const grain = st.tex === "stubble" ? 9000 : 3500;
    for (let i = 0; i < grain; i++) {
      const px = bounds.x0 + rnd() * (bounds.x1 - bounds.x0), py = bounds.y0 + rnd() * (bounds.y1 - bounds.y0);
      if (!x.isPointInPath(p, px, py)) continue;
      x.fillStyle = shade(0.45 + rnd() * 0.9, 0.35); x.fillRect(px, py, 1.2, 1.2);
    }
  }
  // soft sheen across the upper hair, the way light catches it
  x.globalCompositeOperation = "soft-light";
  const sh = x.createRadialGradient(a.cx - 0.12 * a.u, top + (a.hairY - top) * 0.45, 2, a.cx - 0.12 * a.u, top + (a.hairY - top) * 0.45, hw * a.u * 0.9);
  sh.addColorStop(0, "rgba(255,255,255,0.55)"); sh.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = sh; x.fillRect(0, 0, TW, TH);
  x.globalCompositeOperation = "source-over";
  x.restore();

  // wispy outer edge: fine strands that cross the outline, so it never reads as a cut-out
  if (st.tex !== "stubble") {
    for (let i = 0; i < 900; i++) {
      const px = bounds.x0 + rnd() * (bounds.x1 - bounds.x0), py = bounds.y0 + rnd() * (bounds.y1 - bounds.y0);
      if (!x.isPointInPath(p, px, py) || x.isPointInPath(p, px + 9, py) && x.isPointInPath(p, px - 9, py) && x.isPointInPath(p, px, py - 9) && x.isPointInPath(p, px, py + 9)) continue;
      const [vx, vy] = dir(px, py), ln = 6 + rnd() * 10;
      x.strokeStyle = shade(0.7 + rnd() * 0.6, 0.2 + rnd() * 0.25); x.lineWidth = 0.4 + rnd() * 0.5;
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + vx * ln * 0.5 + (rnd() - 0.5) * 4, py + vy * ln * 0.5, px + vx * ln, py + vy * ln); x.stroke();
    }
  }

  // fades: the sides thin out toward the ear so skin shows through
  if (st.fade > 0) {
    x.globalCompositeOperation = "destination-out";
    const f0 = a.templeY - 0.1 * a.u * st.fade, f1 = a.earY + 0.02 * a.u;
    for (const sgn of [-1, 1]) {
      const g2 = x.createLinearGradient(0, f0, 0, f1);
      g2.addColorStop(0, "rgba(0,0,0,0)"); g2.addColorStop(1, `rgba(0,0,0,${0.35 + st.fade * 0.6})`);
      x.fillStyle = g2;
      const xa = sgn < 0 ? 0 : a.cx + 0.43 * a.u, xb = sgn < 0 ? a.cx - 0.43 * a.u : TW;
      x.fillRect(xa, f0, xb - xa, TH);
    }
    x.globalCompositeOperation = "source-over";
  }

  // soft edge: blur the layer's outline slightly, then draw it
  const soft = document.createElement("canvas"); soft.width = TW; soft.height = TH;
  const sx = soft.getContext("2d");
  sx.filter = "blur(1.2px)"; sx.drawImage(L, 0, 0); sx.filter = "none";
  sx.globalAlpha = 0.65; sx.drawImage(L, 0, 0); // keep strand detail crisp inside
  const o = out.getContext("2d");
  // contact shadow on the forehead under a fringe
  if (["crop", "blunt", "curtain", "swept", "crop-light"].includes(st.fringe)) {
    o.save(); o.filter = "blur(10px)"; o.globalAlpha = 0.22; o.translate(0, 8); o.fillStyle = "#000"; o.fill(p); o.restore();
  }
  o.drawImage(soft, 0, 0);
}

// ---------- public API ----------
export function makeTryOn(img, lm, ownRgb) {
  const { base, T, bg } = frame(img, lm);
  const a = anchors(T); a.bg = bg;
  const cache = new Map();
  return {
    a,
    render(styleId, colourId, hide, canvas) {
      const st = STYLES.find((s) => s.id === styleId);
      const rgb = colourId === "own" ? ownRgb : COLOURS.find((c) => c.id === colourId).rgb;
      const key = `${hide}|${st.len}`;
      if (!cache.has(key)) {
        const b = document.createElement("canvas"); b.width = TW; b.height = TH;
        b.getContext("2d").drawImage(base, 0, 0);
        if (hide) eraseHair(b, a, hairPath(st, a).lenY);
        cache.set(key, b);
      }
      canvas.width = TW; canvas.height = TH;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(cache.get(key), 0, 0);
      paintHair(canvas, st, a, rgb, 7 + STYLES.indexOf(st) * 101);
      return canvas;
    },
    original(canvas) { canvas.width = TW; canvas.height = TH; canvas.getContext("2d").drawImage(base, 0, 0); return canvas; },
  };
}

export function initTryOn(el, img, lm, r, rep) {
  const own = r.colour?.hair?.rgb || [70, 52, 40];
  const t = makeTryOn(img, lm, own);
  const order = rep.hairOrder || [];
  const rankOf = (name) => { const i = order.indexOf(name); return i < 0 ? null : i + 1; };
  const sorted = [...STYLES].sort((p, q) => (rankOf(p.name) ?? 99) - (rankOf(q.name) ?? 99));
  let style = sorted[0].id, colour = "own", hide = true;
  el.innerHTML = `
    <div class="to-stage">
      <canvas class="to-after"></canvas><canvas class="to-before"></canvas>
      <button class="to-hold" type="button">Hold to see original</button>
    </div>
    <div class="to-side">
      <p class="label">Cuts, ranked for your face</p>
      <div class="to-styles">${sorted.map((s) => { const k = rankOf(s.name); return `<button type="button" class="to-style" data-id="${s.id}"><b>${s.name}</b>${k ? `<span>#${k} of 22</span>` : ""}</button>`; }).join("")}</div>
      <p class="label">Colour</p>
      <div class="to-colours">${COLOURS.map((c) => { const rgb = c.rgb || own; return `<button type="button" class="to-colour" data-id="${c.id}" title="${c.name}" aria-label="${c.name}" style="--c:rgb(${rgb.join(",")})"><i></i><span>${c.name}</span></button>`; }).join("")}</div>
      <label class="to-hide"><input type="checkbox" checked /> <span>Paint out my current hair</span></label>
      <p class="to-note">A preview, not a photo: it works best with hair pulled back and a plain background. Your barber can adapt any cut to your hair type.</p>
    </div>`;
  const after = el.querySelector(".to-after"), before = el.querySelector(".to-before");
  t.original(before);
  const draw = () => {
    t.render(style, colour, hide, after);
    el.querySelectorAll(".to-style").forEach((b) => b.classList.toggle("on", b.dataset.id === style));
    el.querySelectorAll(".to-colour").forEach((b) => b.classList.toggle("on", b.dataset.id === colour));
  };
  el.querySelectorAll(".to-style").forEach((b) => b.addEventListener("click", () => { style = b.dataset.id; draw(); }));
  el.querySelectorAll(".to-colour").forEach((b) => b.addEventListener("click", () => { colour = b.dataset.id; draw(); }));
  el.querySelector(".to-hide input").addEventListener("change", (e) => { hide = e.target.checked; draw(); });
  const hold = el.querySelector(".to-hold"), stageEl = el.querySelector(".to-stage");
  const show = (v) => stageEl.classList.toggle("orig", v);
  hold.addEventListener("pointerdown", () => show(true));
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => hold.addEventListener(ev, () => show(false)));
  draw();
}
