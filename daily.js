// Daily features on Today:
//  1. Morning briefing (free): today's UV, humidity and temperature where you are, what that means
//     for your skin, and your one thing to do today. Weather from Open-Meteo (free, no key).
//     Your location is kept in this browser only and never synced or sent anywhere else.
//  2. Daily skin check-in (logging free, patterns Plus): a 10-second log of skin, breakouts,
//     sleep, water and stress. After a few days it shows what your skin responds to.
import { pushSoon } from "./sync.js";

const DAY = 864e5;
const LOG = "clearsky.log.v1", LOC = "clearsky.loc.v1", WX = "clearsky.wx.v1";
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const dk = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// ---------------- Morning briefing ----------------
const UV_WORD = (u) => (u < 3 ? "Low" : u < 6 ? "Moderate" : u < 8 ? "High" : u < 11 ? "Very high" : "Extreme");

export function briefingTips(w) {
  const tips = [];
  if (w.uv >= 6) tips.push(["SPF, then reapply at lunch", `UV is ${UV_WORD(w.uv).toLowerCase()} today (${Math.round(w.uv)}). Put sunscreen on before you leave and again around midday if you're outside.`]);
  else if (w.uv >= 3) tips.push(["Sunscreen before you go out", `UV reaches ${Math.round(w.uv)} today, enough to darken marks and spots.`]);
  else tips.push(["Still wear SPF", `UV is low today (${Math.round(w.uv)}), but daily sunscreen is the habit that keeps marks from getting darker.`]);
  if (w.hum < 35 || w.temp < 0) tips.push(["Moisturise twice", `The air is dry${w.temp < 0 ? " and cold" : ""} (${Math.round(w.hum)}% humidity). Moisturise morning and night, and use lip balm.`]);
  else if (w.hum > 70) tips.push(["Keep it light", `It's humid (${Math.round(w.hum)}%), so skin gets oilier. A gel moisturiser is enough and blot instead of rewashing.`]);
  if (w.max >= 27) tips.push(["Train early or late", `It reaches ${Math.round(w.max)}°C. Move in the morning or evening and drink more than usual.`]);
  else if (w.max < -8) tips.push(["Move indoors today", `It only reaches ${Math.round(w.max)}°C. Do today's workout inside, or layer up for a short walk.`]);
  else tips.push(["Good day to move outside", `${Math.round(w.max)}°C at the peak. A walk or run outside counts toward your 30 minutes and your daylight.`]);
  if (w.temp >= 27) tips.push(["Wash after you sweat", `It's ${Math.round(w.temp)}°C. Rinse your face after sport or a hot commute so sweat doesn't sit in your pores.`]);
  return tips.slice(0, 3);
}

// Until someone sets their own spot, Today shows a real forecast for a sample location so the card
// is never empty. They can switch to theirs in one tap.
export const SAMPLE_LOC = { lat: 33.62, lon: -117.93, name: "Newport Beach, CA", sample: true };
const activeLoc = () => get(LOC, null) || SAMPLE_LOC;

const locForm = (open) => `<div class="db-set ${open ? "is-open" : ""}">
    <div class="db-loc"><button type="button" class="btn btn-ink btn-sm" data-db-geo>Use my location</button>
      <form class="db-city" data-db-city><input name="q" placeholder="or type your city" autocomplete="address-level2" aria-label="Your city"><button class="btn btn-glass btn-sm">Go</button></form></div>
    <p class="db-err" hidden></p></div>`;

export function briefingHTML(oneThing) {
  const loc = activeLoc(), sample = !!loc.sample, wx = get(WX, null), fresh = wx && wx.day === dk() && wx.key === `${loc.lat},${loc.lon}`;
  const h = new Date().getHours(), hi = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const thing = oneThing ? `<div class="db-one"><span>Your one thing today</span><b>${esc(oneThing[0])}</b><small>${esc(oneThing[1])}</small></div>` : "";
  const where = `<span class="db-where ${sample ? "is-sample" : ""}">${esc(loc.name || "Your area")}${sample ? "<em>Sample</em>" : ""}</span>`;
  const top = `<div class="db-top"><div><p class="label">${hi} · ${where}</p><h2>Today's forecast</h2></div>
      ${sample ? `<button type="button" class="btn btn-glass btn-sm db-mine" data-db-mine>Set my location</button>` : `<button type="button" class="link db-change" data-db-change>Change</button>`}</div>`;
  const note = sample ? `<p class="db-sample-note">Showing a sample forecast. Set your location for your own UV and humidity. It stays on this device.</p>${locForm(false)}` : "";
  if (!fresh) return `<section class="td-card glass db is-loading ${sample ? "is-sample" : ""}" id="db">${top}
      <div class="db-stats"><span class="sk" style="height:62px"></span><span class="sk" style="height:62px"></span><span class="sk" style="height:62px"></span></div>
      <span class="sk sk-line" style="width:80%"></span><span class="sk sk-line" style="width:60%"></span>${note}${thing}</section>`;
  const tips = briefingTips(wx);
  const uvp = Math.min(100, (wx.uv / 11) * 100);
  return `<section class="td-card glass db ${sample ? "is-sample" : ""}" id="db">${top}
    <div class="db-stats">
      <div class="db-stat"><small>UV max</small><b>${Math.round(wx.uv)}</b><span>${UV_WORD(wx.uv)}</span><i class="db-uv" style="--p:${uvp}%"></i></div>
      <div class="db-stat"><small>Humidity</small><b>${Math.round(wx.hum)}<em>%</em></b><span>${wx.hum < 35 ? "Dry" : wx.hum > 70 ? "Humid" : "Comfortable"}</span></div>
      <div class="db-stat"><small>Now</small><b>${Math.round(wx.temp)}<em>°C</em></b><span>High ${Math.round(wx.max)}°</span></div>
    </div>
    <ul class="db-tips">${tips.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}</ul>
    ${note}${thing}</section>`;
}

async function fetchWeather(loc) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m&daily=uv_index_max,temperature_2m_max&timezone=auto&forecast_days=1`;
  const r = await fetch(u); if (!r.ok) throw new Error("weather " + r.status);
  const j = await r.json();
  const wx = { day: dk(), key: `${loc.lat},${loc.lon}`, uv: j.daily.uv_index_max[0] ?? 0, max: j.daily.temperature_2m_max[0], temp: j.current.temperature_2m, hum: j.current.relative_humidity_2m };
  put(WX, wx); return wx;
}
async function cityName(lat, lon) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${lat}&lon=${lon}`, { headers: { "Accept-Language": navigator.language || "en" } });
    const j = await r.json(); const a = j.address || {};
    return a.city || a.town || a.village || a.municipality || a.county || "";
  } catch { return ""; }
}

export function wireBriefing(root, rerender) {
  const box = root.querySelector("#db"); if (!box) return;
  const err = (m) => { const e = box.querySelector(".db-err"); if (e) { e.textContent = m; e.hidden = false; } };
  const setLoc = (loc) => { put(LOC, loc); localStorage.removeItem(WX); rerender(); };
  box.querySelector("[data-db-geo]")?.addEventListener("click", (e) => {
    const b = e.currentTarget; b.textContent = "Finding you…"; b.disabled = true;
    if (!navigator.geolocation) return err("Location isn't available in this browser. Type your city instead.");
    navigator.geolocation.getCurrentPosition(async (p) => {
      const lat = +p.coords.latitude.toFixed(2), lon = +p.coords.longitude.toFixed(2);
      setLoc({ lat, lon, name: await cityName(lat, lon) });
    }, () => { b.textContent = "Use my location"; b.disabled = false; err("Location was blocked. Type your city instead."); }, { timeout: 10000, maximumAge: 36e5 });
  });
  box.querySelector("[data-db-city]")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = e.currentTarget.q.value.trim(); if (!q) return;
    try {
      const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=${encodeURIComponent(q)}`)).json();
      const g = j.results?.[0]; if (!g) return err(`Couldn't find "${q}". Try a nearby bigger city.`);
      setLoc({ lat: +g.latitude.toFixed(2), lon: +g.longitude.toFixed(2), name: g.name });
    } catch { err("Couldn't look that up. Check your connection."); }
  });
  box.querySelector("[data-db-change]")?.addEventListener("click", () => { localStorage.removeItem(LOC); localStorage.removeItem(WX); rerender(); setTimeout(() => document.querySelector("#db .db-set")?.classList.add("is-open"), 0); });
  box.querySelector("[data-db-mine]")?.addEventListener("click", () => { const f = box.querySelector(".db-set"); f?.classList.toggle("is-open"); f?.querySelector("input")?.focus(); });
  if (box.classList.contains("is-loading")) {
    fetchWeather(activeLoc()).then(rerender).catch(() => {
      box.classList.remove("is-loading");
      const st = box.querySelector(".db-stats"); if (st) st.outerHTML = `<p class="muted">Couldn't load today's forecast. It'll try again next time you open Today.</p>`;
    });
  }
}

// ---------------- Daily check-in ----------------
const Q = [
  ["skin", "How's your skin today?", [[1, "Rough"], [2, "Meh"], [3, "OK"], [4, "Good"], [5, "Great"]]],
  ["spots", "New spots?", [[0, "None"], [1, "1–2"], [2, "3+"]]],
  ["active", "Activity yesterday", [[0, "Rest"], [1, "Light"], [2, "Active"]]],
  ["sleep", "Sleep last night", [[5, "Under 6h"], [6.5, "6–7h"], [7.5, "7–8h"], [8.5, "8h+"]]],
  ["water", "Water yesterday", [[1, "Not much"], [2, "Some"], [3, "Plenty"]]],
  ["stress", "Stress", [[1, "Low"], [2, "Medium"], [3, "High"]]],
];
export const loadLog = () => get(LOG, {});

function patterns(log, routineDone) {
  const days = Object.entries(log).map(([k, v]) => ({ k, ...v, routine: routineDone(k) })).filter((d) => d.skin);
  if (days.length < 5) return { need: 5 - days.length, list: [] };
  const avg = (a) => a.reduce((t, d) => t + d.skin, 0) / a.length;
  const tests = [
    ["sleep", (d) => d.sleep >= 7, "after 7+ hours of sleep", "after shorter nights"],
    ["stress", (d) => d.stress <= 1, "on low-stress days", "on stressful days"],
    ["water", (d) => d.water >= 3, "after drinking plenty of water", "after drinking less"],
    ["active", (d) => d.active >= 2, "the day after you were active", "after rest days"],
    ["routine", (d) => d.routine, "on days you do your full routine", "on days you skip it"],
  ];
  const out = [];
  for (const [key, good, gw, bw] of tests) {
    const a = days.filter((d) => d[key] != null && good(d)), b = days.filter((d) => d[key] != null && !good(d));
    if (a.length < 2 || b.length < 2) continue;
    const diff = avg(a) - avg(b);
    if (diff < 0.4) continue; // only report what helps; small or backwards gaps are usually noise this early
    out.push({ diff, text: diff > 0 ? `Your skin rates ${diff.toFixed(1)} points better ${gw} than ${bw}.` : `So far your skin rates a bit better ${bw}. Keep logging to see if it holds.` });
  }
  const spotsHigh = days.filter((d) => d.spots >= 1);
  if (spotsHigh.length >= 2) {
    const s = spotsHigh.filter((d) => d.stress >= 3 || d.sleep < 6).length / spotsHigh.length;
    if (s >= 0.6) out.push({ diff: 1, text: `${Math.round(s * 100)}% of your breakout days came after a stressful day or under 6 hours of sleep.` });
  }
  return { need: 0, list: out.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 3), n: days.length };
}

export function checkinHTML(plus, routineDone) {
  const log = loadLog(), today = log[dk()] || {}, done = Q.every(([k]) => today[k] != null);
  const n = Object.values(log).filter((d) => d.skin).length;
  const recent = Array.from({ length: 14 }, (_, i) => log[dk(Date.now() - (13 - i) * DAY)]?.skin || 0);
  const bars = `<div class="ci-bars" aria-label="Skin over the last 14 days">${recent.map((v) => `<i style="--v:${v / 5}" class="${v ? "" : "none"}"></i>`).join("")}</div>`;
  return `<section class="td-card glass ci" id="ci">
    <header class="ci-head"><div><p class="label">Daily check-in · ${n} day${n === 1 ? "" : "s"} logged</p><h2>${done ? "Logged for today" : "How are you today?"}</h2></div>${done ? `<button type="button" class="link" data-ci-edit>Edit</button>` : ""}</header>
    ${done ? `<p class="ci-sum">${Q.map(([k, , opts]) => `<span>${esc(opts.find(([v]) => v === today[k])?.[1] || "")}</span>`).join("")}</p>`
      : `<p class="ci-prog">Question <b data-ci-n>${Math.min(Q.length, Q.findIndex(([k]) => today[k] == null) + 1)}</b> of ${Q.length} · tap an answer</p><div class="ci-qs">${Q.map(([k, label, opts], i) => `<div class="ci-q ${i === Q.findIndex(([kk]) => today[kk] == null) ? "is-current" : ""}"><small>${esc(label)}</small><div class="ci-opts">${opts.map(([v, t]) => `<button type="button" data-ci="${k}" data-v="${v}" aria-pressed="${today[k] === v}">${esc(t)}</button>`).join("")}</div></div>`).join("")}</div>`}
    ${bars}
    <p class="ci-note">${n < 5 ? `${5 - n} more check-in${5 - n === 1 ? "" : "s"} until your first pattern.` : "Your patterns are in Clearsky's read, at the top of Today."}</p>
  </section>`;
}

export function wireCheckin(root, rerender) {
  const box = root.querySelector("#ci"); if (!box) return;
  box.querySelectorAll("[data-ci]").forEach((b) => b.addEventListener("click", () => {
    const log = loadLog(), d = log[dk()] || {};
    d[b.dataset.ci] = +b.dataset.v; d.t = Date.now(); log[dk()] = d;
    const keep = Object.keys(log).sort((x, y) => new Date(y) - new Date(x)).slice(0, 120); // keep it small
    const slim = {}; keep.forEach((k) => (slim[k] = log[k]));
    put(LOG, slim); pushSoon();
    box.querySelectorAll(`[data-ci="${b.dataset.ci}"]`).forEach((x) => x.setAttribute("aria-pressed", x === b));
    if (Q.every(([k]) => d[k] != null)) return setTimeout(rerender, 250);
    const next = Q.findIndex(([k]) => d[k] == null), qs = box.querySelectorAll(".ci-q");
    setTimeout(() => { qs.forEach((q, i) => q.classList.toggle("is-current", i === next)); const n = box.querySelector("[data-ci-n]"); if (n) n.textContent = next + 1; }, 180);
  }));
  box.querySelector("[data-ci-edit]")?.addEventListener("click", () => {
    const log = loadLog(); const d = log[dk()] || {}; delete d.stress; log[dk()] = d; put(LOG, log); rerender();
  });
}
