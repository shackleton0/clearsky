// Hero scan: each mesh point lights up as the beam passes it, then the readouts count up.
const fig = document.querySelector(".hero .scan");
if (fig) {
  const H = 1125;
  fig.querySelectorAll(".scan-mesh .dots circle, .scan-hud .keys circle").forEach((c) => {
    c.style.setProperty("--t", (Math.max(0, Math.min(1, +c.getAttribute("cy") / H))).toFixed(3));
  });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = () => {
    const tag = fig.querySelector(".scan-tag span");
    setTimeout(() => { fig.classList.add("mapped"); if (tag) tag.textContent = "Mapped · 478 points"; }, reduce ? 0 : 1600);
    fig.querySelectorAll(".chip strong").forEach((el, k) => {
      const m = el.firstChild?.nodeValue?.match(/([+-]?)(\d+(?:\.\d+)?)(.*)/); if (!m || reduce) return;
      const node = el.firstChild, target = +m[2], dec = (m[2].split(".")[1] || "").length, t0 = performance.now() + 1300 + k * 120;
      node.nodeValue = `${m[1]}${(0).toFixed(dec)}${m[3]}`;
      const tick = (now) => { const p = Math.min(1, Math.max(0, (now - t0) / 600)), e = 1 - (1 - p) ** 3;
        node.nodeValue = `${m[1]}${(target * e).toFixed(dec)}${m[3]}`; if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  };
  if (fig.classList.contains("in")) start();
  else new MutationObserver((_, o) => { if (fig.classList.contains("in")) { o.disconnect(); start(); } }).observe(fig, { attributes: true, attributeFilter: ["class"] });
}
