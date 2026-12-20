import { pushSoon } from "./sync.js";
// Get started: a few questions that tune the analysis before the scan. Answers are kept in this
// browser (localStorage) and read by app.js. If you are signed in they also sync to your account.
import { CONFIG } from "./config.js";

export const INTAKE_KEY = "clearsky.intake.v1";
const stage = document.getElementById("qzStage"), bar = document.getElementById("qzBar"), back = document.getElementById("qzBack");
const load = () => { try { return JSON.parse(localStorage.getItem(INTAKE_KEY)) || {}; } catch { return {}; } };
const answers = load();
const save = () => { try { localStorage.setItem(INTAKE_KEY, JSON.stringify({ ...answers, at: Date.now() })); } catch { /* private mode */ } pushSoon(); };
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const STEPS = [
  { kind: "intro", label: "The analysis", title: "A considered read of", em: "your face.",
    text: "Haircuts, skincare and frames, chosen from the measurements of a single photo. Answer six short questions, then take your scan.", cta: "Begin", mark: .62 },
  { kind: "intro", label: "The method", title: "Measured,", em: "not guessed.",
    text: "Every recommendation comes from your own proportions, skin readings and hair type. It all runs on your device. Your photo is never uploaded.", cta: "Continue", mark: .38 },
  { id: "name", kind: "name", label: "About you", title: "What should we call you?", text: "Just a first name, for your daily check-ins. It stays on your device." },
  { id: "cuts", label: "Your hair", title: "Which haircuts should we rank for you?", text: "We'll rank cuts from this list against your face.",
    opts: [["masc", "Men's cuts"], ["fem", "Women's cuts"], ["neutral", "Show me both"]] },
  { id: "hair", label: "Your hair", title: "What's your hair like?", text: "Your hair type decides which cuts will actually hold their shape.",
    opts: [["0", "Straight", "Lies flat, little bend"], ["1", "Wavy", "Loose S-shapes"], ["2", "Curly", "Defined spirals"], ["3", "Coily", "Tight coils or zig-zags"], ["", "Not sure", "We'll read it from the scan"]] },
  { id: "len", label: "Your hair", title: "How long is it right now?", text: "So we know which cuts you can get today and which need growing out.",
    opts: [["0", "Buzzed"], ["1", "Short"], ["2", "Ear length"], ["3", "Chin length"], ["4", "Shoulder length"], ["5", "Long"]] },
  { id: "skin", label: "Your skin", title: "How does your skin feel by midday?", text: "We read shine and redness from the photo. This fills in what a photo can't show.",
    opts: [["oily", "Oily", "Shiny all over"], ["combo", "Combination", "Shiny T-zone, normal elsewhere"], ["normal", "Normal", "Comfortable most days"], ["dry", "Dry", "Tight or flaky"], ["sensitive", "Sensitive", "Stings or goes red easily"]] },
  { id: "age", label: "About you", title: "How old are you?", text: "Some active ingredients, like retinoids, depend on age.",
    opts: [["u18", "Under 18"], ["18", "18 to 24"], ["25", "25 to 34"], ["35", "35 to 44"], ["45", "45 and over"]] },
  { id: "time", label: "Your routine", title: "How much time do you want to spend?", text: "We'll size your skincare plan to fit.",
    opts: [["quick", "Keep it quick", "About 2 minutes · the essentials"], ["balanced", "Balanced", "About 4 minutes · targeted extras"], ["full", "The full routine", "Everything your skin needs"]] },
  { kind: "done" },
];
const QUESTIONS = STEPS.filter((s) => s.id);
let i = 0;

function progress() {
  const qi = STEPS.slice(0, i + 1).filter((s) => s.id).length;
  bar.style.width = `${Math.max(4, (i / (STEPS.length - 1)) * 100)}%`;
  back.style.visibility = i === 0 ? "hidden" : "visible";
  return qi;
}

function render(dir = 1) {
  const s = STEPS[i];
  const qi = progress();
  stage.classList.remove("in", "back"); void stage.offsetWidth; stage.classList.add("in"); if (dir < 0) stage.classList.add("back");
  if (s.kind === "intro") {
    const W = 560, H = 120, base = 104, curve = (x) => base - 86 * Math.exp(-((x - .5) ** 2) / .032);
    const pts = Array.from({ length: 81 }, (_, k) => { const x = k / 80; return `${(x * W).toFixed(1)},${curve(x).toFixed(1)}`; }).join(" ");
    const ticks = Array.from({ length: 29 }, (_, k) => { const x = (k / 28) * W; return `<line x1="${x}" x2="${x}" y1="${base + 6}" y2="${base + (k % 7 ? 10 : 15)}"/>`; }).join("");
    const mx = s.mark * W, my = curve(s.mark);
    stage.innerHTML = `
      <p class="qz-eyebrow"><span>${String(i + 1).padStart(2, "0")}</span>${esc(s.label)}</p>
      <h1 class="qz-display">${esc(s.title)} <em>${esc(s.em)}</em></h1>
      <p class="qz-text">${esc(s.text)}</p>
      <svg class="qz-scale" viewBox="0 -8 ${W} ${H + 20}" aria-hidden="true">
        <polyline class="c" points="${pts}"/><line class="b" x1="0" x2="${W}" y1="${base}" y2="${base}"/>${ticks}
        <line class="m" x1="${mx}" x2="${mx}" y1="${my}" y2="${base}"/><circle cx="${mx}" cy="${my}" r="4.5"/>
      </svg>
      <button type="button" class="btn btn-ink qz-cta" id="qzNext">${esc(s.cta)}</button>
      ${i === 0 ? `<p class="qz-fine">About a minute · Runs on your device · No account needed</p>` : ""}`;
    document.getElementById("qz").classList.add("is-intro");
    stage.querySelector("#qzNext").onclick = () => go(1);
    return;
  }
  document.getElementById("qz").classList.remove("is-intro");
  if (s.kind === "done") return renderDone();
  if (s.kind === "name") {
    stage.innerHTML = `
      <p class="qz-label">${esc(s.label)} · ${qi} of ${QUESTIONS.length}</p>
      <h1>${esc(s.title)}</h1>
      <p class="qz-text">${esc(s.text)}</p>
      <form class="qz-name" id="qzName"><input name="n" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="Your first name" value="${esc(answers.name || "")}" aria-label="Your first name">
        <button class="btn btn-ink qz-cta">Continue</button></form>
      <button type="button" class="link qz-redo" id="qzSkipName">Skip</button>`;
    const f = stage.querySelector("#qzName"), inp = f.n;
    setTimeout(() => inp.focus({ preventScroll: true }), 300);
    f.onsubmit = (e) => { e.preventDefault(); const v = inp.value.trim().replace(/\s+/g, " "); if (v) { answers.name = v.charAt(0).toUpperCase() + v.slice(1); save(); } go(1); };
    stage.querySelector("#qzSkipName").onclick = () => go(1);
    return;
  }
  const cur = answers[s.id];
  const tall = s.opts.some((o) => o[2]);
  stage.innerHTML = `
    <p class="qz-label">${esc(s.label)} · ${qi} of ${QUESTIONS.length}</p>
    <h1>${esc(s.title)}</h1>
    <p class="qz-text">${esc(s.text)}</p>
    <div class="qz-opts ${tall ? "tall" : ""} n${s.opts.length}" role="radiogroup" aria-label="${esc(s.title)}">
      ${s.opts.map(([v, t, sub]) => `<button type="button" role="radio" aria-checked="${cur === v}" data-v="${esc(v)}"><span><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span><i aria-hidden="true"></i></button>`).join("")}
    </div>`;
  stage.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => {
    answers[s.id] = b.dataset.v; save();
    stage.querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-checked", x === b));
    setTimeout(() => go(1), 260);
  }));
}

function renderDone() {
  const pick = (id) => { const s = QUESTIONS.find((q) => q.id === id); const o = (s.opts || []).find((x) => x[0] === answers[id]); return o ? o[1] : "—"; };
  const rows = [["Haircuts", pick("cuts")], ["Hair", `${pick("hair")}, ${pick("len").toLowerCase()}`], ["Skin", pick("skin")], ["Routine", pick("time")]];
  stage.innerHTML = `
    <div class="qz-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <p class="qz-label">All set</p>
    <h1>${answers.name ? `Nice, ${esc(answers.name)}. ` : ""}Now let's scan your face.</h1>
    <p class="qz-text">Face a window, hold your phone at arm's length, and keep your hair off your forehead. It takes about 10 seconds.</p>
    <dl class="qz-sum">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <button type="button" class="btn btn-ink qz-cta" id="qzScanBtn">Start my scan</button>
    ${CONFIG.supabaseUrl ? `<p class="qz-fine"><a href="account.html?mode=signup&next=start.html%23scan">Create a free account</a> to keep your check-ins and plan on every device.</p>` : ""}
    <button type="button" class="link qz-redo" id="qzRedo">Change my answers</button>`;
  stage.querySelector("#qzRedo").onclick = () => { i = 2; render(-1); };
  stage.querySelector("#qzScanBtn").onclick = openScan;
}

// ---------- The scan runs right here, inside the flow ----------
// The studio and report markup is taken from about.html so there is one copy of it,
// then app.js is loaded to drive it. Nobody is sent to the main site.
const qz = document.getElementById("qz"), scanBox = document.getElementById("qzScan");
let scanReady = null;
async function openScan() {
  qz.classList.add("is-scan"); qz.classList.remove("is-intro");
  stage.hidden = true; scanBox.hidden = false;
  bar.style.width = "100%"; back.style.visibility = "visible"; skip.hidden = true;
  history.replaceState(null, "", "start.html#scan");
  scrollTo({ top: 0 });
  if (!scanReady) scanReady = (async () => {
    const doc = new DOMParser().parseFromString(await (await fetch("about.html")).text(), "text/html");
    for (const id of ["studio", "report", "principles"]) {
      const el = doc.getElementById(id); if (!el) continue;
      el.classList.remove("reveal"); el.querySelectorAll(".reveal").forEach((x) => x.classList.remove("reveal"));
      scanBox.append(document.importNode(el, true));
    }
    const lbl = scanBox.querySelector("#studio .label"); if (lbl) lbl.textContent = "Your scan";
    await import("./app.js");
  })().catch((e) => { console.error(e); scanBox.innerHTML = `<p class="qz-text" style="text-align:center">The scanner couldn't load. Check your connection and refresh.</p>`; });
}
// After the first scan: a bar to continue to the dashboard, and the app suggestion once.
window.addEventListener("clearsky:report", () => {
  if (!document.querySelector(".qz-continue")) {
    const b = document.createElement("div"); b.className = "qz-continue";
    b.innerHTML = `<span><b>Your plan is ready${answers.name ? `, ${esc(answers.name)}` : ""}.</b><small>Your routine, products and daily forecast are on your dashboard.</small></span><a class="btn btn-ink" href="today.html">Open my dashboard</a>`;
    document.body.append(b); requestAnimationFrame(() => b.classList.add("on"));
  }
  // The add-to-home-screen offer lives as a card on Today, never as a pop-up over the report.
});

function closeScan() {
  qz.classList.remove("is-scan"); scanBox.hidden = true; stage.hidden = false; skip.hidden = false;
  scanBox.querySelector("video")?.srcObject?.getTracks().forEach((t) => t.stop());
  i = STEPS.length - 1; go(0);
}
const skip = document.getElementById("qzSkip");
skip.onclick = (e) => { e.preventDefault(); openScan(); };

function go(d) {
  i = Math.max(0, Math.min(STEPS.length - 1, i + d));
  history.replaceState(null, "", `start.html${i ? `#${i}` : ""}`);
  render(d);
}
back.onclick = () => (qz.classList.contains("is-scan") ? closeScan() : go(-1));
addEventListener("keydown", (e) => { if (e.key === "Escape" || (e.key === "Backspace" && !e.target.matches("input"))) { if (qz.classList.contains("is-scan")) return; if (i > 0) go(-1); } });

// Returning visitors who already answered land on the summary
const fromHash = +location.hash.slice(1);
const wantScan = location.hash === "#scan";
i = wantScan ? STEPS.length - 1 : Number.isInteger(fromHash) && fromHash > 0 && fromHash < STEPS.length ? fromHash : QUESTIONS.every((q) => q.id in answers) ? STEPS.length - 1 : 0;
render();
if (wantScan) openScan();

// Keep a focused field above the on-screen keyboard.
addEventListener("focusin", (e) => {
  const el = e.target;
  if (!el.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select")) return;
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 300);
});
