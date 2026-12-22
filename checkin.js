// Weekly check-in: a skin score you can move, a target, one step for the week and the date the
// next step unlocks. Only skin readings go into the score: they change with care, face geometry doesn't.
// History is a few numbers per scan in localStorage (score, sub-scores, light). Photos are kept
// separately, on this device only, as progress photos (photostore.js).
import { premium } from "./lock.js";
import { pushSoon } from "./sync.js";

const KEY = "clearsky.checkins.v1";
const DAY = 864e5;
const MIN_CONFIDENCE = 55; // below this, lighting or blur moves the numbers more than skin does
const NOISE = 2;           // changes this small are normal scan-to-scan variation

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Sub-scores: reaching the "good" reading earns 90. The last 10 points need skin that's clearly
// better than good, so there's room to improve even for people who start out fine.
const lin = (v, good, bad) => Math.round(clamp(90 - ((v - good) / (bad - good)) * 60, 25, 100));
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export const SUBS = {
  breakouts: { label: "Breakouts", good: "Clear" },
  redness: { label: "Redness", good: "Calm", lower: true }, // shown as an amount: lower is better
  texture: { label: "Texture", good: "Smooth" },
  oil: { label: "Oil balance", good: "Balanced" },
  undereye: { label: "Under-eye", good: "Bright" },
};

// Redness is shown as how much redness there is (0 = none), so lower is better. Everything else
// is shown as a score where higher is better. Internally all sub-scores are higher-is-better.
export const shown = (k, v) => (v == null ? null : SUBS[k]?.lower ? 100 - v : v);

export const TIERS = [
  { min: 85, name: "ClearSky" },
  { min: 70, name: "Clear" },
  { min: 50, name: "Building" },
  { min: 0, name: "Starting" },
];
const tierOf = (s) => TIERS.find((t) => s >= t.min);

// ---------- Trust: how sure the score is, and whether the light matches last time ----------
// The same face scores a little differently in different light, so every score carries a ± range,
// and a check-in in clearly different light is flagged instead of being read as real change.
const lightOf = (s) => ({ b: Math.round(s.brightness), lb: Math.round(s.lightBalance), h: new Date().getHours() });
export function scoreMargin(s) {
  let m = 2;
  if (s.brightness < 50 || s.brightness > 82) m++;
  if (s.lightBalance > 4) m++;
  if (!s.reliableTexture) m++;
  return m;
}
export function lightShift(prev, s) {
  if (!prev?.light) return null;
  const db = s.brightness - prev.light.b;
  if (Math.abs(db) > 12) return db > 0 ? "brighter" : "dimmer";
  if (Math.abs(s.lightBalance - prev.light.lb) > 6) return "more uneven";
  return null;
}
const PART = (h) => (h < 12 ? "morning" : h < 17 ? "afternoon" : "evening");
// Shown before a rescan: when and in what light the last check-in was, so people can match it.
export function lastScanHint() {
  const e = load().entries, last = e[e.length - 1];
  if (!last) return null;
  const day = new Date(last.t).toLocaleDateString(undefined, { weekday: "long" });
  const light = last.light ? (last.light.b > 78 ? "bright light" : last.light.b < 55 ? "dim light" : "good, even light") : "good light";
  return { text: `Last check-in: ${day} ${last.light ? PART(last.light.h) : ""}, ${light}, score ${last.score}.`, tip: "Scan in the same spot, around the same time of day, facing the same window. That's what makes week-to-week scores fair." };
}

// ---------- Photo quality gate ----------
// The score is only given when the photo is close, sharp, evenly and brightly lit and taken
// head-on. Otherwise lighting and blur move the numbers more than skin does, so no score is shown.
export function skinQuality(r) {
  const s = r.skin, p = r.pose || {}, why = [];
  if (!(s.faceW >= 300)) why.push(["Move closer", "Your face needs to fill most of the oval so pores and texture are visible."]);
  else if (s.sharpness < s.sharpMin * 1.5) why.push(["Hold still and wipe the lens", "The photo is too soft to read skin texture."]);
  if (s.brightness < 45) why.push(["Find more light", "Face a window in daylight. Dim light adds noise that looks like texture and redness."]);
  else if (s.brightness > 88) why.push(["Less direct light", "The skin is washed out, which hides redness. Step back from the lamp or out of direct sun."]);
  if (s.lightBalance > 7) why.push(["Light both sides evenly", "One cheek is much brighter than the other. Face the light straight on."]);
  if (Math.abs(p.yaw || 0) > 12 || Math.abs(p.pitch || 0) > 12) why.push(["Look straight at the camera", "Keep your chin level and your face square to the lens."]);
  if (p.tooClose) why.push(["Back off slightly", "The camera is so close it distorts the face."]);
  return { ok: why.length === 0, why };
}

// ---------- Score ----------
export function skinScore(skin) {
  const subs = {
    // Spots are only counted on a close, sharp photo, same as texture. Older readings have none.
    breakouts: skin.reliableTexture && skin.breakouts != null ? lin(skin.breakouts, 1, 12) : null,
    redness: Math.min(lin(skin.redness, 13, 22), lin(skin.rednessRel, 1.5, 6)),
    texture: skin.reliableTexture ? lin(skin.texture, 1.6, 3.4) : null,
    oil: lin(skin.shine, 2.5, 12),
    undereye: lin(skin.underEye, 4, 13),
  };
  const vals = Object.values(subs).filter((v) => v != null);
  // Mostly the average, but the weakest area counts extra: one real problem shouldn't hide.
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length, low = Math.min(...vals);
  return { score: Math.round(mean * 0.65 + low * 0.35), subs };
}

function targetFor(score) {
  if (score >= 95) return null;
  const next = TIERS.slice().reverse().find((t) => t.min > score);
  return Math.min(95, Math.max(score + 6, next ? next.min : score + 6));
}

// ---------- Storage ----------
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.entries)) return d; } catch { /* empty or blocked */ }
  return { focus: null, entries: [] };
}
function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); pushSoon(); return true; } catch { return false; } }

// ---------- Weekly step ----------
// Free: one steady step for the focus. Plus: the step changes with the program week and with
// whether the focus score went up, held or dropped since the last check-in.
const BASIC = {
  breakouts: "Wash morning and night with a gentle cleanser, put benzoyl peroxide 2.5% on active spots at night, moisturise, and wear SPF. Don't pick, and change your pillowcase twice a week.",
  redness: "Keep it gentle: a mild cleanser, a fragrance-free moisturiser and mineral SPF 50 every morning. Skip scrubs and hot water.",
  texture: "SPF 50 every morning, and a retinoid (adapalene 0.1%) three nights a week on dry skin.",
  oil: "Salicylic acid cleanser at night, a light gel moisturiser, and blot during the day instead of washing again.",
  undereye: "Aim for 7 to 9 hours of sleep, take SPF right up to the under-eye, and use a caffeine eye serum in the morning.",
};
const ACTIVE = {
  breakouts: { start: "Add adapalene 0.1% three nights a week, a pea-sized amount over the whole area, not just the spots.", next: "Move adapalene up to every night if you're not peeling. Keep benzoyl peroxide for new spots.", name: "adapalene" },
  redness: { start: "Add niacinamide (4 to 5%) every morning, before moisturiser.", next: "Add azelaic acid 10% at night, three nights a week.", name: "niacinamide" },
  texture: { start: "Start adapalene 0.1% two nights a week, pea-sized, on dry skin.", next: "Move adapalene up to every other night if your skin isn't peeling.", name: "adapalene" },
  oil: { start: "Add a 2% BHA (salicylic acid) leave-on two nights a week.", next: "Take the BHA up to three or four nights a week.", name: "BHA" },
  undereye: { start: "Add a caffeine eye serum every morning and a peptide eye cream at night.", next: "Keep both, and add a vitamin C serum in the morning for overall brightness.", name: "eye serum" },
};

function weeklyStep(focus, week, trend) {
  const a = ACTIVE[focus];
  if (week <= 2) return { phase: "Reset", text: week === 1
    ? "Baseline week. Keep the basics (gentle cleanser, moisturiser, SPF 50 every morning) and change nothing else, so next week's reading is clean."
    : trend === "worse" ? "Still on basics only. Your score dipped, so check you're not over-washing and that your SPF isn't irritating." : "Basics are steady. Next week you add your first active." };
  if (week <= 6) {
    if (week === 3) return { phase: "Target", text: a.start };
    if (trend === "worse") return { phase: "Target", text: `Your focus score dropped. Use ${a.name} half as often this week, and add nothing new.` };
    if (trend === "flat") return { phase: "Target", text: `No change yet, which is normal. Stay on ${a.name} for one more week before adding anything.` };
    return { phase: "Target", text: week >= 5 ? a.next : `It's working. Keep ${a.name} exactly as you have it.` };
  }
  if (trend === "worse") return { phase: "Optimise", text: "Your score slipped. Go back to the routine you had when your score was highest, and hold it for two weeks." };
  if (trend === "flat") return { phase: "Optimise", text: `You've levelled off. If your skin feels fine, use ${a.name} one more night a week.` };
  return { phase: "Optimise", text: "Your routine is working. Don't add anything: consistency is the work now." };
}

// ---------- Streak: weekly check-ins with no gap longer than 10 days ----------
function streakOf(entries) {
  if (!entries.length) return 0;
  let n = 1, anchor = entries[entries.length - 1].t;
  for (let i = entries.length - 2; i >= 0; i--) {
    const gap = daysBetween(entries[i].t, anchor);
    if (gap < 5) continue;       // early rescans don't add weeks
    if (gap > 10) break;
    n++; anchor = entries[i].t;
  }
  return n;
}

// ---------- Render ----------
export function renderCheckin(el, r, force = false) {
  const q = skinQuality(r);
  if (!q.ok) return renderRetake(el, q.why, load().entries);
  const now = Date.now();
  const { score, subs } = skinScore(r.skin);
  const data = load();
  const prior = data.entries.filter((e) => e.d !== dayKey(now)); // a rescan on the same day replaces that day
  const prev = prior[prior.length - 1] || null;
  // Light clearly different from last time: don't log it as this week's score unless asked to,
  // because the change would be the light, not the skin.
  const shiftNow = lightShift(prev, r.skin);
  const held = !!shiftNow && !force;
  const usable = r.confidence >= MIN_CONFIDENCE && !held; // the gate above already covers most of this

  let logged = false;
  if (usable) {
    const low = weakest(subs);
    // Keep the program's focus steady; move on once it's good, or clearly no longer the weak spot.
    if (!data.focus || subs[data.focus] == null || subs[data.focus] >= 85 || subs[data.focus] - subs[low] >= 8) data.focus = low;
    data.entries = [...prior, { d: dayKey(now), t: now, score, subs, light: lightOf(r.skin) }].slice(-104);
    logged = save(data);
  }
  const entries = usable ? data.entries : prior;
  const focus = data.focus || weakest(subs);
  const first = entries[0]?.t ?? now;
  // Programs run in 8-week rounds. After a round, a new one starts on whatever is now the weakest
  // area, skipping the baseline weeks (the basics are already in place), so there's always a next step.
  let start = data.roundStart ?? first;
  if (usable && Math.floor(daysBetween(start, now) / 7) + 1 > 8) {
    data.round = (data.round || 1) + 1; data.focus = weakest(subs);
    data.roundStart = start = now - 14 * DAY; save(data);
  }
  const round = data.round || 1;
  const week = Math.min(8, Math.floor(daysBetween(start, now) / 7) + 1);
  const best = prior.length ? Math.max(...prior.map((e) => e.score)) : null;
  const delta = prev ? score - prev.score : null;
  const fDelta = prev && prev.subs[focus] != null && subs[focus] != null ? subs[focus] - prev.subs[focus] : null;
  const trend = fDelta == null ? "flat" : fDelta > NOISE ? "up" : fDelta < -NOISE ? "worse" : "flat";
  const target = targetFor(score);
  const tier = tierOf(score);
  const nextAt = startOfDay(now) + 7 * DAY;
  const streak = usable ? streakOf(entries) : streakOf(prior);
  const early = prev && daysBetween(prev.t, now) < 5;
  const shift = shiftNow;

  const badges = [];
  if (!prev && usable) badges.push("First check-in");
  if (best != null && score > best) badges.push("New personal best");
  if (prev && tierOf(prev.score).min < tier.min) badges.push(`New tier: ${tier.name}`);
  if (streak >= 2) badges.push(`${streak}-week streak`);

  const plus = premium();
  const step = plus ? weeklyStep(focus, week, trend) : { phase: null, text: BASIC[focus] };
  const R = 52, C = 2 * Math.PI * R;

  el.innerHTML = `
    <div class="ci-top">
      <div class="ci-ring" style="--p:${score}">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${R}" class="ci-track"/><circle cx="60" cy="60" r="${R}" class="ci-fill" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - score / 100)}"/></svg>
        <div class="ci-num"><b data-count="${score}">${score}</b><small>Skin score ±${scoreMargin(r.skin)}</small></div>
      </div>
      <div class="ci-head">
        <p class="ci-tier">${esc(tier.name)}${target ? ` <span>→ target ${target}</span>` : ` <span>Top tier. Keep it here.</span>`}</p>
        ${held ? `<div class="ci-note ci-light"><b>Not logged yet.</b> Your light is ${shift} than last time, so this score isn't a fair comparison. Rescan where you did last time, or <button type="button" class="link" data-ci-force>log it anyway</button> if your light has changed for good.</div>` : shift ? `<p class="ci-note ci-light">Logged, though your light is ${shift} than last time. Your next scans in this light will compare fairly.</p>` : ""}
        ${delta != null && !shift ? `<p class="ci-delta ${Math.abs(delta) <= NOISE ? "flat" : delta > 0 ? "up" : "down"}">${deltaText(delta, prev)}</p>` : usable ? `<p class="ci-delta flat">This is your baseline. Your next check-in shows what changed.</p>` : ""}
        ${badges.length ? `<div class="ci-badges">${badges.map((b) => `<span>${esc(b)}</span>`).join("")}</div>` : ""}
        ${!usable && !held ? `<p class="ci-warn">This scan wasn't logged: the lighting or focus wasn't good enough to compare fairly. Rescan facing a window in daylight.</p>` : ""}
        ${usable && !logged ? `<p class="ci-warn">Your browser blocked saving, so this check-in won't be remembered next time.</p>` : ""}
        ${early ? `<p class="ci-note">Early check-in. Skin readings swing a little day to day, so weekly comparisons are the ones to trust.</p>` : ""}
      </div>
    </div>

    <div class="ci-subs">
      ${Object.entries(SUBS).map(([k, s]) => {
        const v = subs[k], pv = prev?.subs[k];
        const d = v != null && pv != null ? v - pv : null;           // + means better
        const sv = shown(k, v), sd = d == null ? null : s.lower ? -d : d; // what people see
        return `<div class="ci-sub${k === focus ? " focus" : ""}${s.lower ? " is-lower" : ""}">
          <p class="ci-sub-label">${s.label}${k === focus ? "<em>Focus</em>" : ""}${s.lower ? `<span class="ci-lower">lower is better</span>` : ""}</p>
          <p class="ci-sub-val">${sv ?? "—"}${d != null && Math.abs(d) > NOISE ? `<small class="${d > 0 ? "up" : "down"}">${sd > 0 ? "+" : "−"}${Math.abs(sd)}</small>` : ""}</p>
          <div class="ci-bar"><i style="width:${sv ?? 0}%"></i></div>
          ${v == null ? `<p class="ci-sub-note">Needs a sharper, closer photo</p>` : ""}
        </div>`;
      }).join("")}
    </div>

    <div class="ci-week">
      <div class="ci-step">
        <p class="label">${plus ? `${round > 1 ? `Round ${round} · ` : ""}Week ${week} of 8 · ${step.phase}` : "This week"}</p>
        <h4>${focus === weakest(subs) ? `${esc(SUBS[focus].label)} is holding your score back` : `Keep working on ${esc(SUBS[focus].label.toLowerCase())}`}</h4>
        <p>${esc(step.text)}</p>
        ${plus ? "" : `<a class="ci-plus" href="pricing.html" target="_blank" rel="noopener">With Plus, this step changes each week based on how your scores move.</a>`}
      </div>
      <div class="ci-next">
        <p class="label">Next check-in</p>
        <p class="ci-date">${fmtDate(nextAt)}</p>
        <p class="ci-sub-note">In 7 days. Same spot, same light, so the comparison is fair.</p>
        <button type="button" class="btn btn-glass btn-sm" id="ciRemind">Add reminder</button>
      </div>
    </div>

    ${trendBlock(entries, plus)}

    <p class="ci-foot">Scores are saved in this browser (and your account if you sign in). Scan photos stay on this phone, on your Progress tab. <button type="button" class="ci-reset" id="ciReset">Reset check-ins</button></p>`;

  el.querySelector("#ciRemind").addEventListener("click", () => downloadIcs(nextAt));
  el.querySelector("[data-ci-force]")?.addEventListener("click", () => { renderCheckin(el, r, true); window.dispatchEvent(new CustomEvent("clearsky:logged")); });
  el.querySelector("#ciReset").addEventListener("click", () => {
    if (!confirm("Delete all saved check-ins from this browser?")) return;
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    el.querySelector(".ci-foot").textContent = "Check-ins cleared. Your next scan starts a new baseline.";
  });
  animate(el);
}

function renderRetake(el, why, entries) {
  const last = entries[entries.length - 1];
  el.innerHTML = `
    <div class="ci-retake">
      <p class="ci-tier">No score from this photo</p>
      <p class="ci-delta flat">To give you a score you can trust, Clearsky needs a close, sharp photo in good, even light. This one would give numbers that are off, so nothing was scored or saved.</p>
      <ol class="ci-fixes">${why.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}</ol>
      <a class="btn btn-ink btn-sm" href="#studio">Retake the scan</a>
      ${last ? `<p class="ci-note">Your last score was ${last.score} on ${fmtDate(last.t)}. It's kept until you take a usable check-in.</p>` : ""}
    </div>`;
}

function weakest(subs) {
  return Object.entries(subs).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1])[0][0];
}

function deltaText(d, prev) {
  const when = `since ${fmtDate(prev.t)}`;
  if (Math.abs(d) <= NOISE) return `About the same ${when}. Small swings are normal.`;
  return d > 0 ? `+${d} ${when}` : `−${Math.abs(d)} ${when}. One reading isn't a trend: check your light, then see next week.`;
}

function trendBlock(entries, plus) {
  if (entries.length < 2) return `<div class="ci-trend empty"><p class="label">Your trend</p><p class="ci-sub-note">Your trend line starts at your second check-in.</p></div>`;
  const pts = entries.slice(-12), W = 560, H = 120, P = 12;
  const lo = Math.max(0, Math.min(...pts.map((e) => e.score)) - 8), hi = Math.min(100, Math.max(...pts.map((e) => e.score)) + 8);
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, pts.length - 1);
  const y = (v) => H - P - ((v - lo) / Math.max(1, hi - lo)) * (H - 2 * P);
  const path = pts.map((e, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(e.score).toFixed(1)}`).join("");
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="ci-chart" role="img" aria-label="Skin score over your last ${pts.length} check-ins">
    <path d="${path}" class="ci-line"/>${pts.map((e, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(e.score).toFixed(1)}" r="3.5"><title>${fmtDate(e.t)}: ${e.score}</title></circle>`).join("")}</svg>`;
  const body = `<p class="label">Your trend</p>${svg}<p class="ci-sub-note">${pts.length} check-ins · started at ${pts[0].score}, now ${pts[pts.length - 1].score}</p>`;
  if (plus) return `<div class="ci-trend">${body}</div>`;
  return `<a class="ci-trend locked-wrap" href="pricing.html" target="_blank" rel="noopener" aria-label="See your full trend with Plus"><span class="locked" aria-hidden="true">${body}</span><span class="lock-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg></span></a>`;
}

function animate(el) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fill = el.querySelector(".ci-fill"), num = el.querySelector("[data-count]");
  if (reduce) { fill.style.strokeDashoffset = fill.dataset.off; return; }
  requestAnimationFrame(() => setTimeout(() => (fill.style.strokeDashoffset = fill.dataset.off), 150));
  const to = +num.dataset.count, t0 = performance.now(), dur = 1100;
  const tick = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; num.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

function downloadIcs(at) {
  const d = new Date(at), pad = (n) => String(n).padStart(2, "0");
  const ymd = (x) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`;
  const end = new Date(at + DAY);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clearsky//Check-in//EN", "BEGIN:VEVENT",
    `UID:clearsky-${ymd(d)}@clearsky`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
    "SUMMARY:Clearsky check-in", "DESCRIPTION:Scan your face in the same spot and light as last week to unlock your next step.",
    "BEGIN:VALARM", "TRIGGER:PT9H", "ACTION:DISPLAY", "DESCRIPTION:Clearsky check-in", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "clearsky-check-in.ics";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// For the results summary: today's score, its tier, the one thing holding it back and this week's step.
export function checkinSummary(r) {
  const q = skinQuality(r);
  if (!q.ok) return { ok: false, why: q.why };
  const { score, subs } = skinScore(r.skin);
  const d = load();
  const focus = d.focus && subs[d.focus] != null ? d.focus : weakest(subs);
  const prior = d.entries.filter((e) => e.d !== dayKey(Date.now()));
  const prev = prior[prior.length - 1];
  // What moved since last time, in the numbers people see (redness: lower is better).
  const changes = prev ? Object.keys(SUBS).filter((k) => subs[k] != null && prev.subs?.[k] != null && Math.abs(subs[k] - prev.subs[k]) > NOISE)
    .map((k) => ({ label: SUBS[k].label, from: shown(k, prev.subs[k]), to: shown(k, subs[k]), better: subs[k] > prev.subs[k], lower: !!SUBS[k].lower })) : [];
  return { ok: true, score, prevScore: prev?.score ?? null, changes, margin: scoreMargin(r.skin), shift: lightShift(prior[prior.length - 1], r.skin), tier: tierOf(score).name, target: targetFor(score), focus, focusLabel: SUBS[focus].label, focusScore: subs[focus], step: BASIC[focus], subs };
}
