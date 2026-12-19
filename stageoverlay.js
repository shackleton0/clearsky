// Draws the scan overlay on the captured photo: face mesh, contours, iris rings,
// measurement guides, then live reading chips once the analysis is done.
// The SVG uses the image's own pixel space with "slice", which matches object-fit: cover.
import { SPARSE, CONT } from "./meshdata.js";

const NS = "http://www.w3.org/2000/svg";
const f1 = (n) => n.toFixed(1);

export function clearOverlay(stage) {
  stage.querySelectorAll(".stage-ov, .stage-chip").forEach((n) => n.remove());
}

export function drawOverlay(stage, img, lm) {
  clearOverlay(stage);
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const P = (i) => [lm[i].x * W, lm[i].y * H];
  const faceW = Math.hypot(P(454)[0] - P(234)[0], P(454)[1] - P(234)[1]);
  const u = faceW / 400; // stroke unit, so lines look the same on any photo size

  const path = (pairs) => {
    let d = "";
    for (let k = 0; k < pairs.length; k += 2) { const a = P(pairs[k]), b = P(pairs[k + 1]); d += `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`; }
    return d;
  };
  const line = (a, b, cls) => `<line class="${cls}" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`;
  const ext = (a, b, k) => [[a[0] - (b[0] - a[0]) * k, a[1] - (b[1] - a[1]) * k], [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k]];

  // Guides
  const top = P(10), chin = P(152), brow = P(9), noseBase = P(2);
  const mid = (y) => { const t = (y - top[1]) / (chin[1] - top[1]); return [top[0] + (chin[0] - top[0]) * t, y]; };
  const half = faceW * 0.62;
  const thirds = [top, brow, noseBase, chin].map((p) => { const m = mid(p[1]); return line([m[0] - half, m[1]], [m[0] + half, m[1]], "ov-third"); }).join("");
  const [tl1, tl2] = ext(P(33), P(263), 0.18);
  const wl = P(234), wr = P(454);
  const tick = (p) => line([p[0], p[1] - 14 * u], [p[0], p[1] + 14 * u], "ov-width");
  const irisR = (c, e) => Math.hypot(P(e)[0] - P(c)[0], P(e)[1] - P(c)[1]);
  const keyIdx = [33, 133, 362, 263, 1, 61, 291, 152, 10, 234, 454, 168, 2];

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "stage-ov");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  svg.style.setProperty("--u", u);
  svg.innerHTML = `
    <g class="ov-mesh"><path d="${path(SPARSE)}"/></g>
    <g class="ov-cont"><path d="${path(CONT)}"/></g>
    <g class="ov-guides">
      ${thirds}
      ${line(top, chin, "ov-mid")}
      ${line(tl1, tl2, "ov-tilt")}
      ${line(wl, wr, "ov-width")}${tick(wl)}${tick(wr)}
      <circle class="ov-iris" cx="${f1(P(468)[0])}" cy="${f1(P(468)[1])}" r="${f1(irisR(468, 469))}"/>
      <circle class="ov-iris" cx="${f1(P(473)[0])}" cy="${f1(P(473)[1])}" r="${f1(irisR(473, 474))}"/>
    </g>
    <g class="ov-dots">${(() => { let o = "", y0 = Math.min(...lm.slice(0, 468).map((q) => q.y)), y1 = Math.max(...lm.slice(0, 468).map((q) => q.y));
      for (let i = 0; i < 468; i += 2) { const [x, y] = P(i); o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.5 * u)}" style="--t:${((lm[i].y - y0) / (y1 - y0 || 1)).toFixed(3)}"/>`; }
      return o; })()}</g>
    <g class="ov-keys">${keyIdx.map((i) => `<circle cx="${f1(P(i)[0])}" cy="${f1(P(i)[1])}" r="${f1(3.2 * u)}"/>`).join("")}</g>`;
  stage.appendChild(svg);
  requestAnimationFrame(() => svg.classList.add("on"));
}

export function addChips(stage, r) {
  stage.querySelectorAll(".stage-chip").forEach((n) => n.remove());
  const g = r.geo, sc = r.scale;
  const chips = [
    ["Canthal tilt", `${g.canthal >= 0 ? "+" : "−"}${Math.abs(g.canthal).toFixed(1)}°`, "c1"],
    ["Symmetry", `${g.symmetry.toFixed(1)}`, "c2"],
    sc.valid ? ["Face width", `${sc.faceWidth.toFixed(0)} mm`, "c3"] : ["Width ratio", g.fwhr.toFixed(2), "c3"],
    ["Undertone", r.colour.undertone.charAt(0).toUpperCase() + r.colour.undertone.slice(1), "c4"],
  ];
  chips.forEach(([k, v, cls], i) => {
    const d = document.createElement("div");
    d.className = `stage-chip ${cls}`;
    d.style.animationDelay = `${i * 120}ms`;
    d.innerHTML = `<small>${k}</small><b>${v}</b>`;
    stage.appendChild(d);
  });
}

// Soft tint over the hair the segmenter found, under the mesh.
export function addHairTint(stage, url) {
  const svg = stage.querySelector(".stage-ov");
  if (!svg) return;
  const [, , W, H] = svg.getAttribute("viewBox").split(" ").map(Number);
  const im = document.createElementNS(NS, "image");
  im.setAttribute("href", url); im.setAttribute("x", 0); im.setAttribute("y", 0);
  im.setAttribute("width", W); im.setAttribute("height", H);
  im.setAttribute("preserveAspectRatio", "none");
  im.setAttribute("class", "ov-hair");
  svg.insertBefore(im, svg.firstChild);
}
