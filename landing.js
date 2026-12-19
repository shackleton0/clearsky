// Landing: one screen. Returning people go straight to their dashboard in the app,
// and see "Open my dashboard" on the website.
import { isStandalone } from "./pwa.js";
import { openAppSheet } from "./appsheet.js";

const has = (() => { try { return !!localStorage.getItem("clearsky.me.v1"); } catch { return false; } })();
if (has && isStandalone()) location.replace("today.html");

if (has) {
  document.getElementById("lpCtas").innerHTML = `<a href="today.html" class="lp-btn">Open my dashboard <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a><a href="start.html#scan" class="lp-link">New scan</a>`;
  document.querySelector(".lp-pill").textContent = "Dashboard"; document.querySelector(".lp-pill").href = "today.html";
}
if (isStandalone()) document.getElementById("lpApp").hidden = true;
document.getElementById("lpApp").onclick = () => openAppSheet();

// Face scan: points light up as the beam passes them.
const fig = document.querySelector(".lp-face");
fig.querySelectorAll(".dots circle, .keys circle").forEach((c) => c.style.setProperty("--t", Math.max(0, Math.min(1, +c.getAttribute("cy") / 1125)).toFixed(3)));
const img = fig.querySelector("img");
const go = () => requestAnimationFrame(() => { document.body.classList.add("lp-in"); fig.classList.add("in"); setTimeout(() => fig.classList.add("mapped"), 3200); });
img.complete ? go() : img.addEventListener("load", go, { once: true });
setTimeout(go, 1500);
