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
    p.lineTo(a.templeR.x - 0.035 * u, hairY + 0.07 * u);
    p.quadraticCurveTo(a.templeR.x - 0.06 * u, hairY + 0.02 * u, cx + 0.4 * u, hairY + 0.03 * u);
  } else {
    if (lenY > a.chinY) p.lineTo(a.faceR.at(-1).x + inset + 0.07 * u, lenY);
    a.faceR.filter((q) => q.y < lenY - 2).sort((m, n) => n.y - m.y).forEach((q) => p.lineTo(q.x + inset, q.y));
  }
  fringe(p, st, a, (v) => cx + v * u, (v) => hairY + v * u);
  if (short) {
    p.quadraticCurveTo(a.templeL.x + 0.06 * u, hairY + 0.02 * u, a.templeL.x + 0.035 * u, hairY + 0.07 * u);
    p.lineTo(a.templeL.x + 0.015 * u, a.templeY);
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
  // never paint out the forehead and temples: any spot the new cut leaves uncovered shows the real photo
  mx.beginPath(); mx.moveTo(a.templeL.x + 0.02 * a.u, a.templeY); mx.lineTo(a.templeL.x + 0.05 * a.u, a.hairY + 0.01 * a.u);
  mx.lineTo(a.templeR.x - 0.05 * a.u, a.hairY + 0.01 * a.u); mx.lineTo(a.templeR.x - 0.02 * a.u, a.templeY); mx.closePath(); mx.fill();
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
// Hair is rendered the way strand-based renderers approximate it on a budget:
//  1. a flow field gives the strand direction at every pixel (from the crown or part, falling with gravity)
//  2. line-integral convolution smears noise along that flow → fine, dense, aligned strands
//  3. a height field from the hair silhouette gives a surface normal for soft volume shading
//  4. a Kajiya–Kay-style specular term gives the curved highlight band real hair shows
//  5. edges get strand-shaped transparency and long hair gets uneven, layered ends
const texCache = new Map();
function strandTexture(st, a, seed) {
  const key = st.id;
  if (texCache.has(key) && texCache.get(key).a === a) return texCache.get(key);
  const { p, lenY, short, crownY, hw } = hairPath(st, a);
  // masks: sharp, slightly soft, and a wide blur used as a height field
  const mk = (blur) => { const c = document.createElement("canvas"); c.width = TW; c.height = TH; const x = c.getContext("2d", { willReadFrequently: true }); if (blur) x.filter = `blur(${blur}px)`; x.fillStyle = "#fff"; x.fill(p); return x.getImageData(0, 0, TW, TH).data; };
  const m0 = mk(0), m1 = mk(2.6), mH = mk(16);
  let x0 = TW, x1 = 0, y0 = TH, y1 = 0;
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (m1[(y * TW + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 = Math.max(1, x0 - 2); y0 = Math.max(1, y0 - 2); x1 = Math.min(TW - 2, x1 + 2); y1 = Math.min(TH - 2, y1 + 2);

  // flow field on a 4px grid
  const origin = st.flow === "front" ? { x: a.cx, y: a.hairY + 0.22 * a.u } : st.flow === "part" ? { x: a.cx + 0.2 * a.u, y: crownY - 0.1 * a.u } : { x: a.cx, y: crownY - 0.18 * a.u };
  const dirAt = (px, py) => {
    let dx = px - origin.x, dy = py - origin.y;
    if (st.flow === "front") dy = Math.min(dy, -Math.abs(dx) * 0.25 - 6);
    // below the temples hair falls with gravity
    if (py > a.templeY - 0.05 * a.u && !(st.flow === "front" && py < a.hairY)) {
      const k = Math.min(1, (py - a.templeY + 0.05 * a.u) / (0.35 * a.u));
      const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      dx = dx * (1 - k) + Math.sign(px - a.cx) * 0.12 * k; dy = dy * (1 - k) + 1 * k;
    }
    const n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n];
  };
  const G = 4, gw = Math.ceil(TW / G) + 1, gh = Math.ceil(TH / G) + 1, FX = new Float32Array(gw * gh), FY = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const [dx, dy] = dirAt(i * G, j * G); FX[j * gw + i] = dx; FY[j * gw + i] = dy; }
  const flow = (x, y) => {
    const gx = Math.max(0, Math.min(gw - 1.001, x / G)), gy = Math.max(0, Math.min(gh - 1.001, y / G)), i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * gw + i;
    const vx = (FX[k] * (1 - fx) + FX[k + 1] * fx) * (1 - fy) + (FX[k + gw] * (1 - fx) + FX[k + gw + 1] * fx) * fy;
    const vy = (FY[k] * (1 - fx) + FY[k + 1] * fx) * (1 - fy) + (FY[k + gw] * (1 - fx) + FY[k + gw + 1] * fx) * fy;
    const n = Math.hypot(vx, vy) || 1; return [vx / n, vy / n];
  };

  // noise: fine white noise for strands plus soft clumps so strands group like real hair
  const rnd = rng(seed), N = new Float32Array(TW * TH);
  for (let i = 0; i < N.length; i++) N[i] = rnd();
  const C = new Float32Array(TW * TH);
  { const cc = document.createElement("canvas"); cc.width = TW / 8; cc.height = TH / 8; const cx = cc.getContext("2d"); const id = cx.createImageData(cc.width, cc.height); for (let i = 0; i < id.data.length; i += 4) { const v = rnd() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } cx.putImageData(id, 0, 0);
    const big = document.createElement("canvas"); big.width = TW; big.height = TH; const bx = big.getContext("2d", { willReadFrequently: true }); bx.imageSmoothingEnabled = true; bx.filter = "blur(3px)"; bx.drawImage(cc, 0, 0, TW, TH); const bd = bx.getImageData(0, 0, TW, TH).data; for (let i = 0; i < C.length; i++) C[i] = bd[i * 4] / 255; }

  // line-integral convolution along the flow
  const L = st.tex === "stubble" ? 1 : short ? 13 : st.strand > 0.4 ? 22 : 16;
  const lic = new Float32Array(TW * TH), out = { lic, m0, m1, mH, x0, x1, y0, y1, lenY, short, crownY, hw, flow, p, a };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * TW + x; if (m1[i * 4 + 3] < 2) continue;
    const cw = st.tex === "stubble" ? 0 : short ? 0.15 : 0.25;
    let sum = N[i] * (1 - cw) + C[i] * cw, w = 1;
    for (const sg of [1, -1]) {
      let px = x + 0.5, py = y + 0.5;
      for (let k = 1; k <= L; k++) {
        const [vx, vy] = flow(px, py); px += vx * sg; py += vy * sg;
        const xi = px | 0, yi = py | 0; if (xi < 0 || yi < 0 || xi >= TW || yi >= TH) break;
        const wk = 1 - k / (L + 1), j = yi * TW + xi;
        sum += (N[j] * (1 - cw) + C[j] * cw) * wk; w += wk;
      }
    }
    lic[i] = sum / w;
  }
  texCache.set(key, out);
  return out;
}

function paintHair(outCanvas, st, a, colour, seed) {
  const T = strandTexture(st, a, seed);
  const K = st.tex === "stubble" ? 1.6 : T.short ? 3.2 : 4;
  const { lic, m1, mH, x0, x1, y0, y1, lenY, short, crownY, flow, p } = T;
  const ctx = outCanvas.getContext("2d", { willReadFrequently: true });

  // buzz cuts: a scalp in the person's own skin tone under the stubble
  if (st.tex === "stubble") {
    const sk = ctx.getImageData(Math.round(a.cx - 12), Math.round(a.hairY + 0.12 * a.u), 24, 12).data;
    let r = 0, g = 0, b = 0; for (let i = 0; i < sk.length; i += 4) { r += sk[i]; g += sk[i + 1]; b += sk[i + 2]; }
    const n = sk.length / 4; ctx.save(); ctx.filter = "blur(2px)";
    ctx.fillStyle = `rgb(${Math.round(r / n * 0.9)},${Math.round(g / n * 0.86)},${Math.round(b / n * 0.84)})`; ctx.fill(p); ctx.restore();
  }
  // soft contact shadow under the hair onto skin and neck
  ctx.save(); ctx.filter = "blur(9px)"; ctx.globalAlpha = short ? 0.18 : 0.28; ctx.translate(0, 7); ctx.fillStyle = "#1a1210"; ctx.fill(p); ctx.restore();

  const img = ctx.getImageData(0, 0, TW, TH), d = img.data;
  const [r0, g0, b0] = colour;
  const lum = (0.3 * r0 + 0.59 * g0 + 0.11 * b0) / 255;
  // lighter hair shows a softer, wider highlight; dark hair a tighter, brighter one relative to its base
  const specPow = 30 + (1 - lum) * 50, specAmt = 0.35 + (1 - lum) * 0.25;
  const Lx = -0.35, Ly = -0.62, Lz = 0.7, Hn = Math.hypot(Lx, Ly, Lz + 1), Hx = Lx / Hn, Hy = Ly / Hn, Hz = (Lz + 1) / Hn;
  const rnd = rng(seed + 3);
  // uneven tips for long hair: a 1-D noise across x
  const tips = new Float32Array(TW); { let v = 0.5; for (let x = 0; x < TW; x++) { v += (rnd() - 0.5) * 0.35; v = Math.max(0, Math.min(1, v)); tips[x] = v; } }
  const fadeTop = a.templeY - 0.1 * a.u * st.fade, fadeBot = a.earY + 0.02 * a.u;

  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * TW + x, k4 = i * 4;
    let al = m1[k4 + 3] / 255; if (al < 0.01) continue;
    // strand value: stretch the convolved noise back to full contrast
    const sv = Math.max(0, Math.min(1, 0.5 + (lic[i] - 0.5) * K));
    // height field → normal
    const h = mH[k4 + 3] / 255;
    const hx = (mH[k4 + 4 + 3] - mH[k4 - 4 + 3]) / 255, hy = (mH[k4 + TW * 4 + 3] - mH[k4 - TW * 4 + 3]) / 255;
    let nx = -hx * 6, ny = -hy * 6, nz = 1; const nn = Math.hypot(nx, ny, nz); nx /= nn; ny /= nn; nz /= nn;
    const diff = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
    // tangent along the strand, projected onto the surface
    const [tx0, ty0] = flow(x, y); const td = tx0 * nx + ty0 * ny; let tx = tx0 - td * nx, ty = ty0 - td * ny, tz = -td * nz; const tn = Math.hypot(tx, ty, tz) || 1; tx /= tn; ty /= tn; tz /= tn;
    const th = tx * Hx + ty * Hy + tz * Hz, spec = Math.pow(Math.max(0, Math.sqrt(1 - th * th)), specPow) * specAmt;
    // occlusion: thinner at the edges, darker toward the inside layers and lower lengths
    const ao = 0.55 + 0.45 * Math.min(1, h * 1.25);
    const depth = y > a.earY ? 1 - Math.min(0.25, (y - a.earY) / (3 * a.u)) : 1;
    const base = (0.38 + 0.72 * sv) * (0.5 + 0.58 * diff) * ao * depth;
    const sp = spec * (0.3 + 0.8 * sv);
    const hl = (c) => Math.min(255, c * 1.25 + 70); // highlight: lighter, less saturated than the base
    let R = r0 * base + hl(r0) * sp, Gc = g0 * base + hl(g0) * sp, B = b0 * base + hl(b0) * sp;
    // strand-shaped transparency at the edge, so the outline frays instead of cutting off
    if (al < 1) al = Math.max(0, Math.min(1, al * 1.5 - 0.3 + (sv - 0.5) * 1.1));
    // layered, uneven ends on long hair
    if (!short) { const zone = 14 + tips[x] * 46; if (y > lenY - zone) al *= Math.max(0, Math.min(1, (lenY - y) / zone + (sv - 0.5) * 0.6)); }
    // fades: sides thin toward the ear and go to stubble
    if (st.fade > 0 && Math.abs(x - a.cx) > 0.42 * a.u && y > fadeTop) { const f = Math.min(1, (y - fadeTop) / (fadeBot - fadeTop)); al *= 1 - f * (0.4 + st.fade * 0.55); }
    // stubble: dots of hair over visible scalp
    if (st.tex === "stubble") al *= 0.35 + 0.5 * sv;
    const g = (rnd() - 0.5) * 6; // photo grain
    d[k4] = d[k4] * (1 - al) + Math.min(255, R + g) * al;
    d[k4 + 1] = d[k4 + 1] * (1 - al) + Math.min(255, Gc + g) * al;
    d[k4 + 2] = d[k4 + 2] * (1 - al) + Math.min(255, B + g) * al;
  }
  ctx.putImageData(img, 0, 0);

  // a few loose flyaways along the outer silhouette
  if (st.tex !== "stubble") {
    const fr = rng(seed + 11);
    ctx.save(); ctx.lineCap = "round";
    for (let n = 0; n < 70; n++) {
      const t = fr() * Math.PI, ex = a.cx + Math.cos(t) * T.hw * a.u * (0.98 + fr() * 0.04) * (fr() < 0.5 ? -1 : 1), ey = crownY + (a.templeY - crownY) * (1 - Math.sin(t)) + 2;
      const [vx, vy] = flow(ex, ey), len = 8 + fr() * 18, bend = (fr() - 0.5) * 10;
      ctx.strokeStyle = `rgba(${Math.round(r0 * 1.2)},${Math.round(g0 * 1.2)},${Math.round(b0 * 1.2)},${0.12 + fr() * 0.18})`; ctx.lineWidth = 0.5 + fr() * 0.4;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.quadraticCurveTo(ex + vx * len * 0.5 + bend, ey + vy * len * 0.5 - 4, ex + vx * len + bend * 0.5, ey + vy * len); ctx.stroke();
    }
    ctx.restore();
  }
  // match the photo's softness
  const soft = document.createElement("canvas"); soft.width = TW; soft.height = TH;
  const sx = soft.getContext("2d"); sx.filter = "blur(0.5px)"; sx.drawImage(outCanvas, 0, 0);
  ctx.save(); ctx.clip(p); ctx.globalAlpha = 0.5; ctx.drawImage(soft, 0, 0); ctx.restore();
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
  const stageBox = el.querySelector(".to-stage");
  let job = 0;
  const draw = () => {
    el.querySelectorAll(".to-style").forEach((b) => b.classList.toggle("on", b.dataset.id === style));
    el.querySelectorAll(".to-colour").forEach((b) => b.classList.toggle("on", b.dataset.id === colour));
    const mine = ++job;
    stageBox.classList.add("busy");
    // let the "Styling…" label paint before the heavier render starts
    requestAnimationFrame(() => setTimeout(() => {
      if (mine !== job) return;
      try { t.render(style, colour, hide, after); } finally { if (mine === job) stageBox.classList.remove("busy"); }
    }, 16));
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
