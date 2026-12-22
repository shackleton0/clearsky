// Today: the page people come back to. Looks first (your scan, skin score and goals), then the daily work: skin routine with streaks, body habits,
// a 10-minute daily workout, a 30-day program, progress photos and the skin score trend. Everything is stored in this browser only.
// Free: 7-day preview from the first visit, then Plus. The barber card stays free.
import { CONFIG } from "./config.js";
import { PRODUCTS } from "./products.js";
import { PROGRAMS, fill } from "./programs.js";
import { loadMe } from "./snapshot.js";
import { premium } from "./lock.js";
import { showFull } from "./barber.js";
import { shopSummary } from "./plan.js";
import { briefingHTML, wireBriefing, checkinHTML, wireCheckin, loadLog } from "./daily.js";
import { accountsOn, initAuth, mountNavAccount, onAuth, currentUser, displayName, startTrial, setReminder, reminderOn } from "./auth.js";
import { analyse, factOfDay, greeting } from "./insights.js";
import { shareInvite } from "./share.js";
import { pushSoon, syncing } from "./sync.js";
import { bodyHTML, workoutHTML, wireBody, bodyToday, bodyDay, strengthWeek } from "./body.js";
import { goalsHTML, wireGoals, loadGoals } from "./goals.js";
import { tx, allPhotos } from "./photostore.js";
import { keepStorage, syncPhotos, backupOn, setBackup, removeBackup } from "./photobackup.js";
import { SUBS, TIERS, shown } from "./checkin.js";

const root = document.getElementById("today");
const DAY = 864e5, TRIAL_DAYS = 7;
const K = { days: "clearsky.days.v1", prog: "clearsky.program.v1", trial: "clearsky.trial.v1", checkins: "clearsky.checkins.v1" };
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } pushSoon(); };
const sod = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dk = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const between = (a, b) => Math.round((sod(b) - sod(a)) / DAY);
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';

let me = loadMe();

// ---------- Access ----------
// The 7-day free trial needs an account with an email. It starts on the server the first time a
// signed-in person opens Today, so clearing the browser or switching phones doesn't restart it.
// (If accounts are switched off in config.js, the trial falls back to this browser only.)
let authDone = !accountsOn(), serverStart = null;
const needsAccount = () => accountsOn() && authDone && !currentUser();
function trial() {
  let t = get(K.trial, null);
  const invited = (() => { try { return localStorage.getItem("clearsky.invited.v1") === "1"; } catch { return false; } })();
  if (accountsOn()) {
    if (!authDone) { /* still checking the account: keep whatever this device knew */ }
    else if (!currentUser()) return { left: 0, total: TRIAL_DAYS, needsAccount: true };
    else if (serverStart && (!t || t.start !== serverStart)) { t = { ...(t || {}), start: serverStart, invited: t?.invited ?? invited }; put(K.trial, t); }
  } else if (!t && me) { t = { start: Date.now(), invited }; put(K.trial, t); }
  const total = TRIAL_DAYS + (t?.invited ? 7 : 0) + (t?.bonus || 0);
  const left = t ? Math.max(0, total - between(t.start, Date.now())) : 0;
  return { left, total, shared: !!t?.shared, invited: !!t?.invited };
}
const access = () => premium() || trial().left > 0;

// ---------- Routine + streak ----------
const week = () => Math.floor(between(me.firstAt, Date.now()) / 7) + 1;
function steps(when) {
  return (me.regimen[when] || []).filter((s) => PRODUCTS[s.key] && s.week <= week())
    .map((s) => ({ key: s.key, step: PRODUCTS[s.key].step, prod: `${PRODUCTS[s.key].brand} ${PRODUCTS[s.key].name}` }));
}
const days = () => get(K.days, {});
function complete(rec) {
  if (!rec) return false;
  const am = steps("am"), pm = steps("pm");
  return am.every((s) => rec.am?.includes(s.key)) && pm.every((s) => rec.pm?.includes(s.key));
}
function streak() {
  const d = days();
  let t = sod(), n = 0;
  if (!complete(d[dk(t)])) t -= DAY; // today isn't over yet
  while (complete(d[dk(t)])) { n++; t -= DAY; }
  let best = 0, run = 0;
  for (let i = 120; i >= 0; i--) { run = complete(d[dk(sod() - i * DAY)]) ? run + 1 : 0; best = Math.max(best, run); }
  return { n, best: Math.max(best, n) };
}

// ---------- Rendering ----------
function render() {
  if (!me) return empty();
  const open = access(), plus = premium(), t = trial();
  const dayN = between(me.firstAt, Date.now()) + 1;
  const st = streak();
  const insight = analyse({ log: loadLog(), days: days(), done: complete, scans: (get(K.checkins, { entries: [] }).entries || []), firstAt: me.firstAt });
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const scans = get(K.checkins, { entries: [] }).entries || [], lastScore = scans[scans.length - 1]?.score;
  const goals = loadGoals(), dailyGoals = goals.filter((g) => g.kind === "daily"), goalsDone = dailyGoals.filter((g) => g.done?.[dk()]).length;
  const hello = st.n >= 3 ? `${st.n} days in a row. Keep it going.` : dayN === 1 ? "Day one. Here's your face, read. Set a goal and start there." : "Your look, your goals and today's steps, all in one place.";

  const tab = currentTab();
  root.innerHTML = `
    <header class="td-hero">
      <p class="label">${esc(date)}</p>
      <h1>${esc(greeting(firstName()))}</h1>
      <p class="td-hello">${esc(hello)}</p>
      <div class="td-stats">
        <div class="td-stat td-stat-ring">${ring(st.n)}<span><b>${st.n}</b><small>day streak</small></span></div>
        <div class="td-stat"><small>Skin score</small><b>${lastScore ?? "—"}</b><span class="td-stat-sub">${lastScore != null ? esc(TIERS.find((x) => lastScore >= x.min).name) : "Scan to get one"}</span></div>
        <div class="td-stat"><small>Goals today</small><b>${dailyGoals.length ? `${goalsDone}/${dailyGoals.length}` : goals.length || "—"}</b><span class="td-stat-sub">${goals.length ? `${goals.length} set` : "Set your first"}</span></div>
        <div class="td-stat"><small>Body today</small><b>${Math.round(bodyToday() * 100)}%</b><span class="td-stat-sub">${strengthWeek()}/3 workouts</span></div>
      </div>
    </header>
    <nav class="td-tabs" role="tablist" aria-label="Today">
      ${TABS.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${id === tab}">${label}${badge(id, open)}</button>`).join("")}
    </nav>
    ${plus ? "" : t.needsAccount ? `<section class="td-start glass"><div><b>Start your free 7-day trial</b><span>Add your email to unlock your routine, goals, workouts and progress photos. No card needed.</span></div><a class="btn btn-ink btn-sm" href="${TRIAL_URL}">Start free trial</a></section>`
      : open ? `<p class="td-trial"><span>Free trial</span>${t.left} day${t.left === 1 ? "" : "s"} left to try everything on this page.${t.invited ? " (2 weeks, thanks to your invite)" : ""}</p>` : ""}

    <div class="td-panel" data-panel="look" ${tab === "look" ? "" : "hidden"}>
      ${looksCard()}
      <section class="td-fact"><span class="td-fact-ic" aria-hidden="true">✦</span><div><small>Today's fact</small><p>${esc(factOfDay())}</p></div></section>
      ${readCard(insight, plus)}
      ${nextUp("goals", "Next: set your goals", "Pick what you want to change and tick it off as you go.")}
    </div>

    <div class="td-panel" data-panel="goals" ${tab === "goals" ? "" : "hidden"}>
      ${goalsHTML(me)}
      <section class="td-card glass td-program ${open ? "" : "is-locked"}">${program()}${open ? "" : lockCard("Daily programs", "A small task each day for 30 days: clearer skin, a stronger body, sharper habits, your best cut.")}</section>
      ${nextUp("daily", "Next: today's steps", "Your routine, the forecast and a 10-minute workout.")}
    </div>

    <div class="td-panel" data-panel="daily" ${tab === "daily" ? "" : "hidden"}>
      ${briefingHTML(oneThing(open))}
      <div class="td-grid">
        <section class="td-card glass td-routine ${open ? "" : "is-locked"}" id="routine">
          <header><p class="label">Skin routine</p><h2>Today's steps</h2></header>
          ${checklist("am", "Morning", SUN)}${checklist("pm", "Evening", MOON)}
          ${history()}
          <button type="button" class="btn btn-glass btn-sm td-remind">Add daily reminders to my calendar</button>
          ${open ? "" : lockCard("Keep your streak going", "Tick off your routine, build streaks and get daily reminders with Plus.")}
        </section>
        <div class="td-side">
          ${checkinHTML(plus, (k) => complete(days()[k]))}
        </div>
      </div>
      <details class="td-more" ${moreOpen() ? "open" : ""}>
        <summary><span><b>Body &amp; lifestyle</b><small>10-minute workouts, sleep, water, posture and products</small></span><i aria-hidden="true"></i></summary>
        <div class="td-more-in">
          ${workoutHTML(open, me.firstAt).replace(/<\/section>$/, (open ? "" : lockCard("10-minute workouts", "No equipment. Upper, lower and core days that get a little harder each week.")) + "</section>")}
          ${bodyHTML(open).replace("</section>", (open ? "" : lockCard("Your whole body", "Daily habits for movement, sleep, food and posture, with your week at a glance.")) + "</section>")}
          ${productsCard()}
        </div>
      </details>
    </div>

    <div class="td-panel" data-panel="progress" ${tab === "progress" ? "" : "hidden"}>
      <section class="td-card glass td-photos ${open ? "" : "is-locked"}" id="photos">${photosShell()}${open ? "" : lockCard("See your progress", "Same-angle photos with a before-and-after slider. They never leave your phone.")}</section>
      ${inviteCard(plus, t)}
    </div>
    <p class="td-fine">${syncing() ? "Your progress is saved to your account and syncs across devices. Photos stay on this phone unless you turn on backup." : `Saved in this browser only. <a href="account.html?next=today.html">Sign in</a> to keep your progress on any device.`} Not medical advice: if spots are painful, deep or scarring, see a doctor.</p>`;
  wire(open);
}

// Long detail (the workout's moves, the body week grid) stays one tap away so Daily reads as a short list.
const openFolds = new Set();
function fold(card, hide, label, countSel) {
  const box = root.querySelector(card); if (!box || box.classList.contains("is-locked")) return;
  const els = hide.flatMap((h) => [...box.querySelectorAll(h)]); if (!els.length) return;
  const n = countSel ? box.querySelectorAll(countSel).length : 0;
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "fold-btn"; btn.textContent = label(n);
  const set = (open) => { els.forEach((e) => e.classList.toggle("fold-hide", !open)); btn.setAttribute("aria-expanded", open); btn.textContent = open ? "Hide" : label(n); open ? openFolds.add(card) : openFolds.delete(card); };
  btn.onclick = () => set(btn.getAttribute("aria-expanded") !== "true");
  if (card === "#bd") box.querySelector(".bd-list").after(btn); else els[0].before(btn); set(openFolds.has(card));
}

// ---------- Tabs ----------
// Today is split into four short screens instead of one long scroll. The tab is kept in the
// address (#look, #goals, #daily, #progress) so the phone's bottom bar and links can open one.
const TABS = [["look", "Your look"], ["goals", "Goals"], ["daily", "Daily"], ["progress", "Progress"]];
const TAB_KEY = "clearsky.tab.v1";
function currentTab() {
  const h = location.hash.replace("#", "");
  if (TABS.some(([id]) => id === h)) return h;
  try { const t = localStorage.getItem(TAB_KEY); if (TABS.some(([id]) => id === t)) return t; } catch { /* private mode */ }
  return "look";
}
function badge(id, open) {
  if (id === "goals") { const g = loadGoals().filter((x) => x.kind === "daily"); const left = g.filter((x) => !x.done?.[dk()]).length; return left ? `<i class="td-badge">${left}</i>` : ""; }
  if (id === "daily" && open) { const rec = days()[dk()] || {}; const left = ["am", "pm"].reduce((n, w) => n + steps(w).filter((x) => !(rec[w] || []).includes(x.key)).length, 0); return left ? `<i class="td-badge">${left}</i>` : ""; }
  return "";
}
// The extras on Daily stay folded unless someone opened them last time.
const MORE_KEY = "clearsky.more.v1";
const moreOpen = () => { try { return localStorage.getItem(MORE_KEY) === "1"; } catch { return false; } };
const nextUp = (id, h, p) => `<button type="button" class="td-next glass" data-tab-go="${id}"><span><b>${esc(h)}</b><small>${esc(p)}</small></span><i aria-hidden="true">→</i></button>`;
export function showTab(id, scroll = true) {
  if (!TABS.some(([x]) => x === id)) return;
  root.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== id; });
  root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === id));
  try { localStorage.setItem(TAB_KEY, id); } catch { /* private mode */ }
  window.history.replaceState(null, "", `#${id}`);
  window.dispatchEvent(new Event("clearsky:tab")); // keeps the bottom bar's Today / Goals highlight in step
  if (scroll) { const tb = root.querySelector(".td-tabs"); if (tb && tb.getBoundingClientRect().top < 0) tb.scrollIntoView({ block: "start" }); }
}

// Your look: the scan, front and centre. Face shape, skin score with sub-scores, what suits you, and
// what to work on, with the rescan one tap away.
function looksCard() {
  const L = me.looks || {}, e = get(K.checkins, { entries: [] }).entries || [], last = e[e.length - 1];
  const since = between(me.at, Date.now()), next = last ? sod(last.t) + 7 * DAY : Date.now(), due = Date.now() >= next;
  const tier = last ? TIERS.find((x) => last.score >= x.min) : null, nextTier = last ? [...TIERS].reverse().find((x) => x.min > last.score) : null;
  const delta = e.length > 1 ? last.score - e[0].score : null;
  // About a month back: the newest check-in at least 28 days before the latest one.
  const month = last ? [...e].reverse().find((x) => last.t - x.t >= 28 * DAY) : null;
  const recap = month ? (() => {
    const moved = Object.keys(SUBS).filter((k) => last.subs?.[k] != null && month.subs?.[k] != null && Math.abs(last.subs[k] - month.subs[k]) > 2)
      .map((k) => `${SUBS[k].label} ${shown(k, month.subs[k])} → ${shown(k, last.subs[k])}`).slice(0, 2);
    return `<a class="lk-recap" href="#progress" data-tab-go="progress"><b>Your month</b><span>Score ${month.score} → ${last.score}${moved.length ? ` · ${moved.join(" · ")}` : ""}</span><i>See before &amp; after →</i></a>`;
  })() : "";
  const pts = e.slice(-8);
  const spark = pts.length > 1 ? (() => {
    const W = 200, H = 44, lo = Math.min(...pts.map((x) => x.score)) - 4, hi = Math.max(...pts.map((x) => x.score)) + 4;
    const xy = pts.map((x, i) => [(i / (pts.length - 1)) * W, H - ((x.score - lo) / (hi - lo || 1)) * H]);
    return `<svg class="lk-spark" viewBox="-4 -6 ${W + 8} ${H + 12}" aria-hidden="true"><polyline points="${xy.map((p) => p.join(",")).join(" ")}"/>${xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join("")}</svg>`;
  })() : "";
  const R = 52, C = 2 * Math.PI * R;
  const gauge = `<div class="lk-gauge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${R}" class="bg"/><circle cx="60" cy="60" r="${R}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (last?.score || 0) / 100)}"/></svg>
    <div><b>${last ? last.score : "—"}</b><small>${last ? esc(tier.name) : "No score yet"}</small></div></div>`;
  const subs = last?.subs ? `<ul class="lk-subs">${Object.entries(SUBS).map(([k, m]) => { const v = shown(k, last.subs[k]); return v == null ? "" : `<li class="${m.lower ? "is-lower" : ""}"><span>${esc(m.label)}${m.lower ? "<small>lower is better</small>" : ""}</span><i style="--p:${v}%"></i><b>${v}</b></li>`; }).join("")}</ul>` : `<p class="muted lk-none">Scan close up, in daylight, facing the light. ClearSky only scores skin from a clear photo.</p>`;
  const facts = [
    L.symmetry ? ["Symmetry", `${L.symmetry}<em>/100</em>`] : null,
    L.tilt ? ["Eye tilt", esc(L.tilt)] : null,
    L.undertone ? ["Undertone", esc(L.undertone[0].toUpperCase() + L.undertone.slice(1))] : null,
    L.contrast ? ["Contrast", esc(L.contrast[0].toUpperCase() + L.contrast.slice(1))] : null,
  ].filter(Boolean);
  const cut = L.hair?.name || me.cuts?.[0];
  const best = [
    cut ? `<div class="lk-best-i"><small>Best cut</small><b>${esc(cut)}</b>${me.barber ? `<button type="button" class="link" data-show-barber>Barber card</button>` : ""}</div>` : "",
    L.frames ? `<div class="lk-best-i"><small>Best frames</small><b>${esc(L.frames.name)}</b></div>` : "",
    L.palette?.length ? `<div class="lk-best-i"><small>Your colours</small><span class="lk-pal">${L.palette.map((c) => `<i style="--c:${esc(c.hex)}" title="${esc(c.name)}"></i>`).join("")}</span></div>` : "",
  ].join("");
  const focus = (L.focus || (me.priorities || []).map((t) => ({ title: t }))).slice(0, 3);
  return `<section class="td-card glass lk" id="looks">
    <div class="lk-top">
      <div><p class="label">Your look · scanned ${since === 0 ? "today" : since === 1 ? "yesterday" : `${since} days ago`}</p>
        <h2 class="lk-title">${L.shapePath ? `<svg viewBox="0 0 72 88" class="lk-shape" aria-hidden="true"><path d="${esc(L.shapePath)}"/></svg>` : ""}${esc(me.shape || "Your")} face</h2></div>
      <div class="lk-cta"><a class="btn ${due ? "btn-ink" : "btn-glass"} btn-sm" href="start.html#scan">${due ? (last ? "Rescan for this week's score" : "Scan for your skin score") : "Rescan"}</a>
        <small>${due ? "Takes about a minute" : `Next weekly check-in ${new Date(next).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`}</small>
        ${accountsOn() && currentUser() ? `<label class="lk-remind"><input type="checkbox" data-remind ${reminderOn() ? "checked" : ""}> Email me when it's time</label>` : ""}</div>
    </div>
    <div class="lk-grid">
      <div class="lk-skin"><p class="lk-h">Skin score</p>${gauge}
        <p class="lk-delta">${delta != null ? `<b class="${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "+" : ""}${delta}</b> since your first scan` : last ? "Your first reading. Rescan weekly to see it move." : ""}${nextTier && last ? `<br><span>${nextTier.min - last.score} point${nextTier.min - last.score === 1 ? "" : "s"} to ${esc(nextTier.name)}</span>` : ""}</p>${spark}</div>
      <div class="lk-mid"><p class="lk-h">Breakdown</p>${subs}
        ${facts.length ? `<dl class="lk-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}</div>
      <div class="lk-side">${best ? `<p class="lk-h">What suits you</p><div class="lk-best">${best}</div>` : ""}
        ${focus.length ? `<p class="lk-h">Work on</p><ol class="lk-focus">${focus.map((f) => `<li><b>${esc(f.title)}</b></li>`).join("")}</ol>` : ""}</div>
    </div>
    ${recap}
    ${me.looks ? "" : `<p class="lk-old">Rescan once to see your full breakdown here.</p>`}
  </section>`;
}

function firstName() {
  let n = ""; try { n = JSON.parse(localStorage.getItem("clearsky.intake.v1"))?.name || ""; } catch { /* private mode */ }
  if (!n && accountsOn() && currentUser()) n = displayName();
  return (n || "").split(/[\s.@]+/)[0];
}

// Clearsky's read: everything synthesised into a few plain sentences. Headline free, detail Plus.
function readCard(a, plus) {
  const lvl = ["Getting to know you", "First look", "What your skin likes", "Deeper patterns", "Your month"][a.level];
  const body = a.lines.length ? `<ul class="rd-lines">${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "";
  const focus = a.focus ? `<div class="rd-focus"><small>Your focus this week</small><b>${esc(a.focus[0])}</b><span>${esc(a.focus[1])}</span></div>` : "";
  const more = a.n < 28 ? `<p class="rd-next">${a.n < 5 ? `Patterns unlock at 5 check-ins` : a.n < 14 ? `Next-day effects and weekday patterns unlock at 14 check-ins` : `Your monthly read unlocks at 28 check-ins`} · ${a.n} so far</p>` : "";
  return `<section class="td-card glass rd ${!plus && a.level ? "is-teaser" : ""}">
    <div class="rd-top"><p class="label">Clearsky's read · ${lvl}</p><span class="rd-lvl">${[0, 1, 2, 3, 4].map((x) => `<i class="${x <= a.level ? "on" : ""}"></i>`).join("")}</span></div>
    <h2>${esc(a.headline)}</h2>
    ${a.level ? `<div class="rd-body">${body}${focus}${!plus ? `<div class="rd-lock"><b>See your full read</b><span>Every pattern Clearsky finds, and your focus for the week.</span><a class="btn btn-ink btn-sm" href="pricing.html">Unlock with Plus</a></div>` : ""}</div>` : ""}
    ${more}
  </section>`;
}

// The single most useful thing to do next, shown in the morning briefing.
function oneThing(open) {
  const h = new Date().getHours(), rec = days()[dk()] || {};
  const left = (w) => steps(w).filter((s) => !(rec[w] || []).includes(s.key));
  const p = get(K.prog, null), prog = p && PROGRAMS.find((x) => x.id === p.id);
  const n = p ? Math.min(30, between(p.start, Date.now()) + 1) : 0;
  // Core first: the skin routine, then the goals people set, then the check-in. Body extras come last.
  if (open && h < 15 && left("am").length) return ["Morning routine", `${left("am").length} step${left("am").length === 1 ? "" : "s"}: ${left("am").map((s) => s.step.toLowerCase()).join(", ")}. About two minutes.`];
  if (open && h >= 17 && left("pm").length) return ["Evening routine", `${left("pm").length} step${left("pm").length === 1 ? "" : "s"} before bed: ${left("pm").map((s) => s.step.toLowerCase()).join(", ")}.`];
  const g = loadGoals().filter((x) => x.kind === "daily" && !x.done?.[dk()]);
  if (g.length) return [g[0].title, `One of your goals for today${g.length > 1 ? `, and ${g.length - 1} more` : ""}. Tick it on the Goals tab.`];
  if (open && prog && !(p.done || []).includes(n)) return [fill(prog.days[n - 1][0], me), fill(prog.days[n - 1][1], me)];
  const log = loadLog()[dk()];
  if (!log || log.stress == null) return ["Your daily check-in", "Six taps, ten seconds. It's how Clearsky learns what your skin responds to."];
  if (shopSummary(me.regimen).owned === 0) return ["Get your first product", "Sunscreen first. It's the one that makes the biggest difference."];
  return ["You're on track", "Everything for today is done. Get some sleep."];
}

function productsCard() {
  const s = shopSummary(me.regimen);
  const done = s.owned >= s.n;
  return `<a class="td-card glass td-prod" href="products.html">
    <p class="label">Your products · free</p>
    <h3>${done ? "You have everything" : `${s.owned} of ${s.n} ready`}</h3>
    <p class="muted">${done ? "Restock when something runs low." : `About CA$${Math.round(s.left)} left to buy. See exactly what to get and where.`}</p>
    <i class="td-prod-bar" style="--p:${s.n ? (s.owned / s.n) * 100 : 0}%"></i>
    <span class="td-prod-go">${done ? "View list" : "See what to buy"} <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4"/></svg></span>
  </a>`;
}

function inviteCard(plus, t) {
  const bonus = !plus && !t.shared;
  return `<section class="td-card glass td-invite">
    <p class="label">Invite a friend</p>
    <h3>${bonus ? "Get 7 more free days" : "Share Clearsky"}</h3>
    <p class="muted">${bonus ? "Send Clearsky to a friend and your free preview gets a week longer. They get two free weeks instead of one." : "Your friend gets two free weeks of Today instead of one."}</p>
    <button type="button" class="btn btn-glass btn-sm" data-invite>Send invite link</button>
  </section>`;
}

const INSTALL_KEY = "clearsky.installcard.v1";

function ring(n) {
  const p = Math.min(1, n / 30), r = 26, c = 2 * Math.PI * r;
  return `<svg class="td-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="bg"/><circle cx="32" cy="32" r="${r}" class="fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`;
}

function checklist(when, title, icon) {
  const list = steps(when), rec = days()[dk()] || {}, done = rec[when] || [];
  const n = list.filter((s) => done.includes(s.key)).length;
  return `<div class="td-list ${n === list.length ? "done" : ""}">
    <div class="td-list-head"><span class="td-ic">${icon}</span><b>${title}</b><small>${n}/${list.length}</small></div>
    <ul>${list.map((s) => `<li><button type="button" class="td-check" data-when="${when}" data-key="${esc(s.key)}" aria-pressed="${done.includes(s.key)}"><i>${TICK}</i><span><b>${esc(s.step)}</b><small>${esc(s.prod)}</small></span></button></li>`).join("")}</ul>
  </div>`;
}

function history() {
  const d = days();
  const cells = Array.from({ length: 14 }, (_, i) => { const t = sod() - (13 - i) * DAY; const rec = d[dk(t)]; const c = complete(rec) ? "full" : rec && (rec.am?.length || rec.pm?.length) ? "part" : ""; return `<i class="${c}" title="${new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })}"></i>`; }).join("");
  return `<div class="td-hist"><p class="label">Last 14 days</p><div>${cells}</div></div>`;
}

function program() {
  const p = get(K.prog, null), prog = p && PROGRAMS.find((x) => x.id === p.id);
  if (!prog) return `<header><p class="label">30-day programs</p><h2>Pick one to start</h2></header>
    <div class="td-progs">${PROGRAMS.map((x) => `<button type="button" class="td-prog" data-start="${x.id}"><b>${esc(x.name)}</b><small>${esc(fill(x.blurb, me))}</small><span>Start</span></button>`).join("")}</div>`;
  const n = Math.min(30, between(p.start, Date.now()) + 1), task = prog.days[n - 1], did = (p.done || []).includes(n);
  return `<header><p class="label">${esc(prog.name)} · Day ${n} of 30</p><h2>${esc(fill(task[0], me))}</h2></header>
    <p class="td-task">${esc(fill(task[1], me))}</p>
    <p class="td-why"><b>Why:</b> ${esc(fill(task[2], me))}</p>
    <button type="button" class="btn ${did ? "btn-glass" : "btn-ink"} btn-sm" data-task="${n}">${did ? "Done for today ✓" : "Mark as done"}</button>
    <div class="td-dots" aria-label="Program progress">${Array.from({ length: 30 }, (_, i) => `<i class="${(p.done || []).includes(i + 1) ? "on" : i + 1 === n ? "now" : ""}"></i>`).join("")}</div>
    <button type="button" class="link td-switch">Switch program</button>`;
}

function score() {
  const e = get(K.checkins, { entries: [] }).entries || [];
  const last = e[e.length - 1], next = last ? sod(last.t) + 7 * DAY : Date.now();
  const due = Date.now() >= next;
  const pts = e.slice(-8);
  const spark = pts.length > 1 ? (() => {
    const W = 240, H = 64, lo = Math.min(...pts.map((x) => x.score)) - 4, hi = Math.max(...pts.map((x) => x.score)) + 4;
    const xy = pts.map((x, i) => [(i / (pts.length - 1)) * W, H - ((x.score - lo) / (hi - lo || 1)) * H]);
    return `<svg class="td-spark" viewBox="-4 -6 ${W + 8} ${H + 12}" aria-hidden="true"><polyline points="${xy.map((p) => p.join(",")).join(" ")}"/>${xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join("")}</svg>`;
  })() : "";
  return `<p class="label">Skin score</p>
    ${last ? `<p class="td-big">${last.score}<small>${pts.length > 1 ? `${last.score - pts[0].score >= 0 ? "+" : ""}${last.score - pts[0].score} since you started` : "your first reading"}</small></p>${spark}` : `<p class="muted">No score yet. Scan close up in good light to get one.</p>`}
    <a class="btn ${due ? "btn-ink" : "btn-glass"} btn-sm" href="start.html#scan">${due ? "Do this week's check-in" : `Next check-in ${new Date(next).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`}</a>`;
}

const TRIAL_URL = "account.html?mode=signup&next=" + encodeURIComponent("today.html");
const lockCard = (h, p) => needsAccount()
  ? `<div class="td-lock"><span class="td-lock-ic">${LOCK}</span><b>${esc(h)}</b><p>Free for 7 days. Just add your email.</p><a class="btn btn-ink btn-sm" href="${TRIAL_URL}">Start free trial</a></div>`
  : `<div class="td-lock"><span class="td-lock-ic">${LOCK}</span><b>${esc(h)}</b><p>${esc(p)}</p><a class="btn btn-ink btn-sm" href="pricing.html">See Plus</a></div>`;

function empty() {
  root.innerHTML = `<div class="td-empty glass">
    <p class="label">Today</p><h1>Scan first, then come back here.</h1>
    <p class="muted">Your face shape, skin score, best cut and colours, plus goals and a daily routine, all come from one scan. It takes about a minute and nothing leaves your device.</p>
    <a class="btn btn-ink" href="start.html">Start my scan</a></div>`;
}

function wire(open) {
  root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  root.querySelector("[data-remind]")?.addEventListener("change", async (e) => {
    const en = get(K.checkins, { entries: [] }).entries || [], last = en[en.length - 1];
    const ok = await setReminder(e.target.checked, last ? sod(last.t) + 7 * DAY + 9 * 36e5 : null);
    const lbl = e.target.closest("label"); if (lbl) lbl.lastChild.textContent = ok ? (e.target.checked ? " Reminder on: we'll email you" : " Email me when it's time") : " Couldn't save. Try again later.";
  });
  root.querySelector(".td-more")?.addEventListener("toggle", (e) => { try { localStorage.setItem(MORE_KEY, e.target.open ? "1" : "0"); } catch { /* private mode */ } });
  root.querySelectorAll("[data-tab-go]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tabGo)));
  showTab(currentTab(), false);
  fold("#wo", [".wo-list", ".wo-fine"], (n) => `Show the ${n} moves`, ".wo-list > li");
  fold("#bd", [".bd-list > li:nth-child(n+4)", ".bd-week"], (n) => `Show ${n} more habits and your week`, ".bd-list > li:nth-child(n+4)");
  wireBriefing(root, render);
  wireCheckin(root, render);
  wireGoals(root, me, render);
  root.querySelector("[data-invite]")?.addEventListener("click", async (e) => {
    const b = e.currentTarget, ok = await shareInvite();
    if (!ok) return;
    const t = get(K.trial, null);
    if (t && !t.shared && !premium()) { put(K.trial, { ...t, shared: true, bonus: (t.bonus || 0) + 7 }); render(); }
    else b.textContent = ok === "copied" ? "Link copied" : "Sent";
  });
  root.querySelectorAll("[data-show-barber]").forEach((el) => el.addEventListener("click", () => {
    const b = me.barber, card = document.createElement("article");
    card.className = "bc-card";
    card.innerHTML = `<header class="bc-head"><p class="label">Show this to your barber</p><h4>${esc(b.name)}</h4></header><dl class="bc-rows">${[["Sides", b.sides], ["Top", b.top], ["Front", b.front], ["Style it", b.finish]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl><p class="bc-say"><span>Or just say</span>“${esc(b.say)}”</p>`;
    showFull(card);
  }));
  if (!open) return;
  wireBody(root, render);
  root.querySelectorAll(".td-check[data-when]").forEach((b) => b.addEventListener("click", () => {
    const d = days(), rec = d[dk()] || { am: [], pm: [] }, l = rec[b.dataset.when] || [];
    rec[b.dataset.when] = l.includes(b.dataset.key) ? l.filter((x) => x !== b.dataset.key) : [...l, b.dataset.key];
    d[dk()] = rec; put(K.days, d); render();
  }));
  root.querySelector(".td-remind")?.addEventListener("click", reminders);
  root.querySelectorAll("[data-start]").forEach((b) => b.addEventListener("click", () => { put(K.prog, { id: b.dataset.start, start: sod(), done: [] }); render(); }));
  root.querySelector("[data-task]")?.addEventListener("click", (e) => {
    const p = get(K.prog, null), n = +e.currentTarget.dataset.task;
    p.done = (p.done || []).includes(n) ? p.done.filter((x) => x !== n) : [...(p.done || []), n]; put(K.prog, p); render();
  });
  root.querySelector(".td-switch")?.addEventListener("click", () => { put(K.prog, null); localStorage.removeItem(K.prog); render(); });
  photos();
}

// Two repeating calendar events. Works in Apple, Google and Outlook calendars, no app needed.
function reminders() {
  const pad = (n) => String(n).padStart(2, "0"), d = new Date();
  const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const ev = (id, hm, title, desc) => ["BEGIN:VEVENT", `UID:clearsky-${id}-${ymd}@clearsky`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${ymd}T${hm}00`, `DTEND:${ymd}T${hm.slice(0, 2)}${pad(+hm.slice(2) + 5)}00`, "RRULE:FREQ=DAILY", `SUMMARY:${title}`, `DESCRIPTION:${desc}`,
    "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "END:VALARM", "END:VEVENT"];
  const am = steps("am").map((s) => s.step).join(", "), pm = steps("pm").map((s) => s.step).join(", ");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clearsky//Routine//EN",
    ...ev("am", "0730", "Clearsky: morning routine", am), ...ev("pm", "2130", "Clearsky: evening routine", pm), "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "clearsky-routine.ics";
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- Progress photos (IndexedDB, this device only; see photostore.js) ----------
function photosShell() {
  return `<header class="td-ph-head"><div><p class="label">Your progress</p><h2>Before and after</h2>
      <p class="muted td-ph-tip">Every good scan saves a photo here, framed the same way, so you can see the change. Photos stay on this phone.</p></div>
      <label class="btn btn-glass btn-sm">Add a photo<input type="file" accept="image/*" capture="user" hidden id="phIn"></label></header>
    <div class="td-compare" id="phCmp" hidden></div>
    <div class="ph-chart" id="phChart"></div>
    <div class="ph-backup" id="phBackup"></div>
    <div class="td-ph-grid" id="phGrid"></div>`;
}

// Score over time, from the weekly check-ins.
function scoreChart() {
  const e = (get(K.checkins, { entries: [] }).entries || []).slice(-12);
  if (e.length < 2) return "";
  const W = 320, H = 90, lo = Math.min(...e.map((x) => x.score)) - 5, hi = Math.max(...e.map((x) => x.score)) + 5;
  const xy = e.map((x, i) => [(i / (e.length - 1)) * W, H - ((x.score - lo) / (hi - lo || 1)) * H]);
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `<div class="ph-chart-in"><p class="label">Skin score over time</p>
    <svg viewBox="-6 -10 ${W + 12} ${H + 20}" aria-label="Skin score from ${e[0].score} to ${e[e.length - 1].score}"><polyline points="${xy.map((p) => p.join(",")).join(" ")}"/>${xy.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.2"/><text x="${x}" y="${y - 8}">${e[i].score}</text>`).join("")}</svg>
    <div class="ph-chart-x"><span>${fmt(e[0].t)}</span><span>${fmt(e[e.length - 1].t)}</span></div></div>`;
}

async function shrink(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * s), height: Math.round(img.height * s) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
}

let synced = false;
function backupBox() {
  const box = root.querySelector("#phBackup"); if (!box) return;
  if (!accountsOn()) { box.innerHTML = ""; return; }
  if (!currentUser()) { box.innerHTML = `<p class="ph-bk-off">Photos live only on this phone. <a href="account.html?next=today.html%23progress">Sign in</a> to back them up privately.</p>`; return; }
  box.innerHTML = `<label class="ph-bk"><input type="checkbox" ${backupOn() ? "checked" : ""}><span><b>Back up my photos</b><small>Private to your account, so they survive a new phone or a cleared browser.</small></span></label><p class="ph-bk-st" aria-live="polite"></p>`;
  const st = box.querySelector(".ph-bk-st");
  box.querySelector("input").onchange = async (e) => {
    setBackup(e.target.checked);
    if (!e.target.checked) { st.textContent = "Backup off. Photos already backed up stay in your account until you delete them."; return; }
    st.textContent = "Backing up…";
    try { const r = await syncPhotos(); st.textContent = r ? `Backed up${r.down ? `, ${r.down} restored` : ""}.` : ""; if (r?.down) photos(); }
    catch (err) { console.error(err); st.textContent = "Backup isn't available right now. Try again later."; }
  };
}

async function photos() {
  const input = root.querySelector("#phIn"), grid = root.querySelector("#phGrid"), cmp = root.querySelector("#phCmp"), chart = root.querySelector("#phChart");
  if (!grid) return;
  chart.innerHTML = scoreChart();
  keepStorage(); backupBox();
  if (!synced && backupOn() && currentUser()) { synced = true; syncPhotos().then((r) => { if (r?.down) photos(); }).catch(() => {}); }
  input.onchange = async () => {
    const f = input.files[0]; if (!f) return;
    input.value = "";
    const blob = await shrink(f);
    await tx("readwrite", (s) => s.put({ id: Date.now(), at: Date.now(), blob }));
    syncPhotos().catch(() => {}); photos();
  };
  let list = [];
  try { list = await allPhotos(); } catch { grid.innerHTML = `<p class="muted">Photos can't be saved in this browser (private mode?).</p>`; return; }
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (!list.length) {
    cmp.hidden = false;
    cmp.innerHTML = `<div class="ph-empty"><b>Your "before" starts with your next scan</b><span>Scan in good light and the photo lands here automatically. Scan again each week to build your before and after.</span><a class="btn btn-ink btn-sm" href="start.html#scan">Scan now</a></div>`;
    grid.innerHTML = ""; return;
  }
  const urls = list.map((p) => URL.createObjectURL(p.blob));
  grid.innerHTML = `<p class="label ph-all">All photos</p>` + list.map((p, i) => `<figure><div class="td-ph-img"><img src="${urls[i]}" alt="Progress photo ${fmt(p.at)}" loading="lazy">
      <button type="button" class="td-ph-del" data-del="${p.id}" aria-label="Delete photo from ${fmt(p.at)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg></button></div>
      <figcaption>${fmt(p.at)}${p.score != null ? ` · ${p.score}` : ""}${i === 0 ? " · before" : ""}</figcaption></figure>`).join("");
  grid.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
    if (!b.classList.contains("confirm")) { // first tap asks, second tap deletes
      grid.querySelectorAll(".td-ph-del.confirm").forEach((x) => { x.classList.remove("confirm"); x.innerHTML = b.innerHTML; });
      b.classList.add("confirm"); b.textContent = "Delete?";
      setTimeout(() => b.isConnected && b.classList.contains("confirm") && photos(), 4000);
      return;
    }
    await tx("readwrite", (s) => s.delete(+b.dataset.del)); removeBackup(+b.dataset.del); urls.forEach((u) => URL.revokeObjectURL(u)); photos();
  });
  cmp.hidden = false;
  if (list.length < 2) {
    cmp.innerHTML = `<div class="ph-one"><img src="${urls[0]}" alt="Your before photo"><div><p class="label">Your before · ${fmt(list[0].at)}</p><b>Scan again next week to see your after.</b><span>Same spot, same light, straight on.</span></div></div>`;
    return;
  }
  // Which comparison: first vs now, about a month ago vs now, last photo vs now.
  const last = list.length - 1, DAYMS = 864e5;
  const pick = (days) => { let k = 0; for (let i = 0; i < last; i++) if (list[last].at - list[i].at >= days * DAYMS) k = i; return k; };
  const modes = [["first", "First vs now", 0], ["month", "A month ago", pick(28)], ["prev", "Last time", last - 1]].filter(([id, , k], i, arr) => i === 0 || k !== arr[0][2]);
  const draw = (k) => {
    const a = list[k], b = list[last];
    const d = a.score != null && b.score != null ? b.score - a.score : null;
    cmp.innerHTML = `<div class="ph-modes">${modes.map(([id, l, kk]) => `<button type="button" data-k="${kk}" aria-pressed="${kk === k}">${l}</button>`).join("")}</div>
      <div class="td-cmp-frame"><img src="${urls[last]}" alt="Now"><img class="top" src="${urls[k]}" alt="Before">
        <span class="td-cmp-l">${fmt(a.at)}${a.score != null ? ` · ${a.score}` : ""}</span><span class="td-cmp-r">Now${b.score != null ? ` · ${b.score}` : ""}</span><i class="td-cmp-bar"></i></div>
      <input type="range" min="0" max="100" value="50" aria-label="Drag to compare before and after" class="td-cmp-range">
      ${d != null ? `<p class="ph-delta ${d > 2 ? "up" : d < -2 ? "down" : ""}">${d > 2 ? `+${d} points since ${fmt(a.at)}` : d < -2 ? `${d} points since ${fmt(a.at)}. Check your light matches, then stick with the routine.` : `About the same as ${fmt(a.at)}. Skin changes show over weeks, not days.`}</p>` : ""}`;
    const frame = cmp.querySelector(".td-cmp-frame"), set = (v) => frame.style.setProperty("--x", v + "%");
    cmp.querySelector("input").oninput = (e) => set(e.target.value); set(50);
    cmp.querySelectorAll("[data-k]").forEach((x) => x.onclick = () => draw(+x.dataset.k));
  };
  draw(0);
}

// ---------- Boot ----------
window.addEventListener("hashchange", () => showTab(currentTab()));
window.addEventListener("clearsky:synced", () => { me = loadMe(); render(); });
render();
if (me) import("./tour.js").then((m) => m.maybeTour(showTab)).catch((e) => console.warn("tour", e));
if (accountsOn()) {
  mountNavAccount();
  let asked = false;
  const sync = async () => {
    if (currentUser() && me && !asked) { asked = true; serverStart = await startTrial(); }
    if (!currentUser()) { asked = false; serverStart = null; }
    render();
  };
  onAuth(() => { authDone = true; sync(); });
  initAuth().then(() => { authDone = true; sync(); });
}
