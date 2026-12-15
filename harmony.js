// Clearsky — Harmony score.
// Scores how closely measured proportions and skin readings sit to their reference ranges.
// It is not an attractiveness rating. Potential gains are estimates for changeable factors only.
import { measurementTable, skinTable } from "./engine.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;

// How much each measurement can cost (max points if fully outside its range).
const WEIGHTS = {
  "Facial symmetry": 9,
  "Upper third": 3, "Middle third": 3, "Lower third": 4,
  "Canthal tilt": 4, "Width-to-height": 4, "Eye spacing": 3, "Eye openness": 3,
  "Brow position": 3, "Nose width": 3, "Mouth width": 2, "Lip balance": 2,
  "Chin to philtrum": 3, "Jaw contour": 3.5,
};
// Skin: points lost per level (0 = none, 1 = mild, 2 = pronounced).
const SKIN = {
  "Redness": [0, 3, 7],
  "Surface texture": [0, 4, 8],
  "Under-eye contrast": [0, 2, 5],
  "T-zone shine": [0, 1, 3],
};

// Plain, direct phrasing for each drag.
const SAY = {
  "Facial symmetry": (m) => `Symmetry ${m.fmt}/100 is below the typical ${m.range[0]}+. Some of this is natural; head tilt and lighting can exaggerate it.`,
  "Upper third": (m) => `Forehead third is ${m.status === "Above" ? "long" : "short"} at ${m.fmt}% (typical ${m.range[0]}–${m.range[1]}%).`,
  "Middle third": (m) => `Midface is ${m.status === "Above" ? "long" : "short"} at ${m.fmt}% (typical ${m.range[0]}–${m.range[1]}%).`,
  "Lower third": (m) => `Lower face is ${m.status === "Above" ? "long" : "short"} at ${m.fmt}% (typical ${m.range[0]}–${m.range[1]}%).`,
  "Canthal tilt": (m) => `Eyes tilt ${m.value < m.range[0] ? "down at the outer corner" : "up sharply"} (${m.fmt}°, typical ${m.range[0]} to +${m.range[1]}°).`,
  "Width-to-height": (m) => `Face reads ${m.status === "Above" ? "wide" : "narrow"} for its height (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Eye spacing": (m) => `Eyes are set ${m.status === "Above" ? "wide" : "close"} (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Eye openness": (m) => `Eyes read ${m.status === "Above" ? "very open" : "narrow or hooded"} (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Brow position": (m) => `Brows sit ${m.status === "Above" ? "high" : "low"} over the eye (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Nose width": (m) => `Nose is ${m.status === "Above" ? "wide" : "narrow"} relative to eye spacing (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Mouth width": (m) => `Mouth is ${m.status === "Above" ? "wide" : "narrow"} relative to the nose (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Lip balance": (m) => `${m.status === "Above" ? "Upper lip is thin" : "Lips are close to equal"} (lower ÷ upper ${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Chin to philtrum": (m) => `Chin is ${m.status === "Above" ? "long" : "short"} relative to the philtrum (${m.fmt}, typical ${m.range[0]}–${m.range[1]}).`,
  "Jaw contour": (m) => `Jawline reads ${m.status === "Above" ? "soft" : "very sharp"} (${m.fmt}°, typical ${m.range[0]}–${m.range[1]}°).`,
};

// Measurements that cannot change without surgery. They stay in the score; we say so plainly.
const FIXED = new Set(["Facial symmetry", "Middle third", "Eye spacing", "Nose width", "Mouth width", "Width-to-height"]);

export function harmony(r, pref = "neutral") {
  const masc = pref !== "fem";
  const rows = measurementTable(r.geo, r.scale).filter((m) => WEIGHTS[m.label]);
  const drags = [];

  // ---- Proportion penalties
  // Readings inside this tolerance of the range are treated as measurement noise.
  const TOL = { "Jaw contour": 3, "Canthal tilt": 0.8 };
  const unscored = rows.filter((m) => m.status === "Check").map((m) => m.label);
  for (const m of rows) {
    if (m.status === "Within" || m.status === "Check") continue;
    const t = TOL[m.label] || 0;
    if (m.value >= m.range[0] - t && m.value <= m.range[1] + t) continue;
    const edge = m.status === "Below" ? m.range[0] - t : m.range[1] + t;
    const lim = m.status === "Below" ? m.min : m.max;
    const dev = clamp(Math.abs(m.value - edge) / Math.abs(edge - lim), 0, 1);
    const pts = WEIGHTS[m.label] * 1.7 * Math.pow(dev, 0.6);
    if (pts < 0.3) continue;
    drags.push({ key: m.label, kind: "geo", pts, text: SAY[m.label](m), fixed: FIXED.has(m.label), m });
  }

  // ---- Skin penalties
  for (const s of skinTable(r.skin)) {
    const tbl = SKIN[s.label];
    if (!tbl || !s.level) continue;
    if (s.label === "Surface texture" && !r.skin.reliableTexture) continue;
    drags.push({ key: s.label, kind: "skin", pts: tbl[s.level], text: `${s.label} reads ${s.words[s.level].toLowerCase()} (${s.value} ${s.unit}).`, fixed: false });
  }

  drags.sort((a, b) => b.pts - a.pts);
  const lost = drags.reduce((t, d) => t + d.pts, 0);
  const score = Math.round(clamp(100 - lost, 35, 99));
  const lostBy = (...keys) => drags.filter((d) => keys.includes(d.key)).reduce((t, d) => t + d.pts, 0);

  // ---- Fixes: share of each penalty a realistic change can recover (low, high)
  const fixes = [];
  const add = (title, detail, keys, lo, hi, time, floor = 0) => {
    const base = lostBy(...keys);
    let a = base * lo, b = base * hi;
    if (floor && b < floor) { a = Math.max(a, floor / 2); b = floor; }
    if (b < 0.8) return;
    fixes.push({ title, detail, gain: [Math.max(1, Math.round(a)), Math.max(1, Math.round(b))], time });
  };

  add("Skin routine for redness", "Gentle cleanser, azelaic acid or niacinamide, daily SPF 30+. Avoid scrubs and hot water.", ["Redness"], 0.5, 0.8, "8–12 weeks");
  add("Smooth surface texture", "Nightly retinoid (start 2–3× a week), moisturiser, daily SPF. Texture is one of the most changeable things on a face.", ["Surface texture"], 0.45, 0.75, "8–12 weeks");
  add("Brighten the under-eye", "7–9 hours of sleep, caffeine or vitamin C eye product, and a peach or orange corrector if you wear makeup.", ["Under-eye contrast"], 0.3, 0.6, "2–6 weeks");
  add("Control T-zone shine", "Lightweight gel moisturiser, niacinamide, blotting papers through the day.", ["T-zone shine"], 0.6, 0.9, "1–3 weeks");
  add("Haircut matched to your proportions", "Your top-ranked cuts below are chosen to balance forehead height and face width.", ["Upper third", "Width-to-height"], 0.35, 0.6, "Next haircut", 2);
  add("Brow shape and position", "Clean up beneath the brow, keep the top line full, and finish the tail at or above the outer eye corner.", ["Brow position", "Canthal tilt"], 0.3, 0.5, "1 week");
  if (masc && lostBy("Lower third", "Chin to philtrum", "Jaw contour") > 0) add("Beard shaped to your lower face", "Your top-ranked beard below adds or trims length where your chin and jaw need it.", ["Lower third", "Chin to philtrum", "Jaw contour"], 0.3, 0.5, "4–8 weeks", 2);
  if (r.geo.jawAngle > 145 && !r.geo.jawUncertain) add("Lower body fat, if you have it to lose", "A softer jaw angle is often fat, not bone. Lose it slowly through food and training, not crash diets. Skip this if you're already lean.", ["Jaw contour"], 0.25, 0.55, "3–6 months", 2);
  add("Frames sized to your face", "Use the frame size and bridge in your Recommendations; a well-fitted frame visually corrects eye spacing.", ["Eye spacing", "Canthal tilt"], 0.2, 0.4, "Today");

  fixes.sort((a, b) => b.gain[1] - a.gain[1]);
  const top = fixes.slice(0, 5);
  const gLo = top.reduce((t, f) => t + f.gain[0], 0), gHi = top.reduce((t, f) => t + f.gain[1], 0);
  const potential = [Math.min(99, score + gLo), Math.min(99, score + gHi)];

  const margin = clamp(Math.round((100 - r.confidence) / 8) + 2 + (unscored.length ? 3 : 0), 2, 10);
  const band = unscored.length ? "Provisional" : score >= 88 ? "Highly balanced" : score >= 78 ? "Balanced" : score >= 66 ? "Some imbalance" : "Notable imbalance";
  const fixed = drags.filter((d) => d.fixed);
  return { score, band, margin, potential, drags: drags.slice(0, 6), fixes: top, fixed, lost: r1(lost), unscored, pose: r.pose || {} };
}

export function renderHarmony(el, h) {
  const pct = (v) => `${clamp(v, 0, 100)}%`;
  const verdict = h.drags.length
    ? `Your biggest drag is ${h.drags[0].key.toLowerCase()} (−${Math.round(h.drags[0].pts)}).${h.fixes.length ? ` Fixing what you can change is worth an estimated +${h.potential[0] - h.score} to +${h.potential[1] - h.score}.` : ""}`
    : "Every reading sits inside its reference range. There is little left to correct.";
  el.innerHTML = `
    <div class="h-top">
      <div class="h-score">
        <p class="label">Harmony score</p>
        <div class="h-num"><b data-count="${h.score}">${h.score}</b><span>/100</span></div>
        <p class="h-band">${h.band} <small>±${h.margin}</small></p>
      </div>
      <div class="h-scale">
        <div class="h-bar">
          <span class="h-gain" style="left:${pct(h.score)};width:${pct(h.potential[1] - h.score)}"></span>
          <span class="h-pot" style="left:${pct(h.potential[1])}"></span>
          <span class="h-now" style="left:${pct(h.score)}"></span>
        </div>
        <div class="h-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        <div class="h-legend"><span><i class="now"></i>Now <b>${h.score}</b></span><span><i class="pot"></i>Potential <b>${h.potential[0] === h.potential[1] ? h.potential[0] : `${h.potential[0]}–${h.potential[1]}`}</b></span></div>
        <p class="h-verdict">${verdict}</p>
      </div>
    </div>
    <div class="h-cols">
      <div>
        <p class="label">What's costing you points</p>
        <ul class="h-list">${h.drags.map((d) => `<li><span class="h-pts neg">−${Math.max(1, Math.round(d.pts))}</span><div><b>${d.key}${d.fixed ? ` <i class="h-tag">Fixed</i>` : ""}</b><span>${d.text}</span></div></li>`).join("") || `<li><div><span>Nothing outside its reference range.</span></div></li>`}</ul>
      </div>
      <div>
        <p class="label">What would raise it</p>
        <ul class="h-list">${h.fixes.map((f) => `<li><span class="h-pts pos">+${f.gain[0]}${f.gain[1] > f.gain[0] ? `–${f.gain[1]}` : ""}</span><div><b>${f.title} <i class="h-time">${f.time}</i></b><span>${f.detail}</span></div></li>`).join("") || `<li><div><span>No changeable factor is costing you points.</span></div></li>`}</ul>
      </div>
    </div>
    ${h.fixed.length ? `<p class="h-fixed"><b>Fixed features:</b> ${h.fixed.map((d) => d.key.toLowerCase()).join(", ")} come from bone structure. They stay in your score because the score is honest, but there is no safe shortcut to change them, so the advice is to style around them.</p>` : ""}
    ${h.unscored.length ? `<p class="h-unscored"><b>Not scored this time:</b> ${h.unscored.map((k) => k.toLowerCase()).join(", ")}. ${h.pose.pitch && Math.abs(h.pose.pitch) > 7 ? `Your head was tilted about ${Math.abs(h.pose.pitch).toFixed(0)}° up or down, which changes how the jaw and lower face project.` : ""}${h.pose.tooClose ? " The camera was close enough to distort the jaw and nose." : ""} Retake with your chin level and the phone at arm's length, at eye height, for a full score.</p>` : ""}
    <p class="h-note">Harmony measures how close your proportions and skin readings sit to typical reference ranges. It is not a rating of attractiveness, which depends on expression, style and taste that no photo measures. Potential gains are estimates. ±${h.margin} reflects this photo's capture quality.</p>`;
}
