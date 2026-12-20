// Body: whole-body habits and a 10-minute daily workout on Today.
// Built for teens and young adults: no calories, no weigh-ins, no body-fat or weight targets.
// The goal is a body that feels good, sleeps well and gets stronger. Everything stays on this device
// (and syncs to the account when signed in, like the rest of Today).
import { pushSoon } from "./sync.js";

export const BODY_KEY = "clearsky.body.v1"; // { "Y-M-D": { h: ["move", ...], w: true } }
const DAY = 864e5;
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } pushSoon(); };
const sod = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dk = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

export const HABITS = [
  ["move", "Move for 30+ minutes", "Walk, sport, gym or bike. Under 18? Aim for 60.", "Move"],
  ["strength", "Strength workout", "Today's 10 minutes counts. Three a week builds real strength.", "Strength"],
  ["water", "Water with every meal", "And a full bottle by the afternoon.", "Water"],
  ["plants", "Fruit or veg at two meals", "Fibre and vitamins for energy, gut and skin.", "Fruit & veg"],
  ["outside", "15 minutes of daylight", "Morning light sets your body clock, so sleep comes easier.", "Daylight"],
  ["stretch", "Stretch or posture reset", "Two minutes: chest opener, chin tucks, hip stretch.", "Stretch"],
  ["screens", "Screens off 30 min before bed", "Phone out of reach. The easiest sleep upgrade there is.", "Screens off"],
];

export const bodyLog = () => get(BODY_KEY, {});
export const bodyDay = (t = Date.now()) => bodyLog()[dk(t)] || { h: [] };

// Share of today's body habits done (0–1). Used for the score ring on Today.
export function bodyToday() {
  const d = bodyDay();
  return (d.h || []).filter((k) => HABITS.some(([h]) => h === k)).length / HABITS.length;
}

// Strength sessions in the last 7 days (goal: 3).
export function strengthWeek() {
  const log = bodyLog();
  let n = 0;
  for (let i = 0; i < 7; i++) if ((log[dk(sod() - i * DAY)]?.h || []).includes("strength")) n++;
  return n;
}

// Days in a row with at least 4 of the 7 habits.
export function bodyStreak() {
  const log = bodyLog(), good = (t) => (log[dk(t)]?.h || []).length >= 4;
  let t = sod(), n = 0;
  if (!good(t)) t -= DAY;
  while (good(t)) { n++; t -= DAY; }
  return n;
}

export function bodyHTML(open) {
  const today = bodyDay(), done = today.h || [], log = bodyLog();
  const n = HABITS.filter(([k]) => done.includes(k)).length;
  const days = Array.from({ length: 7 }, (_, i) => sod() - (6 - i) * DAY);
  const wd = days.map((t) => new Date(t).toLocaleDateString(undefined, { weekday: "narrow" }));
  const grid = `<div class="bd-week" role="table" aria-label="Your last 7 days">
      <div class="bd-row bd-row-h" role="row"><span></span>${wd.map((w, i) => `<b role="columnheader" class="${i === 6 ? "now" : ""}">${esc(w)}</b>`).join("")}</div>
      ${HABITS.map(([k, , , short]) => `<div class="bd-row" role="row"><span role="rowheader">${esc(short)}</span>${days.map((t) => `<i role="cell" class="${(log[dk(t)]?.h || []).includes(k) ? "on" : ""}"></i>`).join("")}</div>`).join("")}
    </div>`;
  return `<section class="td-card glass bd ${open ? "" : "is-locked"}" id="bd">
    <header class="bd-head"><div><p class="label">Your body · ${n}/${HABITS.length} today</p><h2>${n === HABITS.length ? "Everything done. Your body thanks you." : n >= 4 ? "Good day so far." : "Small habits, whole body."}</h2></div>
      <span class="bd-pill">${strengthWeek()}/3 workouts this week</span></header>
    <ul class="bd-list">${HABITS.map(([k, label, why]) => `<li><button type="button" class="td-check" data-body="${k}" aria-pressed="${done.includes(k)}"><i>${TICK}</i><span><b>${esc(label)}</b><small>${esc(why)}</small></span></button></li>`).join("")}</ul>
    ${grid}
  </section>`;
}

// ---------- 10-minute workout, no equipment ----------
// Four-day cycle (upper, lower, core, active rest). Reps grow a little each week for 8 weeks.
const W = (base, step, wk, cap = 8) => base + step * (Math.min(wk, cap) - 1);
function session(dayIndex, wk) {
  const kind = ((dayIndex % 4) + 4) % 4;
  if (kind === 0) return ["Upper body", "Chest, shoulders, arms, back", [
    ["Push-ups", `3 × ${W(6, 2, wk)}`, "On your knees is fine. Chest to fist height, body straight."],
    ["Pike push-ups", `2 × ${W(4, 1, wk)}`, "Hips high, lower your head toward the floor."],
    ["Superman hold", `3 × ${W(15, 5, wk)} s`, "Lie face down, lift arms and chest. Squeeze your back."],
    ["Doorway chest stretch", "30 s each side", "Undoes a day of sitting hunched."],
  ]];
  if (kind === 1) return ["Lower body", "Legs and glutes", [
    ["Squats", `3 × ${W(12, 2, wk)}`, "Sit back like there's a chair. Knees follow your toes."],
    ["Reverse lunges", `3 × ${W(6, 1, wk)} each leg`, "Step back, back knee toward the floor, stand tall."],
    ["Glute bridges", `3 × ${W(12, 2, wk)}`, "Squeeze at the top for a second."],
    ["Calf raises", `2 × ${W(15, 3, wk)}`, "Slow up, slow down. Use a step for more range."],
  ]];
  if (kind === 2) return ["Core", "Abs, lower back, posture", [
    ["Plank", `3 × ${W(20, 5, wk)} s`, "Straight line from head to heels. Breathe."],
    ["Dead bug", `3 × ${W(6, 1, wk)} each side`, "Lower back stays pressed into the floor."],
    ["Side plank", `2 × ${W(15, 3, wk)} s each side`, "Knees down if you need to."],
    ["Bird dog", `2 × ${W(8, 1, wk)} each side`, "Opposite arm and leg, slow and steady."],
  ]];
  return ["Active rest", "Recover so you come back stronger", [
    ["Walk", "20–30 min", "Outside if you can. Counts toward moving 30 minutes."],
    ["Full-body stretch", "5 min", "Hamstrings, hips, chest and shoulders, 30 s each."],
    ["Early night", "In bed on time", "Muscle is built while you sleep, not while you train."],
  ]];
}

export function workoutHTML(open, startedAt) {
  const dayIndex = Math.floor((sod() - sod(startedAt)) / DAY);
  const wk = Math.floor(dayIndex / 7) + 1;
  const [name, what, moves] = session(dayIndex, wk);
  const done = !!bodyDay().w, rest = name === "Active rest";
  return `<section class="td-card glass wo ${open ? "" : "is-locked"}" id="wo">
    <p class="label">Today's workout · week ${Math.min(wk, 8)}${wk > 8 ? "+" : ""} · no equipment</p>
    <h2>${esc(name)}</h2>
    <p class="muted wo-what">${esc(what)} · about ${rest ? "30" : "10"} minutes</p>
    <ol class="wo-list">${moves.map(([m, dose, tip]) => `<li><div><b>${esc(m)}</b><small>${esc(tip)}</small></div><span>${esc(dose)}</span></li>`).join("")}</ol>
    <button type="button" class="btn ${done ? "btn-glass" : "btn-ink"} btn-sm" data-wo-done aria-pressed="${done}">${done ? "Done today ✓" : rest ? "Mark rest day done" : "Mark workout done"}</button>
    <p class="wo-fine">Rest about 45 seconds between sets. Form beats speed. A burn is normal, pain isn't: stop if something hurts.</p>
  </section>`;
}

export function wireBody(root, rerender) {
  const toggle = (fn) => { const log = bodyLog(), d = log[dk()] || { h: [] }; fn(d); d.t = Date.now(); log[dk()] = d;
    const keep = Object.keys(log).sort((a, b) => new Date(b) - new Date(a)).slice(0, 120), slim = {}; keep.forEach((k) => (slim[k] = log[k]));
    put(BODY_KEY, slim); rerender(); };
  root.querySelectorAll("[data-body]").forEach((b) => b.addEventListener("click", () => toggle((d) => {
    const k = b.dataset.body; d.h = (d.h || []).includes(k) ? d.h.filter((x) => x !== k) : [...(d.h || []), k];
  })));
  root.querySelector("[data-wo-done]")?.addEventListener("click", () => toggle((d) => {
    d.w = !d.w; const rest = /rest/i.test(root.querySelector("#wo h2")?.textContent || "");
    const k = rest ? "move" : "strength";
    if (d.w && !(d.h || []).includes(k)) d.h = [...(d.h || []), k];
    if (!d.w) d.h = (d.h || []).filter((x) => x !== k);
  }));
}
