// First-visit tour of Today: three short steps, shown once after the first scan.
// Every step has Skip, and Escape closes it. Finishing or skipping never shows it again.
const KEY = "clearsky.tour.v1";
const STEPS = [
  { tab: "look", title: "This is your look", text: "Your face shape, skin score and what suits you, all from your scan. Rescan once a week and watch the score move." },
  { tab: "progress", title: "Watch yourself change", text: "Each good scan saves a photo here. Slide between your first and latest to see the difference." },
  { tab: "daily", title: "Your daily steps", text: "Your skin routine for today. Set your own goals on the Goals tab and tick them off to build streaks." },
];

const seen = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } };
const done = () => { try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ } };

export function maybeTour(showTab, force = false) {
  if (!force && seen()) return;
  let i = 0;
  const box = document.createElement("div");
  box.className = "tour";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "false");
  box.setAttribute("aria-label", "Quick tour");
  document.body.append(box);

  const close = () => {
    done();
    document.querySelectorAll(".td-tabs .is-tour").forEach((b) => b.classList.remove("is-tour"));
    removeEventListener("keydown", onKey);
    box.classList.add("out");
    setTimeout(() => box.remove(), 250);
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  addEventListener("keydown", onKey);

  const draw = () => {
    const s = STEPS[i], last = i === STEPS.length - 1;
    showTab(s.tab, false);
    document.querySelectorAll(".td-tabs [data-tab]").forEach((b) => b.classList.toggle("is-tour", b.dataset.tab === s.tab));
    box.innerHTML = `<div class="tour-card glass">
      <p class="tour-step">Quick tour · ${i + 1} of ${STEPS.length}</p>
      <h3>${s.title}</h3>
      <p>${s.text}</p>
      <div class="tour-row">
        <span class="tour-dots">${STEPS.map((_, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")}</span>
        <button type="button" class="link tour-skip">${last ? "Close" : "Skip tour"}</button>
        <button type="button" class="btn btn-ink btn-sm tour-next">${last ? "Got it" : "Next"}</button>
      </div></div>`;
    box.querySelector(".tour-skip").onclick = close;
    box.querySelector(".tour-next").onclick = () => { if (last) { showTab("look", false); close(); } else { i++; draw(); } };
    box.querySelector(".tour-next").focus({ preventScroll: true });
  };
  draw();
}
