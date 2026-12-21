// Clearsky recommendation engine.
// Nothing here is a fixed list per face shape: each option in the libraries below is
// scored against this face's measured needs, and only the best-fitting few are shown,
// with the specific measurements that selected them.

const p = (x) => `${Math.round(x * 100)}%`;
const f = (x, d = 2) => Number(x).toFixed(d);
const sgn = (x, d = 1) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(d)}`;
const clamp = (x, a = -1.5, b = 1.5) => Math.max(a, Math.min(b, x));
const hex = (rgb) => "#" + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");

export const SHAPES = {
  oval: { name: "Oval", path: "M36 4C56 4 66 22 66 42C66 66 52 84 36 84C20 84 6 66 6 42C6 22 16 4 36 4Z", desc: "balanced length and width, with a jaw slightly narrower than the cheekbones" },
  round: { name: "Round", path: "M36 6C56 6 66 24 66 44C66 66 54 82 36 82C18 82 6 66 6 44C6 24 16 6 36 6Z", desc: "length and width close together, with soft contours at the jaw" },
  square: { name: "Square", path: "M14 6H58C63 6 66 9 66 14V62C66 74 56 82 44 82H28C16 82 6 74 6 62V14C6 9 9 6 14 6Z", desc: "forehead, cheekbones and jaw at similar widths, with an angular jaw" },
  oblong: { name: "Oblong", path: "M36 2C54 2 62 16 62 30V60C62 76 52 86 36 86C20 86 10 76 10 60V30C10 16 18 2 36 2Z", desc: "noticeably more length than width, with fairly straight sides" },
  heart: { name: "Heart", path: "M8 10C8 6 12 4 20 4H52C60 4 64 6 64 10C64 34 58 52 46 72C42 79 39 84 36 84C33 84 30 79 26 72C14 52 8 34 8 10Z", desc: "a broader forehead and cheekbones tapering to a narrower chin" },
  diamond: { name: "Diamond", path: "M36 2C46 2 54 12 60 26C66 38 66 46 60 58C54 72 46 86 36 86C26 86 18 72 12 58C6 46 6 38 12 26C18 12 26 2 36 2Z", desc: "cheekbones as the widest point, with a narrower forehead and jaw" },
};

// ---------- Libraries (attributes: +1 adds the quality, −1 removes it) ----------
// tx: how well each cut works with [straight, wavy, curly, coily] hair (1 great, 0 fine, -1 a fight).
// tight: the sides are clipped short (fades, tapers). Shown only when a face genuinely calls for it.
const HAIR = [
  // Men: shorter
  { name: "Textured quiff with a soft taper", g: "m", height: 0.9, width: -0.4, fringe: -0.5, soft: 0, asym: 0, len: 1, tx: [1, 1, 0.5, 0] },
  { name: "High pompadour with tight sides", g: "m", height: 1.5, width: -1, fringe: -1, soft: -0.5, asym: 0, len: 2, tight: true, tx: [1, 0.5, -0.5, -1] },
  { name: "Mid fade with a textured top", g: "m", height: 0.8, width: -1, fringe: 0, soft: -0.5, asym: 0, len: 1, tight: true, tx: [0.5, 1, 1, 1] },
  { name: "Forward textured crop (French crop)", g: "m", height: -0.5, width: 0, fringe: 1.2, soft: -0.3, asym: 0, len: 1, tx: [0.5, 1, 1, 0.5] },
  { name: "Short crew cut", g: "m", height: 0, width: -0.5, fringe: -0.5, soft: -1, asym: 0, len: 1, tight: true, tx: [1, 1, 1, 1] },
  { name: "Buzz cut", g: "m", height: -0.5, width: -0.8, fringe: -1, soft: -1.2, asym: 0, needsJaw: true, len: 0, tight: true, tx: [1, 1, 1, 1] },
  { name: "Ivy League, short and parted", g: "m", height: 0.4, width: -0.2, fringe: -0.4, soft: 0, asym: 0.8, len: 1, classic: true, tx: [1, 0.5, 0, -0.5] },
  // Men: classic and mid-length
  { name: "Classic side part, scissor-cut", g: "m", height: 0.3, width: 0.3, fringe: -0.3, soft: 0.3, asym: 1, len: 2, classic: true, tx: [1, 0.5, -0.5, -1] },
  { name: "Side-swept fringe with scissor-cut sides", g: "m", height: 0, width: 0.5, fringe: 0.8, soft: 0.5, asym: 1, len: 2, classic: true, tx: [1, 0.5, -0.5, -1] },
  { name: "Medium-length swept-back flow", g: "m", height: 0.2, width: 0.6, fringe: -1, soft: 0.8, asym: 0, len: 3, classic: true, tx: [1, 1, 0, -1] },
  { name: "Curtain fringe at medium length", g: "m", height: -0.3, width: 0.8, fringe: 0.8, soft: 1, asym: 0, len: 3, classic: true, tx: [1, 1, 0, -1] },
  { name: "Messy textured mid-length with fullness at the sides", g: "m", height: -0.2, width: 1, fringe: 0.5, soft: 0.8, asym: 0.5, len: 3, tx: [0, 1, 1, 0.5] },
  { name: "Tousled collar-length layers", g: "m", height: 0.1, width: 0.5, fringe: 0.3, soft: 0.9, asym: 0.3, len: 3, classic: true, tx: [0.5, 1, 0.5, 0] },
  { name: "Longer curly top with soft, scissor-cut sides", g: "m", height: 0.6, width: 0.2, fringe: 0.3, soft: 0.7, asym: 0, len: 2, tx: [-1, 0.5, 1, 1] },
  { name: "Shaped natural afro", g: "m", height: 0.7, width: 0.6, fringe: -0.2, soft: 0.8, asym: 0, len: 2, tx: [-1, -0.5, 0.5, 1] },
  { name: "Twists or short locs", g: "m", height: 0.4, width: 0.3, fringe: 0.2, soft: 0.4, asym: 0, len: 2, tx: [-1, -1, 0.5, 1] },
  // Men: long
  { name: "Shoulder-length flow, tucked behind the ears", g: "m", height: 0, width: 0.6, fringe: -0.6, soft: 1, asym: 0, len: 4, classic: true, tx: [1, 1, 0.5, -0.5] },
  { name: "Long layers with a middle part", g: "m", height: -0.3, width: 0.4, fringe: 0.2, soft: 1.1, asym: -0.3, len: 4, classic: true, tx: [1, 1, 0.5, -0.5] },
  { name: "Long wavy surfer cut", g: "m", height: 0, width: 0.8, fringe: 0.3, soft: 1.2, asym: 0.3, len: 4, classic: true, tx: [0, 1, 1, 0] },
  { name: "Long hair, slicked back", g: "m", height: 0.3, width: -0.2, fringe: -1.1, soft: 0.5, asym: 0, len: 4, classic: true, tx: [1, 1, 0, -0.5] },
  { name: "Long hair in a half-up or low bun", g: "m", height: 0.5, width: -0.4, fringe: -1, soft: 0.4, asym: 0, len: 5, classic: true, tx: [1, 1, 1, 0.5] },
  // Women
  { name: "Long layers falling past the collarbone", g: "f", height: -0.3, width: -0.6, fringe: -0.3, soft: 0.6, asym: 0, len: 5, classic: true, tx: [1, 1, 1, 0.5] },
  { name: "Blunt lob at the collarbone", g: "f", height: 0, width: 0.3, fringe: -0.3, soft: -0.4, asym: 0, len: 4, tx: [1, 0.5, 0, -0.5] },
  { name: "Chin-length bob", g: "f", height: -0.3, width: 1, fringe: 0, soft: -0.2, asym: 0, len: 3, classic: true, tx: [1, 0.5, 0.5, 0] },
  { name: "Asymmetric lob with a deep side part", g: "f", height: 0.3, width: -0.3, fringe: 0.3, soft: 0.3, asym: 1.2, len: 4, tx: [1, 1, 0, -0.5] },
  { name: "Full blunt fringe", g: "f", height: -0.8, width: 0.4, fringe: 1.5, soft: -0.3, asym: 0, len: 3, tx: [1, 0, -1, -1] },
  { name: "Curtain fringe with face-framing layers", g: "f", height: -0.2, width: 0.3, fringe: 0.8, soft: 1, asym: 0, len: 4, classic: true, tx: [1, 1, 0.5, 0] },
  { name: "Soft waves starting at the jaw", g: "f", height: 0, width: 0.6, fringe: 0, soft: 1.3, asym: 0, len: 4, classic: true, tx: [0.5, 1, 0.5, 0] },
  { name: "Textured shag", g: "f", height: 0.3, width: 0.6, fringe: 0.6, soft: 0.9, asym: 0.4, len: 3, tx: [0, 1, 1, 0.5] },
  { name: "High ponytail or top knot, lifted at the crown", g: "f", height: 1.3, width: -1, fringe: -1, soft: 0, asym: 0, len: 4, tx: [1, 1, 1, 1] },
  { name: "Pixie cut with volume on top", g: "f", height: 0.8, width: -0.8, fringe: 0.2, soft: -0.3, asym: 0.5, needsJaw: true, len: 1, tx: [1, 1, 0.5, 0.5] },
  { name: "Sleek middle-part straight", g: "f", height: -0.4, width: -0.8, fringe: -0.5, soft: -0.2, asym: -1, len: 5, tx: [1, 0, -1, -1] },
  { name: "Long, loose curls with long layers", g: "f", height: 0.1, width: 0.6, fringe: 0, soft: 1.2, asym: 0, len: 5, classic: true, tx: [-1, 0.5, 1, 0.5] },
  { name: "Rounded curly cut (shaped for volume)", g: "f", height: 0.4, width: 0.7, fringe: 0.3, soft: 1, asym: 0, len: 3, tx: [-1, 0, 1, 1] },
  { name: "Defined natural coils with a tapered shape", g: "f", height: 0.6, width: 0.4, fringe: 0, soft: 0.8, asym: 0, len: 3, tx: [-1, -1, 0.5, 1] },
  { name: "Long braids or twists", g: "f", height: 0, width: -0.2, fringe: -0.3, soft: 0.5, asym: 0, len: 5, tx: [-0.5, 0, 0.5, 1] },
  { name: "Old-Hollywood side-parted waves", g: "f", height: 0.2, width: 0.4, fringe: 0.2, soft: 1.1, asym: 1, len: 4, classic: true, tx: [0.5, 1, 0, -0.5] },
];
export { HAIR };
const LEN_BAND = (len) => (len <= 1 ? "short" : len <= 3 ? "mid" : "long");

const FRAMES = [
  { name: "Rectangular acetate", angular: 1, top: 0, depth: -0.3, up: 0 },
  { name: "Square, thick-rimmed", angular: 1.3, top: 0.3, depth: 0.3, up: 0 },
  { name: "Browline (clubmaster style)", angular: 0.6, top: 1.3, depth: 0, up: 0.5 },
  { name: "Round wire frames", angular: -1.3, top: 0, depth: 0, up: 0 },
  { name: "Panto (keyhole round)", angular: -0.8, top: 0.2, depth: 0.3, up: 0 },
  { name: "Soft cat-eye", angular: 0, top: 0.8, depth: 0, up: 1.4 },
  { name: "Oversized deep square", angular: 0.6, top: 0, depth: 1.4, up: 0 },
  { name: "Aviator", angular: -0.3, top: 0.4, depth: 1, up: -0.3 },
  { name: "Oval, thin metal", angular: -1, top: -0.2, depth: -0.4, up: 0 },
  { name: "Rimless or semi-rimless", angular: -0.4, top: -0.8, depth: -0.2, up: 0 },
  { name: "Geometric hexagonal", angular: 0.4, top: 0.2, depth: 0.4, up: 0.2 },
  { name: "Bottom-weighted rounded", angular: -0.5, top: -1.2, depth: 0.2, up: 0 },
];

const BEARDS = [
  { name: "Light stubble, 3–5 mm", chin: 0, side: 0, crisp: 0.3, cover: -1 },
  { name: "Heavy stubble, 6–8 mm, with a defined neckline", chin: 0.3, side: 0.2, crisp: 1, cover: -0.3 },
  { name: "Short boxed beard", chin: 0.5, side: 0.5, crisp: 1, cover: 0.5 },
  { name: "Beard longer at the chin, tight at the sides", chin: 1.4, side: -0.8, crisp: 0.6, cover: 0.4 },
  { name: "Extended goatee", chin: 1.2, side: -1.2, crisp: 0.4, cover: 0 },
  { name: "Full beard, fuller at the sides", chin: 0.3, side: 1.4, crisp: 0.2, cover: 1.2 },
  { name: "Rounded short beard", chin: -0.2, side: 0.6, crisp: -0.5, cover: 0.6 },
  { name: "Clean shaven", chin: -0.5, side: -0.5, crisp: 0, cover: -1.5 },
];

const PALETTES = {
  "cool-high": { names: ["Ink navy", "Optic white", "Charcoal", "Ice blue", "Emerald", "Berry"], hex: ["#1b2a4a", "#f8f9fb", "#36393f", "#c9def2", "#1f6b52", "#7b2147"] },
  "cool-medium": { names: ["Slate", "Soft white", "Dusty blue", "Mauve", "Pine", "Steel grey"], hex: ["#4c5867", "#f1f2f4", "#7f9bb8", "#9c7a8e", "#2f5446", "#8a929c"] },
  "cool-low": { names: ["Dove grey", "Powder blue", "Lavender", "Rose taupe", "Soft navy", "Pearl"], hex: ["#b8bcc2", "#bcd2e6", "#b9b0cf", "#a9908f", "#46557a", "#eceae6"] },
  "warm-high": { names: ["Espresso", "Cream", "Rust", "Olive", "Teal", "Mustard"], hex: ["#3a2a20", "#f4ecdc", "#9c4a2a", "#5d6234", "#1f5f5f", "#c49a2c"] },
  "warm-medium": { names: ["Camel", "Ivory", "Terracotta", "Moss", "Warm navy", "Brick"], hex: ["#b58b5c", "#f5efe2", "#b5654a", "#6b7046", "#2b3c55", "#8f3f32"] },
  "warm-low": { names: ["Oatmeal", "Sand", "Peach", "Sage", "Soft brown", "Warm grey"], hex: ["#d9cbb3", "#d8c29f", "#e6b89a", "#a6ad8c", "#8a6b52", "#a59c90"] },
  "neutral-high": { names: ["Black", "White", "Burgundy", "Forest", "Denim", "Taupe"], hex: ["#1d1d1f", "#fafafa", "#6b1f2c", "#29483a", "#3d5a80", "#8b7d70"] },
  "neutral-medium": { names: ["Navy", "Off-white", "Jade", "Plum", "Stone", "Soft rust"], hex: ["#22314f", "#f3f1ec", "#3e7a6b", "#6a3d5a", "#a39b8f", "#a8634a"] },
  "neutral-low": { names: ["Mushroom", "Blush", "Sea glass", "Heather", "Soft denim", "Linen"], hex: ["#a89d92", "#e3c6bd", "#a9c7bd", "#a49cae", "#7d93ad", "#e8e0d2"] },
};

// ---------- Tables ----------
export function measurementTable(g, sc) {
  const rows = [
    { label: "Facial symmetry", note: "Paired-landmark deviation from midline", value: g.symmetry, fmt: `${g.symmetry.toFixed(1)}`, unit: "/100", range: [88, 100], min: 70, max: 100 },
    { label: "Upper third", note: "Hairline (estimated) to brow", value: g.thirds[0] * 100, fmt: f(g.thirds[0] * 100, 1), unit: "%", range: [30, 36], min: 22, max: 44 },
    { label: "Middle third", note: "Brow to base of nose", value: g.thirds[1] * 100, fmt: f(g.thirds[1] * 100, 1), unit: "%", range: [30, 36], min: 22, max: 44 },
    { label: "Lower third", note: "Base of nose to chin", value: g.thirds[2] * 100, fmt: f(g.thirds[2] * 100, 1), unit: "%", range: [30, 36], min: 22, max: 44 },
    { label: "Canthal tilt", note: "Angle from inner to outer eye corner", value: g.canthal, fmt: sgn(g.canthal), unit: "°", range: [0, 8], min: -8, max: 14 },
    { label: "Width-to-height", note: "Cheekbone width ÷ brow-to-lip height", value: g.fwhr, fmt: f(g.fwhr), unit: "", range: [1.6, 1.95], min: 1.3, max: 2.3 },
    { label: "Eye spacing", note: "Inner-corner gap ÷ eye width", value: g.eyeSpacing, fmt: f(g.eyeSpacing), unit: "", range: [0.95, 1.25], min: 0.7, max: 1.5 },
    { label: "Eye openness", note: "Lid aperture ÷ eye width", value: g.openness, fmt: f(g.openness), unit: "", range: [0.26, 0.38], min: 0.15, max: 0.48 },
    { label: "Brow position", note: "Brow to upper lid ÷ eye width", value: g.browHeight, fmt: f(g.browHeight), unit: "", range: [0.5, 0.85], min: 0.25, max: 1.15 },
    { label: "Nose width", note: "Nostril width ÷ inner-corner gap", value: g.noseRatio, fmt: f(g.noseRatio), unit: "", range: [1.0, 1.35], min: 0.75, max: 1.65 },
    { label: "Mouth width", note: "Mouth width ÷ nose width", value: g.mouthRatio, fmt: f(g.mouthRatio), unit: "", range: [1.4, 1.7], min: 1.0, max: 2.1 },
    { label: "Lip balance", note: "Lower lip ÷ upper lip height", value: g.lipRatio, fmt: f(g.lipRatio), unit: "", range: [1.4, 2.3], min: 0.6, max: 3.2 },
    { label: "Chin to philtrum", note: "Chin height ÷ philtrum length", value: g.chinPhiltrum, fmt: f(g.chinPhiltrum), unit: "", range: [2.0, 3.0], min: 1.0, max: 4.0 },
    { label: "Jaw contour", note: "Frontal jaw angle, lower is sharper", value: g.jawAngle, fmt: f(g.jawAngle, 0), unit: "°", range: [122, 142], min: 105, max: 165 },
  ];
  if (sc.valid) {
    rows.push({ label: "Pupillary distance", note: "Iris-calibrated estimate", value: sc.pd, fmt: f(sc.pd, 1), unit: " mm", range: [57, 70], min: 50, max: 78 });
    rows.push({ label: "Face width", note: "Cheekbone to cheekbone, iris-calibrated", value: sc.faceWidth, fmt: f(sc.faceWidth, 0), unit: " mm", range: [124, 148], min: 110, max: 165 });
  }
  const unc = new Set(g.uncertain || []);
  return rows.map((r) => ({ ...r, status: unc.has(r.label) ? "Check" : r.value < r.range[0] ? "Below" : r.value > r.range[1] ? "Above" : "Within" }));
}

export function skinTable(s) {
  const band = (v, a, b) => (v < a ? 0 : v < b ? 1 : 2);
  return [
    { label: "Under-eye contrast", value: f(s.underEye, 1), unit: "ΔL*", level: band(s.underEye, 6, 11), words: ["Minimal", "Mild", "Pronounced"], note: "Brightness gap, under-eye vs cheek" },
    { label: "Redness", value: f(s.redness, 1), unit: "a*", level: s.redness > 20 || s.rednessRel > 5 ? 2 : s.redness > 16.5 || s.rednessRel > 3 ? 1 : 0, words: ["Calm", "Slight", "Elevated"], note: "Cheek red channel, CIELAB" },
    { label: "Surface texture", value: f(s.texture, 2), unit: "σ", level: s.reliableTexture ? band(s.texture, 1.8, 2.8) : 0, words: s.reliableTexture ? ["Smooth", "Moderate", "Uneven"] : ["Needs closer shot", "", ""], note: s.reliableTexture ? "Fine-scale luminance variation" : "Resolution too low for texture" },
    { label: "T-zone shine", value: f(s.shine, 1), unit: "%", level: s.shine > 8 ? 2 : s.shine > 2.5 ? 1 : 0, words: ["Matte", "Balanced", "Oily"], note: "Specular highlight coverage" },
  ];
}

// ---------- Needs: what this specific face benefits from ----------
function needs(g) {
  const N = {}, why = {};
  N.height = clamp((1.32 - g.ratio) * 5 + (g.fwhr - 1.78) * 2);
  why.height = N.height > 0 ? `length ÷ width ${f(g.ratio)} reads short and wide; height balances it` : `length ÷ width ${f(g.ratio)} already reads long; extra height would over-lengthen`;
  N.width = clamp(-N.height * 0.5 + (1.9 - g.fwhr) * 2.2);
  why.width = N.width > 0 ? `width-to-height ${f(g.fwhr)} is on the narrow side; side volume adds breadth` : `width-to-height ${f(g.fwhr)} is already broad; keeping the sides close suits you`;
  N.fringe = clamp((g.thirds[0] - 0.33) * 18);
  why.fringe = N.fringe > 0 ? `upper third ${p(g.thirds[0])} is long; a fringe shortens it` : `upper third ${p(g.thirds[0])} is compact; an open forehead adds height`;
  N.soft = clamp((g.jawToCheek - 0.8) * 6 + (132 - g.jawAngle) / 12);
  why.soft = N.soft > 0 ? `jaw ÷ cheekbone ${f(g.jawToCheek)} and a ${f(g.jawAngle, 0)}° jaw read angular; softness balances it` : `jaw ÷ cheekbone ${f(g.jawToCheek)} and a ${f(g.jawAngle, 0)}° jaw read soft; sharper lines add structure`;
  N.asym = clamp((92 - g.symmetry) / 4, -0.5, 1.5);
  why.asym = `symmetry index ${f(g.symmetry, 1)}; an off-centre line hides natural asymmetry`;
  N.top = clamp((g.jawToCheek - g.foreToCheek) * 6);
  why.top = N.top > 0 ? `the jaw (${f(g.jawToCheek)}) is broad relative to the forehead (${f(g.foreToCheek)}); a strong top line balances it` : `the forehead (${f(g.foreToCheek)}) is broad relative to the jaw (${f(g.jawToCheek)}); a light top line suits you`;
  N.depth = clamp((g.thirds[1] - 0.34) * 20 + (g.ratio - 1.33) * 4);
  why.depth = N.depth > 0 ? `middle third ${p(g.thirds[1])} and length ratio ${f(g.ratio)} favour deeper lenses` : `a compact midface (${p(g.thirds[1])}) suits shallower lenses`;
  N.up = clamp(-g.canthal / 3 + 0.3);
  why.up = `canthal tilt ${sgn(g.canthal)}°${g.canthal < 1 ? "; an upswept line lifts the outer eye" : ""}`;
  N.chin = clamp((0.335 - g.thirds[2]) * 20 + (2.5 - g.chinPhiltrum) * 1.2);
  why.chin = N.chin > 0 ? `lower third ${p(g.thirds[2])}, chin ÷ philtrum ${f(g.chinPhiltrum)}; length at the chin extends it` : `lower third ${p(g.thirds[2])} is already long; keep the chin short`;
  N.crisp = clamp((g.jawAngle - 130) / 8, -0.5, 1.5);
  why.crisp = N.crisp > 0 ? `jaw contour ${f(g.jawAngle, 0)}° reads soft; crisp lines create a jaw edge` : `jaw contour ${f(g.jawAngle, 0)}° is already defined`;
  N.cover = clamp(((g.jawAngle - 136) / 10 - (126 - g.jawAngle) / 10) * 0.5, -0.7, 1.2);
  why.cover = N.cover > 0 ? `a fuller beard can shape a jaw at ${f(g.jawAngle, 0)}°` : `a ${f(g.jawAngle, 0)}° jaw is worth showing, so keep coverage light`;
  if (g.jawUncertain) {
    why.crisp = why.cover = "your jaw could not be measured reliably in this photo";
    why.soft = `jaw ÷ cheekbone ${f(g.jawToCheek)}`;
  }
  return { N, why };
}

function rank(library, weights, N, why, extra = () => 0, overshoot = 0) {
  return library
    .map((o) => {
      const contrib = Object.entries(weights).map(([attr, need]) => ({ attr: need, v: (o[attr] || 0) * N[need] }));
      // overshoot > 0 rewards matching the size of each need, not just its direction
      const over = overshoot ? Object.entries(weights).reduce((t, [attr, need]) => t + Math.max(0, Math.abs(o[attr] || 0) - Math.abs(N[need]) - 0.3) ** 2, 0) : 0;
      const score = contrib.reduce((s, c) => s + c.v, 0) - overshoot * over + extra(o);
      const reasons = contrib.filter((c) => c.v > 0.25).sort((a, b) => b.v - a.v).slice(0, 2).map((c) => why[c.attr]);
      return { o, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Report ----------
// Used when the photo isn't good enough to read skin: a basic, safe routine with no claims about this skin.
const NEUTRAL_SKIN = { redness: 14, rednessRel: 1, texture: 2, reliableTexture: false, shine: 4, underEye: 3 };

export function buildReport(r, pref) {
  const { scale: sc, colour: col } = r;
  const s = r.skinUnread ? { ...r.skin, ...NEUTRAL_SKIN } : r.skin;
  // An unreliable jaw reading is treated as neutral so it never drives advice.
  const g = r.geo.jawUncertain ? { ...r.geo, jawAngle: 130 } : r.geo;
  const shape = SHAPES[g.shape];
  const masc = pref !== "fem", fem = pref !== "masc";
  const { N, why } = needs(g);
  const item = (text, w) => ({ text, why: w });
  const cand = [];

  // ----- Hair: ranked -----
  const pool = HAIR.filter((h) => (pref === "masc" ? h.g === "m" : pref === "fem" ? h.g === "f" : true));
  // In-depth scan: hair texture, current length and temples feed the ranking.
  const it = r.intake || {};
  const TX = ["Straight", "Wavy", "Curly", "Coily"], LN = ["Buzzed", "Short", "Ear length", "Chin length", "Shoulder length", "Long"];
  const hint = it.hair !== undefined && it.hair !== "" && it.len !== undefined
    ? { textureIdx: +it.hair, texture: TX[+it.hair], len: +it.len, length: LN[+it.len], tied: false, receding: false, fromAnswers: true } : null;
  const hr = r.hair && !r.hair.none ? r.hair : hint;
  const hairFit = (h) => {
    let v = h.classic ? 0.25 : 0;                          // timeless cuts get a nudge
    if (h.tight) v -= N.width < -0.6 ? 0 : 0.35;           // clipped sides only when the face really calls for it
    if (!hr) return v;
    if (h.tx && hr.textureIdx >= 0) v += h.tx[hr.textureIdx] * 1.1;   // hair type matters most
    const grow = (h.len ?? 2) - hr.len;
    if (grow > 2 && !hr.tied) v -= 0.15 * (grow - 2);
    if (hr.len - (h.len ?? 2) >= 3) v -= 0.25;             // don't push someone with long hair into a buzz
    if (hr.receding) v += (h.fringe || 0) > 0.4 ? 0.4 : (h.fringe || 0) < -0.6 ? -0.4 : 0;
    return v;
  };
  const hairRank = rank(pool, { height: "height", width: "width", fringe: "fringe", soft: "soft", asym: "asym" }, N, why, (h) => (h.needsJaw && g.jawAngle > 138 ? -1 : 0) + hairFit(h), 0.35);
  // Show a spread: the best cut, then the best from a different length band, then the best of the rest.
  const spread = (list, n) => {
    const out = [];
    for (const h of list) {
      if (out.length >= n) break;
      if (out.length === 1 && LEN_BAND(h.o.len ?? 2) === LEN_BAND(out[0].o.len ?? 2)) continue;
      out.push(h);
    }
    for (const h of list) if (out.length < n && !out.includes(h)) out.push(h);
    return out;
  };
  const MONTHS = ["", "", "about 3 months", "about 6 months", "about 9 months", "a year or more"];
  const hairNote = (o) => {
    if (!hr) return [];
    const n = [];
    if (o.tx && o.tx[hr.textureIdx] >= 1) n.push(`works with ${hr.texture.toLowerCase()} hair`);
    else if (o.tx && o.tx[hr.textureIdx] < 0) n.push(`harder to keep with ${hr.texture.toLowerCase()} hair`);
    const grow = (o.len ?? 2) - hr.len;
    if (grow > 1 && !hr.tied) n.push(`needs ${MONTHS[Math.min(5, grow)] || "some months"} of growth from your current length`);
    if (hr.receding && (o.fringe || 0) > 0.4) n.push("a fringe softens the temples");
    return n;
  };
  const hairWhy = (h) => cap([...h.reasons, ...hairNote(h.o)].join("; ") || `fits your ${shape.name.toLowerCase()} proportions`) + ".";
  const hair = pref === "neutral"
    ? [...hairRank.filter((h) => h.o.g === "m").slice(0, 2).map((h) => item(`Shorter: ${h.o.name}`, hairWhy(h))), ...hairRank.filter((h) => h.o.g === "f").slice(0, 2).map((h) => item(`Longer: ${h.o.name}`, hairWhy(h)))]
    : spread(hairRank, 3).map((h) => item(h.o.name, hairWhy(h)));
  const worstHair = hairRank[hairRank.length - 1];
  hair.push(item(`Avoid: ${worstHair.o.name.toLowerCase()}`, `Scored lowest for your measurements. It works against ${worstHair.o.height * N.height < 0 ? "your length-to-width balance" : worstHair.o.fringe * N.fringe < 0 ? "your forehead proportion" : "your jaw structure"}.`));
  if (col.hair) hair.push(item(`Your hair reads as ${col.hair.name}`, col.contrast === "low" ? `Skin-to-hair contrast is low (ΔL* ${f(col.contrastVal, 0)}). Texture and shape will matter more than colour, so ask for a cut that adds dimension.` : `Skin-to-hair contrast is ${col.contrast} (ΔL* ${f(col.contrastVal, 0)}). A clean, sharp cut shows that contrast off.`));

  // ----- Frames: ranked + sized + coloured -----
  const frameRank = rank(FRAMES, { angular: "soft", top: "top", depth: "depth", up: "up" }, { ...N, soft: -N.soft }, { ...why, soft: why.soft });
  const frames = frameRank.slice(0, 2).map((fr) => item(fr.o.name, cap(fr.reasons.join("; ") || "balances your proportions") + "."));
  if (sc.valid) {
    const fw = Math.round(Math.max(122, Math.min(150, sc.faceWidth * 0.98)));
    const lens = Math.round(Math.max(46, Math.min(58, (fw - 18 - 2 * 3) / 2)));
    frames.unshift(item(`Size: ${fw - 2}–${fw + 3} mm total width, around ${lens}□${g.eyeSpacing > 1.25 ? 20 : g.eyeSpacing < 0.95 ? 16 : 18}`, `Face width is ${f(sc.faceWidth, 0)} mm and PD ${f(sc.pd, 1)} mm, measured with your iris as a ruler. Lens and bridge sizes are printed on the inside of the arm.`));
  }
  const frameCol = col.undertone === "warm" ? (col.contrast === "low" ? "honey tortoise, soft gold or olive" : "dark tortoiseshell, espresso or brushed gold") : col.undertone === "cool" ? (col.contrast === "low" ? "clear grey, slate or silver" : "black, navy or polished silver") : col.contrast === "high" ? "black, crystal or gunmetal" : "smoke, taupe or rose gold";
  frames.push(item(`Colour: ${frameCol}`, `Skin undertone reads ${col.undertone} (hue ${f(col.hue, 0)}°) with ${col.contrast} contrast${col.eye ? ` and ${col.eye.name} eyes` : ""}.`));
  if (g.eyeSpacing > 1.25) frames.push(item("Bridge: a dark or keyhole bridge", `Eye spacing ${f(g.eyeSpacing)} is wide. A defined bridge draws the eyes inward.`));
  else if (g.eyeSpacing < 0.95) frames.push(item("Bridge: a clear or thin metal bridge", `Eye spacing ${f(g.eyeSpacing)} is close. An open bridge adds space.`));

  // ----- Facial hair: ranked -----
  const beard = [];
  if (masc) {
    const bRank = rank(BEARDS, { chin: "chin", side: "width", crisp: "crisp", cover: "cover" }, N, why);
    bRank.slice(0, 2).forEach((b) => beard.push(item(b.o.name, cap(b.reasons.join("; ") || "suits your lower-face proportions") + ".")));
    if (N.crisp > 0.4) beard.push(item("Neckline one to two fingers above the Adam's apple, curving to the back of the jaw", `Jaw contour ${f(g.jawAngle, 0)}°: a crisp neckline makes the jaw edge look sharper.`));
  }

  // ----- Brows & eyes -----
  const brows = [];
  if (g.browHeight < 0.5) brows.push(item("Tweeze only beneath; keep the top line full and extend the tail", `Brow position ${f(g.browHeight)} sits low over the lid.`));
  else if (g.browHeight > 0.85) brows.push(item("Keep brows full and build the lower edge slightly", `Brow position ${f(g.browHeight)} sits high above the lid.`));
  if (g.canthal < 1) brows.push(item("Finish the brow tail slightly above the outer eye corner", `Canthal tilt ${sgn(g.canthal)}°. A lifted tail counters the slope.`));
  else if (g.canthal > 6) brows.push(item("Keep the brow tail straight rather than sharply arched", `Canthal tilt ${sgn(g.canthal)}° is already strongly lifted. A sharp arch on top would overdo it.`));
  if (g.eyeSpacing > 1.25) brows.push(item("Start the brows a little closer to the nose", `Eye spacing ${f(g.eyeSpacing)}.`));
  else if (g.eyeSpacing < 0.95) brows.push(item("Keep the gap between the brows clean and slightly wider", `Eye spacing ${f(g.eyeSpacing)}.`));
  if (g.openness < 0.26) brows.push(item("Matte lids and a lifted brow open up the eye", `Eye openness ${f(g.openness)} reads narrow or hooded.`));
  if (col.eye) brows.push(item(`Colours that bring out ${col.eye.name} eyes: ${eyeComplement(col.eye.name)}`, `Your iris colour was sampled at ${hex(col.eye.rgb)}.`));
  if (g.canthal < 0) cand.push({ score: -g.canthal / 3 + 0.4, title: "Lift the outer eye", text: `Canthal tilt ${sgn(g.canthal)}°. Shaping the brow tail slightly higher will lift it.` });

  // ----- Makeup (fem) -----
  const makeup = [];
  if (fem) {
    makeup.push(item(contourFor(g), `Mapped to your proportions: jaw ÷ cheekbone ${f(g.jawToCheek)}, length ratio ${f(g.ratio)}.`));
    if (g.canthal < 2) makeup.push(item("Angle liner upward toward the brow tail", `Canthal tilt ${sgn(g.canthal)}°.`));
    if (g.lipRatio > 2.3) makeup.push(item("Softly overline the cupid's bow", `Lower ÷ upper lip ${f(g.lipRatio)}: the upper lip is slimmer.`));
    else if (g.lipRatio < 1.4) makeup.push(item("Add gloss or a lighter shade to the lower lip", `Lower ÷ upper lip ${f(g.lipRatio)}.`));
    makeup.push(item(`Lip shades: ${lipShades(col)}`, `Natural lip colour sampled at ${hex(col.lip.rgb)}, undertone ${col.undertone}.`));
    if (s.underEye > 6) makeup.push(item(col.depth === "fair" || col.depth === "light" ? "Peach corrector under concealer" : "Orange-toned corrector under concealer", `Under-eye contrast ${f(s.underEye, 1)} ΔL* on ${col.depth} skin.`));
    if (g.noseRatio > 1.35) makeup.push(item("Soft contour along the sides of the nose, highlight on the bridge", `Nose width ratio ${f(g.noseRatio)}.`));
  }

  // ----- Colour section -----
  const palKey = `${col.undertone}-${col.contrast}`;
  const palette = PALETTES[palKey];
  const metals = col.undertone === "warm" ? "Gold, brass, rose gold" : col.undertone === "cool" ? "Silver, platinum, white gold" : "Both; mixed metals suit you";
  const colourInfo = {
    undertone: col.undertone, contrast: col.contrast,
    swatches: [
      { label: "Skin", hex: hex(col.skinRgb), note: `${cap(col.depth)}, ${col.undertone}` },
      col.hair ? { label: "Hair", hex: hex(col.hair.rgb), note: cap(col.hair.name) } : null,
      col.eye ? { label: "Eyes", hex: hex(col.eye.rgb), note: cap(col.eye.name) } : null,
      { label: "Lips", hex: hex(col.lip.rgb), note: "Natural tone" },
    ].filter(Boolean),
    palette: palette.names.map((n, i) => ({ name: n, hex: palette.hex[i] })),
    lines: [
      item(`Undertone: ${col.undertone}`, `Skin hue angle ${f(col.hue, 0)}° in CIELAB${col.undertone === "warm" ? ", which is yellow-leaning" : col.undertone === "cool" ? ", which is pink-leaning" : ", which is balanced"}.`),
      item(`Contrast: ${col.contrast}`, `ΔL* ${f(col.contrastVal, 0)} between your skin and ${col.hair ? "hair" : "eyes"}. ${col.contrast === "high" ? "Strong light-dark pairings suit you." : col.contrast === "low" ? "Tonal outfits beat stark black and white." : "Mid-depth colours with gentle contrast suit you."}`),
      item(`Metals: ${metals}`, `Chosen from your ${col.undertone} undertone.`),
      item(col.contrast === "high" ? "Wear crisp white or black near the face" : col.contrast === "low" ? "Avoid pure black near the face; choose charcoal or navy" : "Choose off-white over optic white", "Matches your natural contrast level."),
    ],
  };

  // ----- Skin regimen -----
  const said = it.skin, sens = said === "sensitive", teen = it.age === "u18";
  const redM = s.redness > 16.5 || s.rednessRel > 3;
  // Measured readings lead; when the photo couldn't be read, the person's own answer fills in.
  const oily = r.skinUnread ? said === "oily" || said === "combo" : s.shine > 8;
  const dry = r.skinUnread ? said === "dry" : s.shine < 1.2 || (said === "dry" && s.shine < 4);
  const red = redM || sens, rough = s.reliableTexture && s.texture > 2.8, dark = s.underEye > 6;
  const am = [], pm = [];
  // step(key, text, why, week): key maps to products.js, week = when to start it
  const step = (list, key, text, w, week = 1) => list.push({ key, text, why: w, week });
  step(am, oily && !sens ? "cleanser_sa" : red ? "cleanser_gentle" : dry ? "cleanser_cream" : "cleanser_gelcream", oily && !sens ? "Gel cleanser with salicylic acid" : red ? "Low-pH, fragrance-free gentle cleanser" : dry ? "Cream cleanser" : "Gentle gel-cream cleanser", oily && !sens ? `T-zone shine ${f(s.shine, 1)}%.` : red ? (redM ? `Cheek redness a* ${f(s.redness, 1)}.` : "You said your skin reacts easily.") : dry ? `Very low shine (${f(s.shine, 1)}%) suggests a drier surface.` : `Balanced shine at ${f(s.shine, 1)}%.`);
  if (red && oily) step(am, "niacinamide", "Niacinamide serum", `Covers both shine (${f(s.shine, 1)}%) and redness (a* ${f(s.redness, 1)}).`, 3);
  else if (red) step(am, "centella", "Centella or niacinamide calming serum", redM ? `Calms redness (a* ${f(s.redness, 1)}).` : "Calms skin that reacts easily.", 3);
  else if (oily) step(am, "niacinamide", "Niacinamide serum", `Regulates oil at ${f(s.shine, 1)}% shine.`, 3);
  else step(am, "vitc", "Vitamin C serum", `Redness is calm (a* ${f(s.redness, 1)}), so your skin can take an antioxidant serum.`, 3);
  if (dark) step(am, "eye_caffeine", "Caffeine eye serum, patted in", `Under-eye contrast ${f(s.underEye, 1)} ΔL*.`, 3);
  step(am, oily ? "moist_gel" : dry ? "moist_ceramide" : "moist_lotion", oily ? "Oil-free gel moisturiser" : dry ? "Ceramide cream" : "Light lotion moisturiser", oily ? "Hydrates without adding shine." : dry ? "Supports a dry barrier." : "Maintains the barrier.");
  step(am, red ? "spf_mineral" : "spf_sheer", red ? "Mineral SPF 50 (zinc oxide)" : "Sheer broad-spectrum SPF 50, no white cast", red ? "Zinc is the gentlest filter for reactive skin." : `Chosen for ${col.depth} skin.`);

  if (oily) step(pm, "micellar", "Micellar water first, to lift SPF", "A double cleanse removes sunscreen fully on oily skin.");
  pm.push({ key: am[0].key, text: am[0].text, why: "Same cleanser as the morning.", week: 1, dup: true });
  if (teen) { /* no retinoid under 18: cleanser, moisturiser and SPF do the work */ }
  else if (sens) step(pm, "retinol", "Gentle retinol, 2 nights a week", "You said your skin reacts easily, so start with the gentlest retinoid.", 5);
  else if (rough) step(pm, "retinoid_strong", "Retinoid 3 nights a week, building to nightly", `Texture σ ${f(s.texture, 2)}. A retinoid refines it over 8–12 weeks.`, 5);
  else if (s.reliableTexture) step(pm, "retinal", "Gentle retinal, 2–3 nights a week", `Texture is already smooth (σ ${f(s.texture, 2)}), so use a gentle retinoid for prevention.`, 5);
  else step(pm, "retinol", "Gentle retinol, 2 nights a week", "Texture couldn't be read at this resolution, so start conservatively.", 5);
  if (redM) step(pm, "azelaic", "Azelaic acid on the nights you skip the retinoid", `Targets redness (a* ${f(s.redness, 1)}).`, 7);
  if (oily && !sens) step(pm, "bha", "BHA exfoliant twice a week, not on retinoid nights", `Targets T-zone shine (${f(s.shine, 1)}%).`, 7);
  if (dark) step(pm, "eye_peptide", "Peptide eye cream", `Supports the under-eye (${f(s.underEye, 1)} ΔL*).`, 3);
  pm.push({ key: am.find((x) => x.key.startsWith("moist_")).key, text: dry ? "Same ceramide cream, a thicker layer" : "Same moisturiser as the morning", why: "Seals in the actives.", week: 1, dup: true });

  const core = (x) => /^(cleanser_|moist_|spf_)/.test(x.key);
  const fit = (list) => it.time === "quick" ? list.filter(core) : it.time === "balanced" ? list.filter((x) => core(x) || x.week < 7) : list;
  am.splice(0, am.length, ...fit(am)); pm.splice(0, pm.length, ...fit(pm));

  if (dark) cand.push({ score: (s.underEye - 6) / 4 + 0.5, title: "Brighten the under-eye", text: `Under-eye contrast is ${f(s.underEye, 1)} ΔL*. Sleep, a caffeine serum in the morning and a peptide cream at night.` });
  if (redM) cand.push({ score: Math.max(s.redness - 16.5, s.rednessRel - 3, 0) / 3 + 0.5, title: "Calm the redness", text: `Cheek a* is ${f(s.redness, 1)}. Niacinamide, azelaic acid and mineral SPF, and skip harsh scrubs.` });
  if (rough) cand.push({ score: (s.texture - 2.8) / 0.8 + 0.4, title: "Refine texture", text: `Texture σ ${f(s.texture, 2)}. Adapalene three nights a week; expect visible change in 8–12 weeks.` });
  if (oily) cand.push({ score: (s.shine - 8) / 3 + 0.4, title: "Control T-zone shine", text: `Shine covers ${f(s.shine, 1)}% of the T-zone. Salicylic cleanser, gel moisturiser and BHA twice a week.` });

  // ----- Lifestyle: only what the data supports -----
  const life = [];
  if (dark) life.push(item("Hold a fixed 7–9 hour sleep window", `Your under-eye reads ${f(s.underEye, 1)} ΔL* darker than the cheek.`));
  life.push(item("Train or play a sport three times a week", "Better posture, deeper sleep and more energy all show in your face. Pick something you actually enjoy so you keep doing it."));
  if (redM) life.push(item("Cut back on alcohol, very hot showers and spicy food", `They all raise facial redness (a* ${f(s.redness, 1)}).`));
  if (oily) life.push(item("Change pillowcases twice a week and keep your phone screen clean", `Reduces oil transfer at ${f(s.shine, 1)}% shine.`));
  if (g.symmetry < 88) life.push(item("Alternate which side you sleep on, and chew on both sides", `Symmetry ${f(g.symmetry, 1)}. Habitual one-sided pressure can add to asymmetry over time.`));
  if (life.length < 2) life.push(item("Keep your current habits", `Skin, under-eye and jaw readings are all within range. Daily SPF protects that.`));

  // ----- Always present: the best hair choice -----
  cand.push({ score: 0.45 + Math.abs(N.height) * 0.2 + Math.abs(N.fringe) * 0.2, title: "Your best cut", text: `${hairRank[0].o.name}. ${cap(hairRank[0].reasons[0] || "It fits your proportions")}.` });
  cand.push({ score: 0.2, title: "Sunscreen every morning", text: "SPF 50 daily prevents more visible ageing, dark spots and uneven tone than anything else in your plan." });
  if (g.canthal >= 0) cand.push({ score: 0.15, title: "Keep your brows defined", text: "Tidy strays below the brow and keep the tail at or above the head. It frames the eyes more than any other quick change." });
  const priorities = cand.sort((a, b) => b.score - a.score).slice(0, 3);

  const sections = [
    { title: "Hair", lead: `Ranked from ${pool.length} cuts against your measurements${hr ? ` and your ${hr.texture.toLowerCase()} hair` : ""}`, items: hair },
    { title: "Frames", lead: "Ranked from 12 shapes, sized in millimetres", items: frames },
  ];
  if (masc) sections.push({ title: "Facial hair", lead: "Optional, only if you can and want to grow one", items: beard });
  if (brows.length) sections.push({ title: "Brows & eyes", lead: "Framing the eye", items: brows });
  if (fem) sections.push({ title: "Makeup", lead: "Placement and shade", items: makeup });
  sections.push({ title: "Lifestyle", lead: "Only what your readings point to", items: life });

  const tiltWord = g.canthal > 4 ? "positive" : g.canthal >= 0 ? "neutral" : "slightly negative";
  const summary = `A ${shape.name.toLowerCase()} face: ${shape.desc}. ${col.undertone === "neutral" ? "Neutral" : cap(col.undertone)} undertone, ${col.contrast} contrast${col.eye ? `, ${col.eye.name} eyes` : ""}, a ${tiltWord} canthal tilt and a symmetry index of ${f(g.symmetry, 1)}.`;

  return { shape, summary, priorities, sections, colour: colourInfo, regimen: { am, pm }, hairOrder: hairRank.map((h) => h.o.name),
    hairTop: hairRank[0] ? { name: hairRank[0].o.name, why: hairRank[0].reasons[0] || `it fits your ${shape.name.toLowerCase()} proportions` } : null,
    frameTop: frameRank[0] ? { name: frameRank[0].o.name, why: frameRank[0].reasons[0] || "it balances your proportions" } : null,
    flags: { oily, dry, red, rough, dark } };
}

function contourFor(g) {
  if (g.ratio > 1.4) return "Contour at the hairline and under the chin; sweep blush horizontally";
  if (g.ratio < 1.22) return "Contour down the outer face; angle blush up toward the temples";
  if (g.jawToCheek > 0.86) return "Soften the jaw corners with contour; highlight the centre of the chin";
  if (g.foreToCheek > 0.92 && g.jawToCheek < 0.8) return "Contour the temples; highlight the chin";
  return "Light contour just under the cheekbones; blush on the apples";
}
function eyeComplement(name) {
  if (name.includes("blue")) return "copper, warm bronze and terracotta";
  if (name.includes("green")) return "plum, burgundy and mauve";
  if (name === "hazel") return "olive, purple and gold";
  if (name === "grey") return "charcoal, silver and soft violet";
  return "navy, emerald and gold";
}
function lipShades(col) {
  const deep = col.depth === "tan" || col.depth === "deep";
  if (col.undertone === "warm") return deep ? "brick, caramel and warm berry" : "coral, peach-nude and terracotta";
  if (col.undertone === "cool") return deep ? "plum, wine and cool mauve" : "rose, raspberry and pink-nude";
  return deep ? "rosewood, mocha and berry" : "dusty rose, mauve-nude and soft red";
}
