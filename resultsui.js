// Results summary: what a first-time user sees right after a scan. Three answers (skin score,
// face shape, best cut), the one thing to do first, and one big "next step" into the app.
// Everything else stays in "Your full report", folded so the page doesn't feel like homework.
import { checkinSummary } from "./checkin.js";
import { saveScanPhoto, deletePhoto, cropFace } from "./photostore.js";
import { keepStorage, syncPhotos, removeBackup } from "./photobackup.js";
import { accountsOn, currentUser } from "./auth.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ARROW = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5"/></svg>';
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

function nextHref() {
  if (accountsOn() && !currentUser()) return "account.html?mode=signup&next=" + encodeURIComponent("today.html#look");
  return "today.html#look";
}

export function renderSummary(r, rep) {
  const box = document.getElementById("rsum");
  if (!box) return;
  const s = checkinSummary(r);
  const cut = rep.hairTop?.name || rep.hairOrder?.[0] || null;
  const R = 46, C = 2 * Math.PI * R;
  const signedOut = accountsOn() && !currentUser();

  const skin = s.ok
    ? `<div class="rs-ring"><svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="${R}" class="bg"/><circle cx="55" cy="55" r="${R}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - s.score / 100)}"/></svg><div><b>${s.score}</b><small>${esc(s.tier)}</small></div></div>
       <div class="rs-skin-copy"><p class="label">Skin score <span class="rs-margin" title="Scores can move this much with light alone">±${s.margin}</span></p>
       <p class="rs-hold">${s.score >= 85 ? `Your skin reads clear. <b>Keep it there.</b>` : `Holding you back: <b>${esc(s.focusLabel)}</b>`}</p>${s.target ? `<p class="rs-target">Your target: ${s.target}</p>` : ""}
</div>`
    : `<div class="rs-ring is-empty"><div><b>—</b><small>No score</small></div></div>
       <div class="rs-skin-copy"><p class="label">Skin score</p><p class="rs-hold">This photo wasn't clear enough to score your skin fairly.</p>
       <a class="btn btn-glass btn-sm" href="#studio">Retake close up, facing a window</a></div>`;

  const keep = s.ok && s.score >= 85;
  const first = keep
    ? `<div class="rs-first"><span class="rs-first-n">1</span><div><p class="label">Do this first</p><h3>Protect what you've got</h3><p>SPF 30 or higher every morning, a gentle cleanser at night, and a moisturiser. Rescan weekly so you catch any change early.</p></div></div>`
    : s.ok
    ? `<div class="rs-first"><span class="rs-first-n">1</span><div><p class="label">Do this first</p><h3>${s.focusLabel === "Breakouts" ? "Calm your breakouts" : `Work on ${esc(s.focusLabel.toLowerCase())}`}</h3><p>${esc(s.step)}</p>
        ${s.focus === "breakouts" ? `<p class="rs-note">Painful, deep or scarring spots are worth showing a doctor or pharmacist.</p>` : ""}</div></div>`
    : rep.priorities?.[0] ? `<div class="rs-first"><span class="rs-first-n">1</span><div><p class="label">Do this first</p><h3>${esc(rep.priorities[0].title)}</h3><p>${esc(rep.priorities[0].text)}</p></div></div>` : "";

  box.innerHTML = `
    <section class="rs glass">
      <div class="rs-top">
        <div class="rs-skin">${skin}</div>
        <div class="rs-facts">
          <div class="rs-fact"><svg viewBox="0 0 72 88" class="rs-shape" aria-hidden="true"><path d="${esc(rep.shape.path)}"/></svg><div><small>Face shape</small><b>${esc(rep.shape.name)}</b></div></div>
          ${cut ? `<div class="rs-fact"><span class="rs-ic" aria-hidden="true">✂</span><div><small>Best haircut</small><b>${esc(cut)}</b></div></div>` : ""}
          ${rep.frameTop ? `<div class="rs-fact"><span class="rs-ic" aria-hidden="true">◎</span><div><small>Best glasses</small><b>${esc(rep.frameTop.name)}</b></div></div>` : ""}
        </div>
      </div>
      ${s.ok && !s.shift && s.prevScore != null ? `<div class="rs-since"><p class="label">Since last time</p>
        <p class="rs-since-total">${s.score - s.prevScore > 2 ? `Up ${s.score - s.prevScore} points` : s.score - s.prevScore < -2 ? `Down ${s.prevScore - s.score} points` : "About the same overall"} <span>(${s.prevScore} → ${s.score})</span></p>
        ${s.changes.length ? `<ul>${s.changes.map((c) => `<li class="${c.better ? "up" : "down"}"><span>${esc(c.label)}</span><b>${c.from} → ${c.to}</b><i>${c.better ? "better" : "worse"}</i></li>`).join("")}</ul>` : `<p class="muted">No area moved more than normal scan-to-scan variation. Skin changes show over a few weeks.</p>`}
      </div>` : ""}
      ${s.ok ? `<div class="rs-notes">
        ${s.shift ? `<p class="rs-light"><b>Not saved as this week's score.</b> Your light is ${esc(s.shift)} than last time, so the number isn't a fair comparison. Rescan where you did last time, or open "Your skin score" below to log it anyway.</p>` : ""}
        <p class="rs-saved" data-rs-saved hidden>Saved to your progress photos on this phone · <button type="button" class="link" data-rs-undo>Undo</button></p></div>` : ""}
      ${first}
    </section>

    <section class="rs-next glass" id="rsNext">
      <ol class="rs-steps" aria-label="Your steps">
        <li class="done"><i>${CHECK}</i><span>Scan</span></li>
        <li class="now"><i>2</i><span>Open your plan</span></li>
        <li><i>3</i><span>Rescan in 7 days</span></li>
      </ol>
      <div class="rs-next-row">
        <div><h3>Next: open your plan</h3><p>Your routine, goals and progress, all set up from this scan.${signedOut ? " Free for 7 days with your email, no card." : ""}</p></div>
        <a class="btn btn-ink rs-go" href="${nextHref()}">${signedOut ? "Start my free plan" : "Open my plan"} ${ARROW}</a>
      </div>
      <button type="button" class="rs-more" data-rs-full>Or see your full report <span aria-hidden="true">↓</span></button>
    </section>`;

  // The same next step sits beside the "Your results." title, so it's visible without scrolling.
  const head = document.querySelector("#report .report-head");
  let hb = head?.querySelector(".rs-head-go");
  if (head && !hb) { hb = document.createElement("a"); hb.className = "btn btn-ink rs-head-go"; head.append(hb); }
  if (hb) { hb.href = nextHref(); hb.innerHTML = `${signedOut ? "Start my free plan" : "Open my plan"} ${ARROW}`; }
  if (head && !head.querySelector(".rs-again")) {
    const again = document.createElement("button"); again.type = "button"; again.className = "rs-again link"; again.textContent = "Scan again";
    again.onclick = () => { const st = document.getElementById("studio"); st?.classList.remove("is-done"); st?.scrollIntoView({ block: "start" }); };
    head.querySelector("div")?.append(again);
  }

  // Good scans become progress photos automatically (this device only), so before/after just works.
  if (s.ok && !s.shift && r.aligned && r.points) {
    cropFace(r).then((blob) => blob && saveScanPhoto(blob, s.score)).then((id) => {
      keepStorage(); syncPhotos().catch(() => {});
      const note = box.querySelector("[data-rs-saved]"); if (!note || !id) return;
      note.hidden = false;
      note.querySelector("[data-rs-undo]").onclick = async () => { await deletePhoto(id); removeBackup(id); note.textContent = "Photo removed. It won't appear in your progress."; };
    }).catch(() => { /* private mode: no photo storage */ });
  }

  requestAnimationFrame(() => setTimeout(() => box.querySelectorAll(".rs-ring .fg").forEach((c) => (c.style.strokeDashoffset = c.dataset.off)), 250));
  box.querySelector("[data-rs-full]").onclick = () => document.getElementById("rpFull")?.scrollIntoView({ behavior: "smooth", block: "start" });
  foldReport();
  stickyNext();
}

// Each section of the full report opens on tap. Only the header shows until then.
function foldReport() {
  document.querySelectorAll("#rpFull > .block").forEach((b) => {
    if (b.dataset.fold) return;
    b.dataset.fold = "1";
    const head = b.querySelector(".block-head");
    if (!head) return;
    head.setAttribute("role", "button");
    head.setAttribute("tabindex", "0");
    head.setAttribute("aria-expanded", "false");
    const toggle = () => { const o = b.classList.toggle("is-open"); head.setAttribute("aria-expanded", o); };
    head.addEventListener("click", (e) => { if (!e.target.closest("a, button")) toggle(); });
    head.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  });
}

// A slim "Open my plan" bar stays on screen once the big button scrolls away.
let bar = null, io = null;
function stickyNext() {
  if (!bar) {
    bar = document.createElement("a");
    bar.className = "rs-sticky";
    document.body.append(bar);
  }
  const signedOut = accountsOn() && !currentUser();
  bar.href = nextHref();
  bar.innerHTML = `<span><b>${signedOut ? "Start your free plan" : "Open your plan"}</b><small>Your routine and goals, set up from this scan</small></span>${ARROW}`;
  io?.disconnect();
  const next = document.getElementById("rsNext"), report = document.getElementById("report");
  // Only once the big button has scrolled up out of view, never before people have seen it.
  let passed = false, reportVisible = false;
  const set = () => bar.classList.toggle("on", reportVisible && passed);
  io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.target === next) passed = !e.isIntersecting && e.boundingClientRect.top < 0;
    else reportVisible = e.isIntersecting;
    set();
  }));
  io.observe(next); io.observe(report);
}
