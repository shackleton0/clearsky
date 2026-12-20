// Clearsky — motion. Independent of the analysis model so the page animates even while it loads.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  // Stagger siblings inside grids so cards arrive one after another
  document.querySelectorAll(".method, .principles, .process").forEach((grid) => {
    [...grid.querySelectorAll(".reveal")].forEach((el, i) => el.style.setProperty("--d", `${i * 0.08}s`));
  });

  // Count numbers up from zero
  const countUp = (el) => {
    const end = parseFloat(el.dataset.count);
    const dec = parseInt(el.dataset.decimals || "0", 10);
    const pre = el.dataset.prefix || "";
    if (reduce) { el.textContent = pre + end.toFixed(dec); return; }
    const dur = 1600, t0 = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 4);
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      el.textContent = pre + (end * ease(t)).toFixed(dec);
      if (t < 1) requestAnimationFrame(tick);
    };
    el.textContent = pre + (0).toFixed(dec);
    requestAnimationFrame(tick);
  };

  const show = (el) => {
    el.classList.add("in");
    el.querySelectorAll("[data-count]").forEach((n) => setTimeout(() => countUp(n), 250));
  };

  // Everything shows at once on load (no scroll-triggered pop-ins).
  document.querySelectorAll(".reveal").forEach(show);

  // Phone menu: the nav links drop down under the bar
  const navBar = document.querySelector(".nav"), menuBtn = document.querySelector(".nav-menu");
  if (navBar && menuBtn) {
    const setOpen = (v) => { navBar.classList.toggle("open", v); menuBtn.setAttribute("aria-expanded", v); menuBtn.setAttribute("aria-label", v ? "Close menu" : "Open menu"); };
    menuBtn.addEventListener("click", () => setOpen(!navBar.classList.contains("open")));
    navBar.querySelectorAll("nav a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
    addEventListener("keydown", (e) => e.key === "Escape" && setOpen(false));
  }

  // Page entrance (headline lines, nav)
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("loaded")));

  // Gentle parallax on the hero plate
  const plate = document.querySelector(".scan-frame");
  if (plate && !reduce) {
    let ticking = false;
    addEventListener("scroll", () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const y = Math.min(scrollY, 900);
        plate.style.setProperty("--py", `${y * -0.06}px`);
        ticking = false;
      });
    }, { passive: true });
  }
})();

// Keep a focused field above the on-screen keyboard.
addEventListener("focusin", (e) => {
  const el = e.target;
  if (!el.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select")) return;
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 300);
});
