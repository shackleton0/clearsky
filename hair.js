// In-depth scan: reads the hair from MediaPipe's multiclass selfie segmenter
// (0 background, 1 hair, 2 body skin, 3 face skin, 4 clothes, 5 other).
// Everything runs on the device. Returns length, texture, real hairline, volume and temples.

export const SEG_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite";

export const LENGTHS = ["Buzzed", "Short", "Ear length", "Chin length", "Shoulder length", "Long"];
export const TEXTURES = ["Straight", "Wavy", "Curly", "Coily"];

// mask: { data: Uint8Array of categories, width, height } at any size; lm: normalised landmarks.
export function analyzeHair(img, lm, mask) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const P = (i) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const L = P(234), R = P(454), top = P(10), chin = P(152), brow = P(9), nose = P(2);
  const fw = Math.hypot(R.x - L.x, R.y - L.y), cx = (L.x + R.x) / 2;

  // Keep only the hair attached to THIS face. Anyone else's hair in the photo (people behind,
  // posters, pets) is a separate blob and is dropped before anything is measured.
  const own = ownHair(mask, { W, H, L, R, top, brow, chin, fw, cx, lm });
  const mw = own.width, mh = own.height, M = own.data;
  const at = (x, y) => { // category at image pixel
    const mx = Math.min(mw - 1, Math.max(0, Math.round((x / W) * (mw - 1))));
    const my = Math.min(mh - 1, Math.max(0, Math.round((y / H) * (mh - 1))));
    return M[my * mw + mx];
  };
  const step = Math.max(1, fw / 140);

  // Hair pixel count and bounding extent
  let hairPx = 0, bottom = -1, minX = Infinity, maxX = -Infinity;
  for (let y = Math.max(0, top.y - fw * 1.2); y < Math.min(H, chin.y + fw * 2.4); y += step) {
    for (let x = Math.max(0, cx - fw * 1.4); x < Math.min(W, cx + fw * 1.4); x += step) {
      if (at(x, y) !== 1) continue;
      hairPx++;
      if (y > bottom && (x < L.x + fw * 0.05 || x > R.x - fw * 0.05)) bottom = y;
      if (y < brow.y) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    }
  }
  const hairArea = hairPx * step * step / (fw * fw);
  if (hairArea < 0.04) return { none: true, mask: own };

  // Real hairline: scan up the midline band from the forehead until hair takes over
  let hairline = null;
  for (let y = brow.y; y > Math.max(0, top.y - fw * 0.9); y -= step) {
    let n = 0, h = 0;
    for (let x = cx - fw * 0.12; x <= cx + fw * 0.12; x += step) { n++; if (at(x, y) === 1) h++; }
    if (h / n > 0.5) { hairline = y; break; }
  }
  const up = hairline !== null ? brow.y - hairline : null;
  const mid = nose.y - brow.y, low = chin.y - nose.y;
  const thirds = up !== null ? [up / (up + mid + low), mid / (up + mid + low), low / (up + mid + low)] : null;

  // Temples: hair coverage in the upper forehead corners, relative to the midline hairline
  const corner = (sx) => {
    let n = 0, h = 0;
    const x0 = cx + sx * fw * 0.32, y0 = (hairline ?? top.y) + fw * 0.02;
    for (let y = y0 - fw * 0.12; y <= y0 + fw * 0.12; y += step) for (let x = x0 - fw * 0.08; x <= x0 + fw * 0.08; x += step) { n++; if (at(x, y) === 1) h++; }
    return h / Math.max(1, n);
  };
  const templeCover = (corner(-1) + corner(1)) / 2;
  const receding = hairline !== null && templeCover < 0.22;

  // Length level from how far hair falls at the sides
  const below = bottom < 0 ? -1 : (bottom - chin.y) / fw;
  let len;
  if (hairArea < 0.25 && bottom < P(234).y) len = 0;
  else if (bottom < P(234).y + fw * 0.05) len = 1;
  else if (below < -0.25) len = 2;
  else if (below < 0.35) len = 3;
  else if (below < 1.0) len = 4;
  else len = 5;

  const volume = isFinite(maxX - minX) ? (maxX - minX) / fw : 1;
  const texture = readTexture(img, at, cx, top.y, fw);

  return {
    mask: own, none: false, len, length: LENGTHS[len], tied: len <= 1 && volume > 1.05,
    texture: texture.label, textureIdx: TEXTURES.indexOf(texture.label), coherence: texture.coherence,
    hairline, thirds, foreheadPct: thirds ? thirds[0] * 100 : null,
    volume, receding, templeCover, area: hairArea,
  };
}

// Connected-component filter on a coarse grid (about 1/40 of the face width per cell).
// Seeds: hair cells on the scalp just above this face and at its temples. Grows through
// neighbouring hair cells (8-connected), never into the area of another face.
export function ownHair(mask, { W, H, L, R, top, brow, chin, fw, cx }) {
  const mw = mask.width, mh = mask.height, M = mask.data;
  const sx = mw / W, sy = mh / H;
  const cell = Math.max(1, Math.round((fw * sx) / 40));
  const gx0 = Math.max(0, Math.floor((cx - fw * 1.8) * sx / cell)), gx1 = Math.min(Math.ceil(mw / cell) - 1, Math.ceil((cx + fw * 1.8) * sx / cell));
  const gy0 = Math.max(0, Math.floor((top.y - fw * 1.4) * sy / cell)), gy1 = Math.min(Math.ceil(mh / cell) - 1, Math.ceil((chin.y + fw * 3) * sy / cell));
  const GW = gx1 - gx0 + 1, GH = gy1 - gy0 + 1;
  if (GW < 2 || GH < 2) return { ...mask, data: new Uint8Array(M.length) };
  // Cell is "hair" if at least a third of its pixels are hair
  const isHair = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const x0 = (gx0 + gx) * cell, y0 = (gy0 + gy) * cell;
    let n = 0, h = 0;
    for (let y = y0; y < Math.min(mh, y0 + cell); y++) for (let x = x0; x < Math.min(mw, x0 + cell); x++) { n++; if (M[y * mw + x] === 1) h++; }
    // Even big curls or an afro stay within ~0.8 face widths of the face's sides above the chin;
    // long hair can spread a little wider on the shoulders. Anything further out isn't this person's.
    const px = (x0 + cell / 2) / sx, py = (y0 + cell / 2) / sy;
    const reach = py < chin.y ? fw * 0.8 : fw * 1.1;
    const inside = px > L.x - reach && px < R.x + reach && py > top.y - fw * 1.1;
    isHair[gy * GW + gx] = inside && n && h / n >= 0.34 ? 1 : 0;
  }
  const g = (x, y) => [Math.floor(x * sx / cell) - gx0, Math.floor(y * sy / cell) - gy0];
  // Seeds: scalp band above the forehead and the temple strips beside the face
  const seeds = [];
  const addRect = (x0, y0, x1, y1) => {
    const [a, b] = g(x0, y0), [c, d] = g(x1, y1);
    for (let y = Math.max(0, b); y <= Math.min(GH - 1, d); y++) for (let x = Math.max(0, a); x <= Math.min(GW - 1, c); x++) if (isHair[y * GW + x]) seeds.push(y * GW + x);
  };
  addRect(L.x + fw * 0.1, top.y - fw * 0.55, R.x - fw * 0.1, brow.y - fw * 0.05);
  addRect(L.x - fw * 0.22, top.y, L.x + fw * 0.08, brow.y + fw * 0.15);
  addRect(R.x - fw * 0.08, top.y, R.x + fw * 0.22, brow.y + fw * 0.15);
  const keep = new Uint8Array(GW * GH);
  const q = new Int32Array(GW * GH); let qh = 0, qt = 0;
  for (const s of seeds) if (!keep[s]) { keep[s] = 1; q[qt++] = s; }
  while (qh < qt) {
    const i = q[qh++], x = i % GW, y = (i / GW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const j = ny * GW + nx;
      if (!keep[j] && isHair[j]) { keep[j] = 1; q[qt++] = j; }
    }
  }
  // Rebuild a full-resolution mask: hair (1) only where it belongs to this person, otherwise background (0)
  const out = new Uint8Array(M.length);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    if (!keep[gy * GW + gx]) continue;
    const x0 = (gx0 + gx) * cell, y0 = (gy0 + gy) * cell;
    for (let y = y0; y < Math.min(mh, y0 + cell); y++) for (let x = x0; x < Math.min(mw, x0 + cell); x++) if (M[y * mw + x] === 1) out[y * mw + x] = 1;
  }
  return { data: out, width: mw, height: mh };
}

// Strand direction coherence inside the hair mask (structure tensor). Straight hair runs in one
// direction (high coherence); curls change direction constantly (low). A rough guide, so the UI
// lets people correct it.
function readTexture(img, at, cx, topY, fw) {
  const size = 220, c = document.createElement("canvas");
  const sx = Math.max(0, cx - fw * 0.9), sy = Math.max(0, topY - fw * 0.7), sw = fw * 1.8, sh = fw * 1.8;
  c.width = size; c.height = size;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
  const d = x.getImageData(0, 0, size, size).data;
  const g = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const k = sw / size;
  let sum = 0, n = 0;
  const R = 5;
  for (let by = R + 1; by < size - R - 1; by += 6) for (let bx = R + 1; bx < size - R - 1; bx += 6) {
    if (at(sx + bx * k, sy + by * k) !== 1) continue;
    let jxx = 0, jyy = 0, jxy = 0;
    for (let y = by - R; y <= by + R; y++) for (let xx = bx - R; xx <= bx + R; xx++) {
      const i = y * size + xx;
      const gx = g[i + 1] - g[i - 1], gy = g[i + size] - g[i - size];
      jxx += gx * gx; jyy += gy * gy; jxy += gx * gy;
    }
    const tr = jxx + jyy;
    if (tr < 400) continue; // flat area, no strand detail
    sum += Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / tr; n++;
  }
  const coherence = n ? sum / n : 0.4;
  const label = n < 8 ? "Straight" : coherence > 0.42 ? "Straight" : coherence > 0.32 ? "Wavy" : coherence > 0.23 ? "Curly" : "Coily";
  return { coherence, label };
}

// Paints the hair mask as a soft tint for the scan overlay. Returns a data URL.
export function maskImage(mask) {
  const c = document.createElement("canvas");
  c.width = mask.width; c.height = mask.height;
  const x = c.getContext("2d"), im = x.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) if (mask.data[i] === 1) { im.data[i * 4] = 143; im.data[i * 4 + 1] = 192; im.data[i * 4 + 2] = 238; im.data[i * 4 + 3] = 120; }
  x.putImageData(im, 0, 0);
  return c.toDataURL();
}
