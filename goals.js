// Your goals: people set their own and track them on Today. Free for everyone.
// Three kinds:
//   daily  - a habit you tick each day (streak + last 7 days)
//   number - a target you move toward (skin score goals fill in automatically from check-ins)
//   once   - a one-off you tick when it's done (get the cut, buy the frames)
// Stored in this browser as clearsky.goals.v1 and synced with the account like the rest of Today.
import { pushSoon } from "./sync.js";

export const GOALS_KEY = "clearsky.goals.v1";
const DAY = 864e5;
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } pushSoon(); };
const sod = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dk = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const AREAS = { looks: "Looks", skin: "Skin", body: "Body", habit: "Habit" };
const MAX = 8;

export const loadGoals = () => get(GOALS_KEY, { list: [] }).list || [];
const save = (list) => put(GOALS_KEY, { list, at: Date.now() });

function latestScore() {
  const e = get("clearsky.checkins.v1", { entries: [] }).entries || [];
  return e.length ? e[e.length - 1].score : null;
}

function streakOf(g) {
  let t = sod(), n = 0;
  if (!g.done?.[dk(t)]) t -= DAY; // today isn't over yet
  while (g.done?.[dk(t)]) { n++; t -= DAY; }
  return n;
}

// Suggestions built from the scan, looks first. Only ones you haven't already added.
function suggestions(me, list) {
  const L = me?.looks || {}, score = latestScore(), have = new Set(list.map((g) => g.title.toLowerCase()));
  const out = [];
  if (score != null) out.push({ title: `Reach a skin score of ${Math.min(95, Math.ceil((score + 8) / 5) * 5)}`, area: "skin", kind: "number", unit: "", start: score, target: Math.min(95, Math.ceil((score + 8) / 5) * 5), auto: "skin" });
  else out.push({ title: "Get my first skin score", area: "skin", kind: "once" });
  const cut = L.hair?.name || me?.cuts?.[0];
  if (cut) out.push({ title: `Get the ${cut}`, area: "looks", kind: "once" });
  if (L.frames?.name) out.push({ title: `Try on ${L.frames.name.toLowerCase()}`, area: "looks", kind: "once" });
  out.push({ title: "Do my skin routine", area: "skin", kind: "daily" });
  out.push({ title: "SPF every morning", area: "skin", kind: "daily" });
  out.push({ title: "Sleep 8 hours", area: "body", kind: "daily" });
  out.push({ title: "Drink 2 L of water", area: "habit", kind: "daily" });
  return out.filter((s) => !have.has(s.title.toLowerCase())).slice(0, 6);
}

function goalRow(g) {
  const area = `<span class="gl-area gl-${g.area}">${esc(AREAS[g.area] || "Goal")}</span>`;
  const del = `<button type="button" class="gl-del" data-gl-del="${g.id}" aria-label="Remove goal: ${esc(g.title)}">×</button>`;
  if (g.kind === "daily") {
    const on = !!g.done?.[dk()], st = streakOf(g);
    const dots = Array.from({ length: 7 }, (_, i) => { const k = dk(sod() - (6 - i) * DAY); return `<i class="${g.done?.[k] ? "on" : ""}"></i>`; }).join("");
    return `<li class="gl-item ${on ? "is-done" : ""}">
      <button type="button" class="gl-tick" data-gl-tick="${g.id}" aria-pressed="${on}" aria-label="Done today: ${esc(g.title)}"><i>${TICK}</i></button>
      <div class="gl-main"><b>${esc(g.title)}</b><div class="gl-meta">${area}<span class="gl-dots" aria-label="Last 7 days">${dots}</span><small>${st ? `${st}-day streak` : "Tick it today to start a streak"}</small></div></div>${del}</li>`;
  }
  if (g.kind === "number") {
    const cur = g.auto === "skin" ? (latestScore() ?? g.current ?? g.start) : (g.current ?? g.start);
    const span = g.target - g.start, p = span ? Math.max(0, Math.min(1, (cur - g.start) / span)) : cur >= g.target ? 1 : 0;
    const hit = span >= 0 ? cur >= g.target : cur <= g.target;
    return `<li class="gl-item gl-num ${hit ? "is-done" : ""}">
      <span class="gl-pct">${Math.round(p * 100)}<em>%</em></span>
      <div class="gl-main"><b>${esc(g.title)}</b>
        <div class="gl-bar"><i style="--p:${p * 100}%"></i></div>
        <div class="gl-meta">${area}<small>${hit ? "Goal reached. Set the next one." : `${esc(cur)}${esc(g.unit || "")} now · goal ${esc(g.target)}${esc(g.unit || "")}`}</small>
        ${g.auto === "skin" ? `<small class="gl-auto">Updates with each scan</small>` : `<form class="gl-log" data-gl-log="${g.id}"><input name="v" inputmode="decimal" placeholder="Update" aria-label="New value for ${esc(g.title)}"><button class="link">Save</button></form>`}</div></div>${del}</li>`;
  }
  return `<li class="gl-item ${g.doneAt ? "is-done" : ""}">
    <button type="button" class="gl-tick" data-gl-once="${g.id}" aria-pressed="${!!g.doneAt}" aria-label="Done: ${esc(g.title)}"><i>${TICK}</i></button>
    <div class="gl-main"><b>${esc(g.title)}</b><div class="gl-meta">${area}<small>${g.doneAt ? `Done ${new Date(g.doneAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "One-time goal"}</small></div></div>${del}</li>`;
}

export function goalsHTML(me) {
  const list = loadGoals(), sug = suggestions(me, list);
  const daily = list.filter((g) => g.kind === "daily"), doneToday = daily.filter((g) => g.done?.[dk()]).length;
  const sub = list.length ? (daily.length ? `${doneToday} of ${daily.length} daily goals done today` : `${list.length} goal${list.length === 1 ? "" : "s"} in progress`) : "Pick a few to start. You can change them any time.";
  return `<section class="td-card glass gl" id="goals">
    <header class="gl-head"><div><p class="label">Your goals</p><h2>${list.length ? "What you're working on" : "Set your own goals"}</h2><p class="muted gl-sub">${esc(sub)}</p></div>
      ${list.length && list.length < MAX ? `<button type="button" class="btn btn-glass btn-sm" data-gl-add>Add a goal</button>` : ""}</header>
    ${list.length ? `<ul class="gl-list">${list.map(goalRow).join("")}</ul>` : ""}
    <div class="gl-new ${list.length ? "" : "is-open"}">
      ${sug.length ? `<p class="gl-hint">Suggested from your scan</p><div class="gl-sugs">${sug.map((s, i) => `<button type="button" class="gl-sug" data-gl-sug="${i}"><span class="gl-area gl-${s.area}">${AREAS[s.area]}</span>${esc(s.title)}<b>+</b></button>`).join("")}</div>` : ""}
      <form class="gl-form" data-gl-form>
        <p class="gl-hint">Or write your own</p>
        <input name="title" maxlength="60" required placeholder="e.g. Clear up my forehead, Lose 5 kg, Grow my hair out" aria-label="Your goal">
        <div class="gl-form-row">
          <select name="kind" aria-label="How to track it"><option value="daily">Tick it every day</option><option value="number">Reach a number</option><option value="once">Do it once</option></select>
          <select name="area" aria-label="Area"><option value="habit">Habit</option><option value="looks">Looks</option><option value="skin">Skin</option><option value="body">Body</option></select>
        </div>
        <div class="gl-form-row gl-nums" hidden>
          <input name="start" inputmode="decimal" placeholder="Where you are now" aria-label="Where you are now">
          <input name="target" inputmode="decimal" placeholder="Your goal" aria-label="Your goal number">
          <input name="unit" maxlength="6" placeholder="Unit (kg, cm…)" aria-label="Unit">
        </div>
        <button class="btn btn-ink btn-sm">Add goal</button>
      </form>
    </div>
  </section>`;
}

const AREA_WORDS = [
  ["skin", /skin|acne|spot|pimple|breakout|clear|pore|redness|spf|sunscreen|moistur|forehead|scar|oil|dark circle|under.?eye/i],
  ["body", /kg|lb|pound|weight|lose|gain|muscle|gym|run|walk|push.?up|workout|train|fit|abs|sleep|step|cardio|protein|bulk|cut down/i],
  ["looks", /hair|cut|beard|jaw|brow|frame|glasses|style|outfit|look|teeth|smile|posture|fade|grow/i],
];
const guessArea = (t) => (AREA_WORDS.find(([, re]) => re.test(t)) || ["habit"])[0];

export function wireGoals(root, me, rerender) {
  const box = root.querySelector("#goals"); if (!box) return;
  const edit = (id, fn) => { const list = loadGoals(), g = list.find((x) => x.id === +id); if (!g) return; fn(g); save(list); rerender(); };
  const add = (g) => { const list = loadGoals(); if (list.length >= MAX) return; list.push({ id: Date.now(), created: Date.now(), done: {}, ...g }); save(list); rerender(); };
  box.querySelector("[data-gl-add]")?.addEventListener("click", () => { const n = box.querySelector(".gl-new"); n.classList.toggle("is-open"); n.querySelector("input[name=title]")?.focus(); });
  box.querySelectorAll("[data-gl-tick]").forEach((b) => b.addEventListener("click", () => edit(b.dataset.glTick, (g) => { g.done = g.done || {}; g.done[dk()] ? delete g.done[dk()] : (g.done[dk()] = 1); })));
  box.querySelectorAll("[data-gl-once]").forEach((b) => b.addEventListener("click", () => edit(b.dataset.glOnce, (g) => { g.doneAt = g.doneAt ? null : Date.now(); })));
  box.querySelectorAll("[data-gl-del]").forEach((b) => b.addEventListener("click", () => {
    if (!b.classList.contains("confirm")) { b.classList.add("confirm"); b.textContent = "Remove?"; setTimeout(() => { if (b.isConnected) { b.classList.remove("confirm"); b.textContent = "×"; } }, 3500); return; }
    save(loadGoals().filter((g) => g.id !== +b.dataset.glDel)); rerender();
  }));
  box.querySelectorAll("[data-gl-log]").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault(); const v = parseFloat(f.v.value); if (!Number.isFinite(v)) return;
    edit(f.dataset.glLog, (g) => { g.current = v; });
  }));
  const sug = suggestions(me, loadGoals());
  box.querySelectorAll("[data-gl-sug]").forEach((b) => b.addEventListener("click", () => { add({ ...sug[+b.dataset.glSug] }); }));
  const form = box.querySelector("[data-gl-form]");
  if (form) {
    const nums = form.querySelector(".gl-nums");
    form.kind.addEventListener("change", () => { nums.hidden = form.kind.value !== "number"; });
    // Pick the likely area as they type; they can still change it.
    let touched = false;
    form.area.addEventListener("change", () => { touched = true; });
    form.title.addEventListener("input", () => { if (!touched) form.area.value = guessArea(form.title.value); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = form.title.value.trim(); if (!title) return;
      const g = { title, kind: form.kind.value, area: form.area.value };
      if (g.kind === "number") {
        const s = parseFloat(form.start.value), t = parseFloat(form.target.value);
        if (!Number.isFinite(s) || !Number.isFinite(t)) { form.target.focus(); form.target.placeholder = "Add both numbers"; return; }
        Object.assign(g, { start: s, target: t, current: s, unit: form.unit.value.trim() });
      }
      add(g);
    });
  }
}
