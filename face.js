// Clearsky — hero lab screen. A procedural 3D head, rendered as a landmark mesh with a measurement HUD.
(() => {
  const canvas = document.getElementById("faceCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Head surface ----------
  const RX = 0.74, RY = 1.0, RZ = 0.84, DEG = Math.PI / 180;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) ** 2) / (2 * sx * sx) + ((y - cy) ** 2) / (2 * sy * sy)));
  const taper = (y) => smooth(-0.3, -1.0, y);

  function relief(x, y) {
    let d = 0;
    d += 0.24 * g(x, y, 0, -0.24, 0.055, 0.16);          // nose
    d += 0.10 * g(x, y, 0, 0.0, 0.045, 0.12);            // bridge
    d += 0.05 * g(x, y, 0, -0.34, 0.11, 0.035);          // nostril wings
    for (const s of [-1, 1]) {
      d -= 0.075 * g(x, y, 0.27 * s, 0.12, 0.11, 0.07);  // eye sockets
      d += 0.035 * g(x, y, 0.27 * s, 0.13, 0.06, 0.035); // eyeballs
      d += 0.05 * g(x, y, 0.28 * s, 0.29, 0.15, 0.045);  // brow ridge
      d += 0.055 * g(x, y, 0.42 * s, -0.12, 0.11, 0.12); // cheekbones
    }
    d += 0.06 * g(x, y, 0, -0.52, 0.16, 0.05);           // upper lip
    d += 0.05 * g(x, y, 0, -0.61, 0.14, 0.04);           // lower lip
    d -= 0.035 * g(x, y, 0, -0.70, 0.12, 0.03);          // lip groove
    d += 0.08 * g(x, y, 0, -0.86, 0.13, 0.07);           // chin
    d -= 0.04 * g(x, y, 0, 0.62, 0.5, 0.25);             // soft forehead slope
    return d;
  }

  const widthAt = (y) => (1 - 0.16 * taper(y)) * (1 + 0.1 * Math.exp(-((y + 0.6) ** 2) / 0.03)) * (1 - 0.06 * Math.exp(-((y - 0.15) ** 2) / 0.02));
  function point(th, ph) {
    const y = RY * Math.sin(ph);
    const k = taper(y);
    const chinRound = Math.pow(Math.max(0, Math.cos(ph)), 0.82) / Math.max(1e-3, Math.cos(ph));
    let x = RX * Math.cos(ph) * Math.sin(th) * widthAt(y) * (y < 0 ? chinRound : 1);
    let z = RZ * Math.cos(ph) * Math.cos(th) * (1 - 0.1 * k);
    const front = Math.max(0, Math.cos(th)) ** 2;
    z += relief(x, y) * front;
    return [x, y, z];
  }
  // front-face coordinates → surface point
  function onFace(fx, fy) {
    const ph = Math.asin(Math.max(-0.99, Math.min(0.99, fy / RY)));
    const chinRound = fy < 0 ? Math.pow(Math.cos(ph), 0.82) / Math.cos(ph) : 1;
    const s = fx / (RX * Math.cos(ph) * widthAt(fy) * chinRound);
    return point(Math.asin(Math.max(-1, Math.min(1, s))), ph);
  }

  // ---------- Geometry ----------
  const curve = (fn, n = 24) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  const NS = 30, NT = 34;
  const TH0 = -105 * DEG, TH1 = 105 * DEG, PH0 = -88 * DEG, PH1 = 84 * DEG;
  const verts = [];
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NS; i++)
    verts.push(point(TH0 + (TH1 - TH0) * i / NS, PH0 + (PH1 - PH0) * j / NT));
  const tris = [];
  const vi = (i, j) => j * (NS + 1) + i;
  for (let j = 0; j < NT; j++) for (let i = 0; i < NS; i++) {
    const a = vi(i, j), b = vi(i + 1, j), c = vi(i, j + 1), d = vi(i + 1, j + 1);
    if ((i + j) % 2) { tris.push([a, b, d], [a, d, c]); } else { tris.push([a, b, c], [b, d, c]); }
  }

  // neck: short cylinder under the jaw
  const neck = [];
  for (let j = 0; j <= 6; j++) {
    const row = [];
    for (let i = 0; i <= 14; i++) {
      const th = (-80 + 160 * i / 14) * DEG, y = -0.72 - j * 0.13;
      row.push([0.34 * Math.sin(th), y, 0.34 * Math.cos(th) - 0.16]);
    }
    neck.push(row);
  }

  const shoulders = [];
  for (const s of [-1, 1]) {
    shoulders.push(curve((t) => [s * (0.33 + 0.9 * t), -1.02 - 0.36 * Math.pow(t, 1.6) - 0.06 * Math.sin(Math.PI * t), -0.15 - 0.15 * t], 20));
    shoulders.push(curve((t) => [s * (0.16 + 0.5 * t), -1.28 - 0.08 * Math.sin(Math.PI * t) - 0.05 * t, 0.05], 14)); // clavicle
  }
  // features in front-face coordinates
  const feats = [];
  for (const s of [-1, 1]) {
    const inner = 0.135 * s, outer = 0.405 * s;
    const lx = (t) => inner + (outer - inner) * t;
    feats.push({ pts: curve((t) => [lx(t), 0.118 + 0.058 * Math.sin(Math.PI * t) * (1 - 0.25 * t) + 0.012 * t]), w: 1.3 }); // upper lid
    feats.push({ pts: curve((t) => [lx(t), 0.118 - 0.034 * Math.sin(Math.PI * t) + 0.012 * t]), w: 1 });                  // lower lid
    feats.push({ pts: curve((t) => [0.27 * s + 0.032 * Math.cos(t * 2 * Math.PI), 0.132 + 0.032 * Math.sin(t * 2 * Math.PI)], 20), w: 1, iris: true });
    feats.push({ pts: curve((t) => [(0.11 + 0.34 * t) * s, 0.225 + 0.035 * Math.sin(Math.PI * Math.pow(t, 0.75)) - 0.02 * t]), w: 1.1 }); // brow
    feats.push({ pts: curve((t) => [(0.15 + 0.07 * Math.sin(Math.PI * t)) * s, -0.24 - 0.11 * t], 10), w: 0.9, faint: true });     // ala crease
    feats.push({ pts: curve((t) => [(0.2 + 0.12 * t) * s, -0.36 - 0.14 * t], 10), w: 0.8, faint: true });                        // nasolabial
    feats.push({ pts: curve((t) => [0.05 * s + 0.012 * s * t, 0.06 - 0.3 * t], 10), w: 0.8, faint: true });                     // nose side
  }
  for (const s of [-1, 1]) {
    feats.push({ pts: curve((t) => [s * (0.052 + 0.03 * Math.cos(t * 2 * Math.PI)), -0.338 + 0.012 * Math.sin(t * 2 * Math.PI)], 16), w: 0.9 });        // nostril
    feats.push({ pts: curve((t) => [s * (0.085 + 0.045 * Math.sin(Math.PI * t)), -0.25 - 0.1 * t], 12), w: 1 });                                        // alar wing
  }
  feats.push({ pts: curve((t) => [-0.025 + 0.05 * t, -0.322 - 0.006 * Math.sin(Math.PI * t)], 6), w: 0.8, faint: true });                              // columella
  feats.push({ pts: curve((t) => [0, 0.06 - 0.3 * t], 10), w: 0.7, faint: true });  // ridge
  feats.push({ pts: curve((t) => { const a = Math.PI * (0.12 + 0.76 * t); return [0.62 * Math.cos(a) * 0.95, 0.5 + 0.17 * Math.sin(a)]; }, 30), w: 0.9, faint: true }); // hairline
  feats.push({ pts: curve((t) => { const x = -0.2 + 0.4 * t; return [x, -0.555 + 0.04 * Math.abs(Math.sin(Math.PI * t * 2)) * (Math.abs(x) > 0.02 ? 1 : 0.4) + 0.02 * Math.sin(Math.PI * t)]; }), w: 0.9 }); // upper lip
  feats.push({ pts: curve((t) => [-0.2 + 0.4 * t, -0.56 + 0.008 * Math.sin(Math.PI * t)]), w: 1.2 });  // mouth line
  feats.push({ pts: curve((t) => [-0.19 + 0.38 * t, -0.56 - 0.06 * Math.sin(Math.PI * t)]), w: 0.9 });    // lower lip
  feats.forEach((f) => { if (f.pts) f.p3 = f.pts.map(([x, y]) => { const p = onFace(x, y); p[2] += 0.006; return p; }); });

  // ears: C-shaped curves on the sides of the head
  for (const s of [-1, 1]) {
    const ear = curve((t) => {
      const a = (-0.55 + 1.6 * t) * Math.PI;
      const y = 0.0 + 0.2 * Math.sin(a) * 1.1, out = 0.07 * Math.cos(a) + 0.04;
      const ph = Math.asin(y / RY), th = s * (90 + 4) * DEG;
      const p = point(th, ph); return [p[0] + s * out * 0.6, p[1] + 0.02, p[2] - 0.12 - out * 0.4];
    }, 26);
    feats.push({ p3: ear, w: 1, side: s, ear: true });
    feats.push({ p3: curve((t) => { const a = (-0.3 + 1.1 * t) * Math.PI; const y = 0.02 + 0.11 * Math.sin(a); const p = point(s * 92 * DEG, Math.asin(y)); return [p[0] + s * 0.03, p[1], p[2] - 0.1]; }, 16), w: 0.7, side: s, ear: true, faint: true });
  }
  const L = {
    eyeL: onFace(-0.405, 0.13), eyeR: onFace(0.405, 0.13),
    nose: onFace(0, -0.27), chin: onFace(0, -0.93), top: onFace(0, 0.9),
    cheekL: point(-80 * DEG, -0.1), cheekR: point(80 * DEG, -0.1),
  };
  const keyPts = [L.eyeL, L.eyeR, onFace(-0.135, 0.118), onFace(0.135, 0.118), L.nose, onFace(-0.2, -0.56), onFace(0.2, -0.56), L.chin, onFace(0, 0.05)];

  // ---------- Projection ----------
  let W = 0, H = 0, S = 0, CX = 0, CY = 0, dpr = 1;
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    S = Math.min(W, H) * 0.33; CX = W / 2; CY = H * 0.43;
  }
  let ya = 0, pa = 0, cya, sya, cpa, spa;
  function proj([x, y, z]) {
    const x1 = x * cya + z * sya, z1 = -x * sya + z * cya;
    const y2 = y * cpa - z1 * spa, z2 = y * spa + z1 * cpa;
    const f = 3.2 / (3.2 - z2);
    return [CX + x1 * S * f, CY - y2 * S * f, z2];
  }

  // ---------- Render ----------
  const C = { mesh: "140,190,240", feat: "214,236,255", accent: "127,214,255", text: "190,215,240" };
  const mono = "500 10px 'JetBrains Mono', ui-monospace, monospace";
  let reveal = reduce ? 1 : 0, t0 = performance.now(), scanY = 0;

  function line(a, b) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  function label(txt, x, y, align = "left", alpha = 0.8) {
    ctx.font = mono; ctx.textAlign = align; ctx.fillStyle = `rgba(${C.text},${alpha})`; ctx.fillText(txt, x, y);
  }

  function frame(now) {
    const t = (now - t0) / 1000;
    if (!reduce) reveal = Math.min(1, t / 2.6);
    const yawDeg = reduce ? -10 : -10 + 16 * Math.sin(t * 0.32);
    const pitchDeg = reduce ? 3 : 3 + 3 * Math.sin(t * 0.21 + 1);
    ya = yawDeg * DEG; pa = pitchDeg * DEG;
    cya = Math.cos(ya); sya = Math.sin(ya); cpa = Math.cos(pa); spa = Math.sin(pa);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const P = verts.map(proj);
    const revealY = -20 + (H + 40) * (1 - Math.pow(1 - reveal, 3)); // draw top-down on entry
    scanY = reduce ? -999 : ((t * 0.16) % 1.35) * H * 1.0 - H * 0.1;

    // neck (behind)
    ctx.lineWidth = 0.6;
    for (let j = 0; j < neck.length; j++) {
      const row = neck[j].map(proj), a = 0.24 * (1 - 0.6 * j / neck.length);
      ctx.strokeStyle = `rgba(${C.mesh},${a})`; ctx.beginPath();
      for (let i = 0; i < row.length - 1; i++) if (row[i][2] > -0.2 && row[i][1] < revealY) line(row[i], row[i + 1]);
      if (j < neck.length - 1) { const nx = neck[j + 1].map(proj); for (let i = 0; i < row.length; i += 2) if (row[i][2] > -0.2 && row[i][1] < revealY) line(row[i], nx[i]); }
      ctx.stroke();
    }

    // shoulders
    ctx.lineWidth = 1;
    for (const sh of shoulders) {
      const pts = sh.map(proj);
      const grd = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]);
      grd.addColorStop(0, `rgba(${C.feat},0.5)`); grd.addColorStop(1, `rgba(${C.feat},0)`);
      ctx.strokeStyle = grd; ctx.beginPath();
      pts.forEach((p, i) => { if (p[1] < revealY) (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); });
      ctx.stroke();
    }

    // mesh: visible triangles only, alpha by depth, brightened near the scan line
    const buckets = [[], [], [], []];
    for (const [a, b, c] of tris) {
      const A = P[a], B = P[b], Cc = P[c];
      const area = (B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0]);
      if (area >= 0) continue;
      const cy = (A[1] + B[1] + Cc[1]) / 3;
      if (cy > revealY) continue;
      const z = (A[2] + B[2] + Cc[2]) / 3;
      const near = Math.abs(cy - scanY) < 18 ? 3 : z > 0.55 ? 2 : z > 0.15 ? 1 : 0;
      buckets[near].push(A, B, Cc);
    }
    const alphas = [0.09, 0.17, 0.28, 0.55];
    buckets.forEach((arr, k) => {
      ctx.strokeStyle = `rgba(${k === 3 ? C.accent : C.mesh},${alphas[k]})`;
      ctx.lineWidth = k === 3 ? 0.8 : 0.6;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 3) { line(arr[i], arr[i + 1]); line(arr[i + 1], arr[i + 2]); }
      ctx.stroke();
    });

    // vertices (sparse)
    ctx.fillStyle = `rgba(${C.feat},0.35)`;
    for (let j = 2; j < NT; j += 2) for (let i = 1; i < NS; i += 2) {
      const p = P[vi(i, j)]; if (p[2] < 0.25 || p[1] > revealY) continue;
      ctx.fillRect(p[0] - 0.6, p[1] - 0.6, 1.2, 1.2);
    }

    // features
    const fr = smooth(0.45, 1, reveal);
    for (const f of feats) {
      const pts = f.p3.map(proj);
      if (f.ear) { if (f.side * -ya < -0.02 && Math.abs(ya) > 0.02) continue; } else if (pts[0][2] < 0) continue;
      ctx.strokeStyle = `rgba(${C.feat},${(f.faint ? 0.35 : f.iris ? 0.6 : 0.78) * fr})`;
      ctx.lineWidth = f.w; ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
    }

    // HUD
    const hud = smooth(0.7, 1, reveal);
    if (hud > 0) {
      ctx.globalAlpha = hud;
      const eL = proj(L.eyeL), eR = proj(L.eyeR), nose = proj(L.nose), chin = proj(L.chin), top = proj(L.top);
      const cL = proj(L.cheekL), cR = proj(L.cheekR);

      // key landmarks with pulse
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      for (const k of keyPts) {
        const p = proj(k); if (p[2] < 0) continue;
        ctx.fillStyle = `rgba(${C.accent},1)`; ctx.beginPath(); ctx.arc(p[0], p[1], 1.8, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(${C.accent},${0.35 * pulse})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p[0], p[1], 4 + 3 * pulse, 0, 7); ctx.stroke();
      }

      // canthal axis + angle
      const dx = eR[0] - eL[0], dy = eR[1] - eL[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      ctx.strokeStyle = `rgba(${C.accent},0.7)`; ctx.lineWidth = 0.8; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(eL[0] - ux * 26, eL[1] - uy * 26); ctx.lineTo(eR[0] + ux * 26, eR[1] + uy * 26); ctx.stroke();
      // midline
      ctx.strokeStyle = `rgba(${C.mesh},0.35)`;
      ctx.beginPath(); ctx.moveTo(top[0], top[1] - 14); ctx.lineTo(chin[0], chin[1] + 14); ctx.stroke();
      ctx.setLineDash([]);

      // width bracket under the chin
      const by = chin[1] + 26;
      ctx.strokeStyle = `rgba(${C.text},0.5)`; ctx.lineWidth = 0.8; ctx.beginPath();
      ctx.moveTo(cL[0], by - 5); ctx.lineTo(cL[0], by); ctx.lineTo(cR[0], by); ctx.lineTo(cR[0], by - 5); ctx.stroke();
      label("138.0 MM", (cL[0] + cR[0]) / 2, by + 14, "center", 0.85);

      // leader labels on the right
      const callout = (p, txt, sub, ly) => {
        const x2 = W - 18;
        ctx.strokeStyle = `rgba(${C.text},0.35)`; ctx.lineWidth = 0.7; ctx.beginPath();
        ctx.moveTo(p[0] + 5, p[1]); ctx.lineTo(x2 - 96, ly); ctx.lineTo(x2, ly); ctx.stroke();
        label(txt, x2, ly - 5, "right", 0.9);
        label(sub, x2, ly + 11, "right", 0.5);
      };
      callout(eR, "EXOCANTHION", "+4.2°", eR[1] - 34);
      callout(nose, "PRONASALE", "z " + (nose[2] * 10).toFixed(2), nose[1] + 8);

      // bounding brackets
      const pad = 26, bx0 = cL[0] - pad, bx1 = cR[0] + pad, by0 = top[1] - pad, by1 = chin[1] + pad * 0.6, l = 14;
      ctx.strokeStyle = `rgba(${C.accent},0.6)`; ctx.lineWidth = 1.2; ctx.beginPath();
      [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]].forEach(([x, y, sx, sy]) => {
        ctx.moveTo(x, y + sy * l); ctx.lineTo(x, y); ctx.lineTo(x + sx * l, y);
      });
      ctx.stroke();

      // corner readouts
      label("MESH 478 PTS", 16, 22, "left", 0.6);
      label(`YAW ${yawDeg >= 0 ? "+" : ""}${yawDeg.toFixed(1)}°`, W - 16, 22, "right", 0.6);
      label(`PITCH ${pitchDeg >= 0 ? "+" : ""}${pitchDeg.toFixed(1)}°`, W - 16, 36, "right", 0.45);
      label("ON-DEVICE", 16, H - 14, "left", 0.45);
      ctx.globalAlpha = 1;
    }

    // scan line
    if (!reduce && scanY > 0 && scanY < H) {
      const grd = ctx.createLinearGradient(0, scanY - 40, 0, scanY);
      grd.addColorStop(0, `rgba(${C.accent},0)`); grd.addColorStop(1, `rgba(${C.accent},0.10)`);
      ctx.fillStyle = grd; ctx.fillRect(0, scanY - 40, W, 40);
      ctx.fillStyle = `rgba(${C.accent},0.7)`; ctx.fillRect(0, scanY, W, 1);
    }
  }

  // ---------- Loop (only while visible) ----------
  let running = false, raf = 0, started = false;
  const loop = (now) => { frame(now); if (running) raf = requestAnimationFrame(loop); };
  const start = () => { if (running) return; if (!started) { started = true; t0 = performance.now(); } running = true; raf = requestAnimationFrame(loop); };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  resize();
  addEventListener("resize", () => { resize(); if (!running) frame(performance.now()); });
  if (reduce) { frame(performance.now()); return; }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { threshold: 0.05 }).observe(canvas);
  } else start();
  document.fonts && document.fonts.ready.then(() => { if (!running) frame(performance.now()); });
})();
